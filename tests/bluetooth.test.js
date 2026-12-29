import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setImmediate as tick, setTimeout as wait } from 'node:timers/promises'
import { allDevicesRequestOptions, BluetoothHub, heartRateRequestOptions } from '../src/devices/bluetooth.js'
import { FtmsControl } from '../src/devices/ftms.js'
import { SensorSource } from '../src/devices/sensor-source.js'
import { DemoSource, Ride } from '../src/simulation/ride.js'
import { circuits } from '../src/simulation/circuits.js'

class Characteristic extends EventTarget {
  constructor() {
    super()
    this.writes = []
    this.subscriptions = 0
  }
  emit(...bytes) {
    this.value = new DataView(Uint8Array.from(bytes).buffer)
    this.dispatchEvent(new Event('characteristicvaluechanged'))
  }
  async startNotifications() { this.subscriptions++ }
  async readValue() { return this.value }
  async writeValueWithResponse(data) { this.writes.push([...data]) }
}

class Device extends EventTarget {
  constructor(id, profiles) {
    super()
    this.id = this.name = id
    this.gatt = {
      connected: false,
      connect: async () => {
        this.gatt.connected = true
        return this.gatt
      },
      disconnect: () => {
        this.gatt.connected = false
        this.dispatchEvent(new Event('gattserverdisconnected'))
      },
      getPrimaryService: async id => {
        if (!profiles[id]) throw new Error('Service absent')
        return {
          async getCharacteristic(char) {
            if (!profiles[id][char]) throw new Error('Caractéristique absente')
            return profiles[id][char]
          },
        }
      },
    }
  }
}

test('pilotage · attendre chaque indication et ne garder que la pente la plus récente', async () => {
  const point = new Characteristic()
  const sim = new FtmsControl(point, null, { interval: 0 })
  sim.setGrade(5, 50)
  sim.setGrade(8, 50)
  await tick()
  assert.deepEqual(point.writes, [[0]])
  point.emit(128, 17, 1) // indication sans rapport
  await tick()
  assert.equal(point.writes.length, 1)
  point.emit(128, 0, 1)
  await tick()
  assert.deepEqual(point.writes.at(-1), [17, 0, 0, 144, 1, 40, 32])
  sim.setGrade(-3, 100)
  sim.setGrade(-6, 100)
  assert.equal(point.writes.length, 2)
  point.emit(128, 17, 1)
  await tick()
  assert.equal(sim.state, 'active')
  assert.deepEqual(point.writes.at(-1), [17, 0, 0, 168, 253, 40, 32])
  sim.neutral()
  point.emit(128, 17, 1)
  await tick()
  assert.deepEqual(point.writes.at(-1), [17, 0, 0, 0, 0, 40, 32])
  point.emit(128, 17, 1)
  await tick()
  assert.equal(point.writes.length, 4)
  sim.dispose()
})

test('pilotage · refus, silence et révocation ne bloquent pas les mesures', async () => {
  for (const mode of ['refus', 'silence', 'révocation', 'déconnexion', 'erreur']) {
    const point = new Characteristic()
    if (mode === 'erreur') point.writeValueWithResponse = async data => {
      point.writes.push([...data]); throw new Error('indisponible')
    }
    const sim = new FtmsControl(point, null, { timeout: 16 })
    sim.setGrade(7, 100)
    if (mode === 'refus') point.emit(128, 0, 5)
    if (mode === 'révocation') sim.lost()
    if (mode === 'déconnexion') sim.dispose()
    await wait(22)
    sim.setGrade(8, 100)
    assert.equal(sim.state, mode === 'déconnexion' ? 'closed' : 'unavailable')
    assert.deepEqual(point.writes, [[0]])
    sim.dispose()
  }
})

test('priorité par champ, sources multiples, invalidation immédiate et fraîcheur', async () => {
  let now = 15
  const hub = new BluetoothHub({ now: () => now })
  const ftms = new Characteristic(), power = new Characteristic(), cardio = new Characteristic()
  const bike = new Device('vélo', { 0x1826: { 0x2ad2: ftms }, 0x1818: { 0x2a63: power } })
  const belt = new Device('ceinture', { 0x180d: { 0x2a37: cardio } })
  await hub.attach(bike)
  await hub.attach(belt)
  assert.equal(hub.ready, true)
  assert.equal(hub.control, null)
  power.emit(0, 0, 241, 0)
  cardio.emit(0, 135)
  now += 10
  ftms.emit(0x44, 2, 0x80, 0x0c, 173, 0, 210, 0, 142)
  assert.deepEqual(hub.read(), { speed: 32, cadence: 86.5, power: 241, heartRate: 135 })
  belt.gatt.disconnect()
  assert.equal(hub.read().heartRate, 142)
  now += 4995
  assert.equal(hub.read().power, 210)
  ftms.emit(0x44, 2, 255) // trame incomplète
  now += 10
  assert.deepEqual(hub.read(), { speed: null, cadence: null, power: null, heartRate: null })
  hub.remove(belt.id)
  hub.remove(bike.id)
  assert.equal(hub.links.size, 0)
})

