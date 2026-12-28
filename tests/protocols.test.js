import test from 'node:test'
import assert from 'node:assert/strict'
import {
  decodeCsc, decodeCyclingPower, decodeHeartRate, decodeIndoorBikeData, encodeSimulation,
  RevolutionTracker, supportsSimulation,
} from '../src/devices/ble-protocols.js'

test('2AD2 · vitesse, cadence, puissance, cardio et sous-vue de tampon', () => {
  const view = Uint8Array.of(255, 0x44, 2, 0x80, 0x0c, 173, 0, 0x15, 1, 142, 255).subarray(1, 10)
  const data = decodeIndoorBikeData(view)
  assert.equal(data.speed, 32)
  assert.equal(data.cadence, 86.5)
  assert.equal(data.power, 277)
  assert.equal(data.heartRate, 142)
  assert.equal(data.distance, null)
})

test('2AD2 · tous les champs facultatifs et résistance sur un ou deux octets', () => {
  for (const resistance of [[7], [7, 0]]) {
    const bytes = Uint8Array.of(0xfe, 0x1f, 0xc4, 9, 0xb8, 11, 163, 0, 160, 0, 1, 2, 3,
      ...resistance, 255, 255, 250, 0, 0x40, 0, 0, 1, 3, 137, 84, 0xb8, 1, 90, 0)
    assert.deepEqual(decodeIndoorBikeData(bytes), {
      speed: 25, averageSpeed: 30, cadence: 81.5, averageCadence: 80,
      distance: 0x030201, resistance: 7, power: -1, averagePower: 250,
      energy: 64, energyPerHour: 256, energyPerMinute: 3,
      heartRate: 137, metabolicEquivalent: 8.4, elapsed: 440, remaining: 90,
    })
  }
})

test('2AD2 · More Data, zéro réel et notification incomplète', () => {
  const sample = decodeIndoorBikeData(Uint8Array.of(0x41, 2, 0, 0, 255))
  assert.equal(sample.power, 0)
  assert.equal(sample.speed, null)
  assert.equal(sample.cadence, null)
  assert.equal(sample.heartRate, null)
  for (const frame of [[], [0], [0, 0], [0x44, 0, 5, 0, 8, 0, 9], [0x61, 0, 6, 8]]) {
    assert.throws(() => decodeIndoorBikeData(Uint8Array.from(frame)), RangeError)
  }
})

test('2A37 · 8 bits, 16 bits, mauvais contact et trame incomplète', () => {
  assert.equal(decodeHeartRate(Uint8Array.of(0, 135)).heartRate, 135)
  assert.equal(decodeHeartRate(Uint8Array.of(7, 45, 1)).heartRate, 301)
  assert.equal(decodeHeartRate(Uint8Array.of(4, 120)).heartRate, null)
  assert.throws(() => decodeHeartRate(Uint8Array.of(1, 4)), RangeError)
})

test('2A5B · vitesse et cadence avec passage de l’horloge et des manivelles par zéro', () => {
  const first = decodeCsc(Uint8Array.of(3, 17, 0, 0, 0, 0, 0xfe, 0xff, 0xff, 0, 0xff))
  const next = decodeCsc(Uint8Array.of(3, 21, 0, 0, 0, 0, 2, 1, 0, 0, 3))
  const tracker = new RevolutionTracker()
  assert.deepEqual(tracker.read(first, 0, 2), {})
  assert.deepEqual(tracker.read(next, 1000, 2), { speed: 28.8, cadence: 120 })
  assert.deepEqual(tracker.read(next, 1800, 2), {})
  assert.deepEqual(tracker.read(next, 3800, 2), { speed: 0, cadence: 0 })
  assert.throws(() => decodeCsc(Uint8Array.of(2, 1, 1)), RangeError)
})

test('2A63 · champs facultatifs, vitesse à 2048 Hz et cadence à 1024 Hz', () => {
  const tracker = new RevolutionTracker()
  const raw = Uint8Array.of(0x35, 0, 0x3f, 1, 8, 1, 2, 99, 0, 0, 0, 0, 0, 72, 0, 0, 0)
  const sample = decodeCyclingPower(raw)
  assert.equal(sample.power, 319)
  tracker.read(sample, 0, 2)
  raw[7] = 103
  raw[12] = 8
  raw[13] = 73
  raw[16] = 4
  assert.deepEqual(tracker.read(decodeCyclingPower(raw), 1000, 2), { speed: 28.8, cadence: 60 })
})

test('2ACC et 2AD9 · capacité, pente signée et intensité bornée', () => {
  assert.ok(supportsSimulation(Uint8Array.of(0, 0, 0, 0, 0, 32, 0, 0)))
  assert.ok(!supportsSimulation(Uint8Array.of(0, 32, 0, 0, 0, 0, 0, 0)))
  assert.deepEqual([...encodeSimulation(-4.5, 50)], [17, 0, 0, 31, 255, 40, 32])
  assert.deepEqual([...encodeSimulation(6.78, 123)], [17, 0, 0, 166, 2, 40, 32])
  assert.deepEqual([...encodeSimulation(13, 0)], [17, 0, 0, 0, 0, 40, 32])
  assert.throws(() => encodeSimulation(NaN), TypeError)
})
