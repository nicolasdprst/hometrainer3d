// Adapté des décodeurs purs de nicolasdprst/hometraine, js/ble-protocols.js
// et du traitement CSC de js/bluetooth.js (44448c8). Pas de DOM ni de GATT.
import { clamp } from '../math.js'

export const UUID = Object.freeze({
  CYCLING_POWER: 0x1818, POWER_MEASUREMENT: 0x2a63,
  CSC: 0x1816, CSC_MEASUREMENT: 0x2a5b,
  HEART_RATE: 0x180d, HEART_RATE_MEASUREMENT: 0x2a37,
  FTMS: 0x1826, INDOOR_BIKE_DATA: 0x2ad2,
  FITNESS_MACHINE_FEATURE: 0x2acc, FITNESS_MACHINE_CONTROL_POINT: 0x2ad9,
  FITNESS_MACHINE_STATUS: 0x2ada,
})

export function viewOf(value) {
  if (value instanceof DataView) return value
  if (value instanceof ArrayBuffer) return new DataView(value)
  if (ArrayBuffer.isView(value)) return new DataView(value.buffer, value.byteOffset, value.byteLength)
  throw new TypeError('Trame BLE attendue')
}

function u24(view, offset) {
  return view.getUint16(offset, true) | (view.getUint8(offset + 2) << 16)
}

export function decodeHeartRate(value) {
  const view = viewOf(value)
  const flags = view.getUint8(0)
  const heartRate = flags & 1 ? view.getUint16(1, true) : view.getUint8(1)
  const noContact = (flags & 6) === 4
  return { heartRate: noContact || heartRate === 0 ? null : heartRate }
}

// Bluetooth GATT Specification Supplement, §3.138. Le bit « More Data »
// inverse la présence de la vitesse. Les mesures peuvent être réparties
// entre plusieurs notifications et les valeurs manquantes restent nulles.
export function decodeIndoorBikeData(value) {
  const view = viewOf(value)
  const flags = view.getUint16(0, true)
  let offset = 2
  const has = bit => Boolean(flags & (1 << bit))
  const u8 = () => view.getUint8(offset++)
  const u16 = () => { const n = view.getUint16(offset, true); offset += 2; return n }
  const i16 = () => { const n = view.getInt16(offset, true); offset += 2; return n }
  const data = {
    speed: has(0) ? null : u16() / 100,
    averageSpeed: has(1) ? u16() / 100 : null,
    cadence: has(2) ? u16() / 2 : null,
    averageCadence: has(3) ? u16() / 2 : null,
    distance: has(4) ? u24(view, offset) : null,
    resistance: null,
  }
  if (has(4)) offset += 3
  if (has(5)) {
    // Certains firmwares suivent la définition historique sint16. Compter
    // les champs suivants évite de décaler la puissance et le cardio.
    const trailing = [2, 2, 5, 1, 1, 2, 2].reduce((n, size, i) => n + (has(i + 6) ? size : 0), 0)
    const size = view.byteLength - offset - trailing
    if (size !== 1 && size !== 2) throw new RangeError('Longueur de résistance FTMS invalide')
    data.resistance = size === 1 ? u8() : i16()
  }
  data.power = has(6) ? i16() : null
  data.averagePower = has(7) ? i16() : null
  if (has(8)) {
    data.energy = u16()
    data.energyPerHour = u16()
    data.energyPerMinute = u8()
  }
  data.heartRate = has(9) ? u8() : null
  if (!data.heartRate || data.heartRate === 0xff) data.heartRate = null
  data.metabolicEquivalent = has(10) ? u8() / 10 : null
  data.elapsed = has(11) ? u16() : null
  data.remaining = has(12) ? u16() : null
  return data
}

function counters(data, offset, wheel, crank, wheelHz) {
  const fields = {}
  if (wheel) {
    fields.wheel = {
      turns: data.getUint32(offset, true), time: data.getUint16(offset + 4, true), hz: wheelHz,
    }
    offset += 6
  }
  if (crank) {
    fields.crank = {
      turns: data.getUint16(offset, true), time: data.getUint16(offset + 2, true), hz: 1024,
    }
  }
  return fields
}

export function decodeCsc(value) {
  const data = viewOf(value)
  const flags = data.getUint8(0)
  return counters(data, 1, flags & 1, flags & 2, 1024)
}

export function decodeCyclingPower(value) {
  const data = viewOf(value)
  const flags = data.getUint16(0, true)
  // Les champs équilibre gauche/droite et couple accumulé sont facultatifs.
  const offset = 4 + (flags & 1 ? 1 : 0) + (flags & 4 ? 2 : 0)
  return {
    power: data.getInt16(2, true),
    ...counters(data, offset, flags & 16, flags & 32, 2048),
  }
}

// Un exemplaire par caractéristique, recréé à chaque connexion.
// Une horloge inchangée n'est pas une nouvelle mesure de vitesse.
export class RevolutionTracker {
  read(sample, now, circumference) {
    const values = {}
    for (const kind of ['crank', 'wheel']) {
      const current = sample[kind]
      if (!current) continue
      const old = this[kind]
      const crank = kind === 'crank'
      const name = crank ? 'cadence' : 'speed'
      if (!old || current.time !== old.time || current.turns !== old.turns) {
        this[kind] = { ...current, received: now }
      }
      if (!old) continue
      const ticks = (current.time - old.time + 65536) % 65536
      if (!ticks) {
        if (now - old.received >= 2500) values[name] = 0
        continue
      }
      let turns = current.turns - old.turns
      if (crank && turns < 0) turns += 65536
      const perSecond = turns * current.hz / ticks
      const rate = perSecond * (crank ? 60 : circumference * 3.6)
      if (rate >= 0 && rate <= (crank ? 250 : 160)) values[name] = rate
    }
    return values
  }
}

export function encodeFtmsRequestControl() {
  return Uint8Array.from([0x00])
}

export function supportsSimulation(value) {
  const flags = viewOf(value).getUint32(4, true)
  return Boolean(flags & (1 << 13))
}

export function encodeSimulation(grade, intensity = 100) {
  if (!Number.isFinite(grade) || !Number.isFinite(intensity)) throw new TypeError('Pente FTMS invalide')
  // 0x11, vent (0 m/s), pente au 1/100 %, Crr = 0,004, Cw = 0,32 kg/m.
  const bytes = Uint8Array.from([0x11, 0, 0, 0, 0, 40, 32])
  const pct = Math.round(clamp(grade, -25, 25) * clamp(intensity, 0, 100))
  new DataView(bytes.buffer).setInt16(3, pct, true)
  return bytes
}
