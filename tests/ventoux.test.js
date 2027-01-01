import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { catalog, measuredRoute } from '../src/simulation/catalog.js'
import { Ride, DemoSource } from '../src/simulation/ride.js'
import { heightField } from '../src/world/mountain.js'
import { gap } from '../src/simulation/wheels.js'

const base = 'public/col-assets/ventoux/'
const data = JSON.parse(readFileSync(base+'route.json'))
const route = measuredRoute(data)

test('catalogue et interpolation du parcours ouvert', () => {
  assert.deepEqual(catalog.map(c=>[c.category,c.isLoop]), [
    ['fictional',true],['fictional',true],['fictional',true],['real',false],
  ])
  assert.equal(route.length,21292.08)
  assert.equal(route.path.length,4827)
  assert.deepEqual(route.at(-1),route.at(0))
  assert.deepEqual(route.at(Infinity),route.at(route.length))
  for (const mark of route.landmarks)
    assert.ok(Math.abs(route.at(mark.distanceM).altitude-mark.elevationM)<.02)
  let gain = 0
  route.path.slice(1).forEach((b,i)=>{
    const a = route.path[i]
    gain += Math.max(0,b.y-a.y)
    const p = route.at((a.s+b.s)/2)
    assert.ok(Math.abs(p.grade-(a.grade+b.grade)/2)<1e-8)
    assert.ok(Math.abs(p.x-(a.x+b.x)/2)<1e-8)
  })
  assert.ok(Math.abs(gain-route.gain)<.1)
})

test('pixels IGN, UV nord-ouest et raccord avec la route', () => {
  const meta = JSON.parse(readFileSync(base+'terrain.json'))
  const buf = readFileSync(base+meta.raster.file)
  const ground = heightField(meta,buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.length),route.path)
  const x = meta.bbox.west-meta.worldOrigin.eastingM
  const z = meta.worldOrigin.northingM-meta.bbox.north
  assert.deepEqual(ground.uv(x,z),[0,1])
  assert.deepEqual(ground.uv(x+16000,z+11800),[1,0])
  for (const j of [0,1,1179])
    assert.equal(ground.raw(x+5,z+5+10*j),buf.readUInt16LE(j*3200)*.1-309.69)
  for (const p of route.path) assert.ok(Math.abs(ground.at(p.x,p.z).y-p.y+.18)<.001)
})

test('pause, aspiration sans raccord, retrait du bot et chrono figé au sommet', () => {
  const ride = new Ride(route,{body:75,bike:9,count:1},new DemoSource())
  const bot = ride.bots[0]
  bot.distance = route.length-.01
  assert.ok(gap(bot.distance,0,Infinity)<-21000)
  ride.paused = true
  ride.advance(1)
  assert.equal(ride.time,0)
  ride.paused = false
  ride.advance(.1)
  assert.equal(bot.distance,route.length)
  assert.equal(ride.pack.length,1)
  assert.equal(ride.rider.draft,0)
  ride.rider.distance = route.length-.03
  ride.rider.speed = 3
  route.at(ride.rider.distance,0,ride.rider.road)
  ride.advance(2)
  assert.ok(ride.finished)
  assert.equal(ride.rider.distance,route.length)
  assert.ok(Math.abs(ride.time-.11)<.001)
  const result = ride.summary()
  ride.advance(10)
  assert.deepEqual(ride.summary(),result)
})

test('ascension intégrale à 250 W, un seul passage par repère et un seul bilan', () => {
  const ride = new Ride(route,{body:75,bike:9,count:0},new DemoSource(250))
  const passages = []
  ride.onLandmark = mark => passages.push(mark.id)
  ride.advance(9000)
  ride.advance(60)
  assert.deepEqual(passages,route.landmarks.map(m=>m.id))
  assert.equal(ride.finished,true)
  const result = ride.recorder.finish(ride)
  assert.ok(result.data.velosim.completed)
  assert.equal(result.summary.distance_meters,route.length)
  assert.ok(Math.abs(ride.gain-route.gain)<.02)
  assert.equal(result.data.altitude.at(-1),1898.2)
})
