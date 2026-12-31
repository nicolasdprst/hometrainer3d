// Refactorisation de nicolasdprst/hometraine, js/bluetooth.js (44448c8).
// Chaque périphérique possède sa génération de connexion et ses compteurs.
// Aucun lien avec le DOM, la durée de la sortie ou le moteur graphique.
import {
  UUID, decodeCsc, decodeCyclingPower, decodeHeartRate, decodeIndoorBikeData,
  RevolutionTracker, supportsSimulation,
} from './ble-protocols.js'
import { FtmsControl } from './ftms.js'

const channels = [
  ['power', UUID.CYCLING_POWER, UUID.POWER_MEASUREMENT, decodeCyclingPower],
  ['csc', UUID.CSC, UUID.CSC_MEASUREMENT, decodeCsc],
  ['hr', UUID.HEART_RATE, UUID.HEART_RATE_MEASUREMENT, decodeHeartRate],
  ['ftms', UUID.FTMS, UUID.INDOOR_BIKE_DATA, decodeIndoorBikeData],
]
const sources = {
  power: ['power', 'ftms'],
  cadence: ['csc', 'power', 'ftms'],
  speed: ['csc', 'power', 'ftms'],
  heartRate: ['hr', 'ftms'], resistance: ['ftms'], calories: ['ftms'],
}
const sourceEntries = Object.entries(sources)
const maxima = { power: 5000, cadence: 250, speed: 160, heartRate: 250, resistance: 32767, calories: 65534 }
const services = channels.map(([, service]) => service)
const FRESHNESS = 5000

export const requestOptions = {
  filters: [
    ...services.map(id => ({ services: [id] })),
    { namePrefix: 'TURNO' }, { namePrefix: 'MISURO' }, { namePrefix: 'ELITE' },
  ],
  optionalServices: services,
}

export const heartRateRequestOptions = {
  filters: [
    { services: [UUID.HEART_RATE] },
    { namePrefix: 'COROS' }, { namePrefix: 'DECATHLON' }, { namePrefix: 'GPS500' }, { namePrefix: 'GPS 500' },
    { namePrefix: 'KIPRUN' }, { namePrefix: 'KALENJI' }, { namePrefix: 'GARMIN' }, { namePrefix: 'POLAR' },
    { namePrefix: 'WAHOO' }, { namePrefix: 'SUUNTO' }, { namePrefix: 'COOSPO' }, { namePrefix: 'MAGENE' },
    { namePrefix: 'IGPSPORT' }, { namePrefix: 'HRM' }, { namePrefix: 'HR' },
  ],
  optionalServices: services,
}

export const allDevicesRequestOptions = {
  acceptAllDevices: true,
  optionalServices: services,
}

export function availability() {
  if (!globalThis.isSecureContext) return 'Pour le Bluetooth, ouvrez COL. en HTTPS ou sur localhost.'
  if (!globalThis.navigator?.bluetooth?.requestDevice) return 'Web Bluetooth est indisponible ici. Utilisez un navigateur compatible ou le mode démo.'
  return ''
}

class Link {
  constructor(device, hub) {
    this.device = device
    this.hub = hub
    this.generation = 0
    this.attempt = 0
    this.subscriptions = []
    this.profiles = new Set()
    this.data = {}
    this.state = 'disconnected'
    this.onDrop = () => {
      if (device.gatt.connected || this.state === 'removed') return
      this.clear()
      this.retryLater()
    }
    device.addEventListener('gattserverdisconnected', this.onDrop)
  }

  status(state) {
    this.state = state
    this.hub.change()
  }

  clear() {
    this.generation++
    clearTimeout(this.timer)
    this.control?.dispose()
    this.control = null
    for (const [char, fn] of this.subscriptions) char.removeEventListener('characteristicvaluechanged', fn)
    this.subscriptions.length = 0
    this.data = {}
    this.lastData = null
  }

  retryLater() {
    clearTimeout(this.timer)
    const delay = Math.min(15000, 1000 * 2 ** Math.min(this.attempt++, 4))
    this.timer = setTimeout(() => this.connect(), delay)
    this.status('reconnecting')
  }

