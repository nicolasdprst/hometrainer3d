import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Decoder, Stream } from '@garmin/fitsdk'
import { fit } from '../src/sessions/fit.js'
import { Recorder } from '../src/sessions/recorder.js'
import { rivieraRoute } from '../src/simulation/circuits.js'

const summary = { started_at: '2026-01-01T00:00:00Z', duration_seconds: 2, energy_kcal: 12 }
const data = { time: [1, 2], distance: [0, 10], velosim: { circuit: 'forest', gain: 3 } }

function crc(bytes) {
  let n = 0
  for (const byte of bytes) {
    n ^= byte
    for (let i = 0; i < 8; i++) n = (n >>> 1) ^ (n & 1 ? 0xa001 : 0)
  }
  return n
}

async function decode(input) {
  const bytes = await fit(summary, input)
  assert.equal(bytes[0], 14)
  assert.equal(Buffer.from(bytes).readUInt32LE(4), bytes.length - 16)
  assert.equal(crc(bytes.slice(0, 14)), 0)
  assert.equal(crc(bytes), 0)
  const decoder = new Decoder(Stream.fromByteArray(bytes))
  assert.ok(decoder.checkIntegrity())
  const { messages, errors } = decoder.read()
  assert.deepEqual(errors, [])
  return messages
}

test('FIT vélo virtuel, unités et mesures facultatives', async () => {
  const m = await decode({ ...data, watts: [0, 212], heartRate: [null, 153], cadence: [null, 85],
    speed: [null, 36], altitude: [null, 123.4], calories: [null, 12] })
  for (const s of [m.sessionMesgs[0], m.lapMesgs[0]]) {
    assert.equal(s.sport, 'cycling')
    assert.equal(s.subSport, 'virtualActivity')
    assert.deepEqual([s.totalDistance, s.totalTimerTime, s.totalAscent, s.totalCalories], [10, 2, 3, 12])
  }
  assert.equal(m.recordMesgs.length, 2)
  const [a,b] = m.recordMesgs
  assert.equal(a.power, 0)
  for (const field of ['heartRate','cadence','speed','altitude','calories']) assert.equal(a[field], undefined)
  assert.ok(Math.abs(b.altitude - 123.4) < 1e-6)
  assert.deepEqual([b.distance,b.speed,b.heartRate,b.cadence,b.power,b.calories], [10,10,153,85,212,12])
  assert.equal(+b.timestamp, Date.parse(summary.started_at) + 2000)
})

test('Corniche, masque conservé et tours répétés', async () => {
  for (const mask of [0, 5]) {
    const route = rivieraRoute(mask)
    const { data: { velosim } } = new Recorder().finish({ route, time: 0, summary: () => ({}) })
    assert.equal(velosim.mask, mask)
    const { recordMesgs: [a,b] } = await decode({ ...data, velosim, distance: [100, 100 + 2 * route.length] })
    assert.equal(a.positionLat, b.positionLat)
    assert.equal(a.positionLong, b.positionLong)
    assert.ok(Math.abs(a.positionLong * 180 / 2 ** 31 + 150) < .1)
  }
})

test('Ventoux, départ et arrivée réels', async t => {
  const json = readFileSync('public/col-assets/ventoux/route.json')
  const route = JSON.parse(json)
  t.mock.method(globalThis, 'fetch', async () => new Response(json))
  const m = await decode({ ...data, velosim: { circuit: route.id }, distance: [0, route.lengthM] })
  for (const i of [0,-1]) {
    const p = m.recordMesgs.at(i)
    assert.ok(Math.abs(p.positionLat * 180 / 2 ** 31 - route.points.at(i)[7]) < 1e-6)
    assert.ok(Math.abs(p.positionLong * 180 / 2 ** 31 - route.points.at(i)[6]) < 1e-6)
  }
})

test('aucun circuit ou détour par défaut pour les archives', async () => {
  await assert.rejects(fit(summary, { ...data, velosim: {} }), /circuit/)
  await assert.rejects(fit(summary, { ...data, velosim: { circuit: 'riviera' } }), /Variante/)
})
