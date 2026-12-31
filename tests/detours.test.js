import test from 'node:test'
import assert from 'node:assert/strict'
import { circuits, rivieraRoute } from '../src/simulation/circuits.js'
import { advance, requiredPower, ROLLING } from '../src/simulation/physics.js'
import { buildSector } from '../src/world/sector.js'

test('Les quatre choix indépendants donnent 16 boucles fermées', () => {
  const lengths = new Set()
  for (let mask = 0; mask < 16; mask++) {
    const route = rivieraRoute(mask)
    lengths.add(route.length)
    if (!mask) {
      assert.equal(route, circuits[0])
      continue
    }
    assert.deepEqual(route.at(0), route.at(route.length))
    assert.ok(route.path.every(p => Math.abs(p.grade) < 4 && Number.isFinite(p.curve)))
    for (const [i, anchor] of [5, 13, 22, 31].entries()) {
      const s = route.anchorDistances[anchor]
      const expected = mask & (1 << i) ? (i % 2 ? 'cobbles' : 'gravel') : 'asphalt'
      assert.equal(route.surfaceAt(s), expected)
      assert.equal(route.surfaceAt(s + route.length), expected)
    }
  }
  assert.equal(lengths.size, 16)
})

test('Le roulement augmente selon la pancarte et revient au niveau du bitume', () => {
  const route = rivieraRoute(15)
  const speeds = []
  const asphalt = { mass: 84, watts: 200, speed: 9, distance: 0, road: { grade: 0, y: 10 } }
  for (let k = 0; k < 3600; k++) advance(asphalt, 1 / 60)
  const output = {}
  for (const b of route.branches) {
    const { entry, exit, difficulty } = b
    const before = route.at(entry - 1, 0, output).rolling
    assert.equal(before, ROLLING)
    assert.ok(route.at(entry + 3).rolling > before && route.at(entry + 3).rolling < difficulty.rolling)
    assert.equal(route.at(exit - 8 + route.length).rolling, difficulty.rolling)
    const road = route.at(entry + 20, 0, output)
    const rider = { road, speed: 9, distance: 0, mass: 84, watts: 200, draft: 0 }
    road.grade = 0
    road.y = 10
    const watts = requiredPower(rider, 0)
    const steady = { ...rider, watts }
    advance(steady, 1 / 60)
    assert.equal(steady.speed, 9)
    for (let k = 0; k < 3600; k++) advance(rider, 1 / 60)
    speeds.push(rider.speed)
    assert.equal(route.at(exit + 1, 0, output).rolling, ROLLING)
  }
  assert.ok(asphalt.speed > speeds[0] && speeds[0] > speeds[1] && speeds[1] === speeds[2] && speeds[2] > speeds[3])
})

test('Chaque variante possède une seule pancarte sur son approche', () => {
  const route = rivieraRoute(15)
  for (const { entry } of route.branches) {
    const index = Math.floor(entry / route.sectorSpan - .5)
    const { sign } = buildSector(route, index, route.sectorSpan, true)
    assert.equal(sign.attributes.position.count, 4)
    assert.ok(!buildSector(route, index + 1, route.sectorSpan, false).sign)
  }
})