  async connect() {
    if (this.state === 'removed' || this.state === 'connecting' || this.state === 'connected') return
    this.clear()
    const generation = this.generation
    const current = () => generation === this.generation
    this.status('connecting')
    const subscribe = async (char, fn) => {
      await char.startNotifications()
      if (!current()) return false
      if (fn) {
        char.addEventListener('characteristicvaluechanged', fn)
        this.subscriptions.push([char, fn])
      }
      return true
    }
    try {
      const server = await this.device.gatt.connect()
      if (!current()) {
        if (this.state === 'removed' && !this.hub.links.has(this.device.id)) server.disconnect()
        return
      }
      const profiles = new Set()
      // Opérations GATT en série pour les piles qui refusent des requêtes parallèles.
      for (const [protocol, serviceId, charId, decode] of channels) {
        if (!current()) return
        try {
          const service = await server.getPrimaryService(serviceId)
          if (!current()) return
          const char = await service.getCharacteristic(charId)
          const tracker = new RevolutionTracker()
          const handler = event => {
            if (!current() || !this.device.gatt.connected) return
            try {
              const data = decode(event.target.value)
              const now = this.hub.now()
              if (data.crank || data.wheel) {
                Object.assign(data, tracker.read(data, now, this.hub.circumference()))
              }
              this.update(protocol, data, now)
            } catch (error) {
              // Une trame tronquée ne rafraîchit jamais les valeurs précédentes.
              this.error = error.message
            }
          }
          if (!current() || !(await subscribe(char, handler))) return
          profiles.add(protocol)
          if (protocol === 'ftms') await this.discoverControl(service, subscribe, current)
        } catch {
          // Ce service peut manquer ou ne pas proposer la notification attendue.
        }
      }
      if (!current()) return
      if (!profiles.size) throw new Error('Aucun service vélo ou cardio compatible détecté.')
      if (!server.connected) throw new Error('Connexion interrompue.')
      this.profiles = profiles
      this.connectedAt = this.hub.now()
      this.attempt = 0
      this.wasConnected = true
      this.error = null
      this.status('connected')
    } catch (error) {
      if (!current()) return
      this.clear()
      this.error = error.message
      if (this.wasConnected) this.retryLater()
      else this.status('failed')
    }
  }

  async discoverControl(ftms, subscribe, current) {
    try {
      const features = await ftms.getCharacteristic(UUID.FITNESS_MACHINE_FEATURE)
      if (!current() || !supportsSimulation(await features.readValue())) return
    } catch {
      // Certains appareils exposent 2AD9 mais pas 2ACC. Leur indication
      // d'acceptation reste obligatoire avant tout pilotage.
    }
    if (!current()) return
    const point = await ftms.getCharacteristic(UUID.FITNESS_MACHINE_CONTROL_POINT)
    if (!current() || !(await subscribe(point))) return
    this.control = new FtmsControl(point, () => this.hub.change())
    try {
      const status = await ftms.getCharacteristic(UUID.FITNESS_MACHINE_STATUS)
      if (!current()) return
      await subscribe(status, event => {
        if (!current()) return
        const packet = event.target.value
        if (packet.byteLength && packet.getUint8(0) === 0xff) this.control?.lost()
      })
    } catch { /* Notification de statut facultative. */ }
  }

  update(protocol, sample, now) {
    const channel = this.data[protocol] ??= {}
    if (protocol === 'ftms' && sample.energy != null) sample.calories = sample.energy
    for (const field of Object.keys(sources)) {
      const value = sample[field]
      if (!Number.isFinite(value) || value > maxima[field] || value < (field === 'power' ? -2000 : field === 'resistance' ? -32768 : 0)) continue
      channel[field] = { value: field === 'resistance' ? value : Math.max(0, value), time: now }
      this.lastData = now
    }
    if (protocol === 'hr' && sample.heartRate == null) delete channel.heartRate
    this.hub.change()
  }

  get bike() {
    return this.profiles.has('ftms') || this.profiles.has('power') || this.profiles.has('csc')
  }

  get hr() {
    return this.profiles.has('hr') || Boolean(this.data.ftms?.heartRate)
  }

  disconnect() {
    this.device.removeEventListener('gattserverdisconnected', this.onDrop)
    this.clear()
    this.state = 'removed'
    if (this.device.gatt.connected) this.device.gatt.disconnect()
    this.hub.change()
  }
}

export class BluetoothHub extends EventTarget {
  constructor({ circumference = () => 2.105, now = () => performance.now() } = {}) {
    super()
    this.links = new Map()
    this.circumference = circumference
    this.now = now
  }

  change() { this.dispatchEvent(new Event('change')) }

  async choose(options = requestOptions) {
    const reason = availability()
    if (reason) throw new Error(reason)
    // Appelé directement depuis le geste utilisateur.
    const device = await navigator.bluetooth.requestDevice(options)
    return this.attach(device)
  }

  async attach(device) {
    let link = this.links.get(device.id)
    if (!link) {
      link = new Link(device, this)
      this.links.set(device.id, link)
    }
    await link.connect()
    return link
  }

  remove(id) {
    const link = this.links.get(id)
    this.links.delete(id)
    link?.disconnect()
  }

  get ready() {
    return [...this.links.values()].some(link => link.state === 'connected' && link.bike)
  }

  get control() {
    for (const link of this.links.values()) {
      if (link.state === 'connected' && link.control) return link.control
    }
    return null
  }

  neutral() {
    for (const link of this.links.values()) link.control?.neutral()
  }

  read(links = this.links.values()) {
    const connected = Array.from(links).filter(link => link.state === 'connected')
    const now = this.now()
    const result = {}
    // Priorité aux capteurs dédiés. On ne remplace que les mesures absentes
    // ou périmées, indépendamment pour chaque champ.
    for (const [field, profiles] of sourceEntries) {
      if (field !== 'resistance' && field !== 'calories') result[field] = null
      for (const profile of profiles) {
        for (const device of connected) {
          const sample = device.data[profile]?.[field]
          if (!sample || now - sample.time > FRESHNESS) continue
          result[field] = sample.value
          break
        }
        if (result[field] != null) break
      }
    }
    return result
  }
}