test('perte du home trainer et reconnexion automatique en conservant la sortie', async () => {
  const data = new Characteristic(), point = new Characteristic(), status = new Characteristic()
  const bike = new Device('HT', { 0x1826: { 0x2ad2: data, 0x2ad9: point, 0x2ada: status } })
  const hub = new BluetoothHub()
  const link = await hub.attach(bike)
  const options = { intensity: 80, body: 68, bike: 8 }
  const source = new SensorSource(hub, options)
  const ride = new Ride(circuits[0], options, source)
  data.emit(0x44, 0, 0, 0, 170, 0, 204, 0)
  assert.ok(source.refresh())
  ride.advance(10)
  const old = ride.summary()
  source.grade(6)
  assert.deepEqual(point.writes, [[0]])
  bike.gatt.disconnect()
  assert.equal(link.state, 'reconnecting')
  data.emit(0x40, 0, 0, 0, 255, 0)
  assert.equal(source.refresh(), false)
  assert.equal(hub.control, null)
  await wait(1100)
  assert.equal(link.state, 'connected')
  assert.equal(data.subscriptions, 2)
  assert.equal(source.refresh(), false)
  assert.deepEqual(ride.summary(), old)
  data.emit(0x44, 0, 0, 0, 171, 0, 246, 0)
  assert.equal(source.refresh(), true)
  ride.advance(2)
  assert.ok(ride.time > old.time)
  assert.ok(ride.rider.distance > old.distance)
  assert.equal(ride.maxPower, 246)
  source.grade(3)
  assert.deepEqual(point.writes, [[0], [0]])
  status.emit(255)
  assert.equal(hub.control.state, 'unavailable')
  assert.equal(source.refresh(), true)
  hub.remove(bike.id)
  assert.equal(link.state, 'removed')
})

test('2ACC explicite sans simulation, lecture simple et estimation CSC indiquée', async () => {
  const data = new Characteristic(), point = new Characteristic(), features = new Characteristic()
  features.emit(0, 0, 0, 0, 0xff, 0, 0, 0)
  const bike = new Device('HT', { 0x1826: { 0x2ad2: data, 0x2ad9: point, 0x2acc: features } })
  const hub = new BluetoothHub()
  await hub.attach(bike)
  assert.equal(hub.control, null)
  assert.equal(point.subscriptions, 0)
  data.emit(0, 0, 0x80, 0x0c)
  const source = new SensorSource(hub, { body: 70, bike: 8 })
  assert.ok(source.refresh())
  assert.equal(source.read().estimated, true)
  assert.ok(source.read().power > 0)
  hub.remove(bike.id)
})

test('options cardio pour montres (Coros / GPS500) et mode démo avec cardio réel', async () => {
  assert.ok(heartRateRequestOptions.filters.some(f => f.services?.includes(0x180d)))
  assert.ok(heartRateRequestOptions.filters.some(f => f.namePrefix === 'COROS'))
  assert.ok(heartRateRequestOptions.filters.some(f => f.namePrefix === 'GPS500'))
  assert.equal(allDevicesRequestOptions.acceptAllDevices, true)
  assert.ok(allDevicesRequestOptions.optionalServices.includes(0x180d))

  const hub = new BluetoothHub()
  const cardio = new Characteristic()
  const watch = new Device('COROS GPS500', { 0x180d: { 0x2a37: cardio } })
  const link = await hub.attach(watch)
  assert.equal(link.bike, false)
  assert.equal(link.hr, true)
  assert.equal(hub.ready, false)

  const demo = new DemoSource(200, () => hub.read().heartRate)
  assert.notEqual(demo.read(1 / 60).heartRate, 148)
  cardio.emit(0, 148)
  assert.equal(demo.read(1 / 60).heartRate, 148)
  hub.remove(watch.id)
})
