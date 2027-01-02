import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { circuits, rivieraRoute } from '../src/simulation/circuits.js'
import { measuredRoute } from '../src/simulation/catalog.js'
import { nearSign, raceGates, raceSegments, segmentAt, segmentProfile, signStation } from '../src/simulation/segments.js'
import { raceFurniture } from '../src/world/race.js'
import { coastBanks } from '../src/world/coast.js'
import { atlasHeight } from '../src/world/sectorSigns.js'

const ventoux = measuredRoute(JSON.parse(readFileSync('public/col-assets/ventoux/route.json')))

test('Les portiques et le profil suivent les surfaces des 16 variantes sur deux tours', () => {
  for (let mask = 0; mask < 16; mask++) {
    const route = rivieraRoute(mask)
    const sections = raceSegments(route), gates = raceGates(route)
    const branches = route.branches ?? []
    assert.equal(sections.length, branches.length)
    assert.equal(gates.length, 2 + 2 * branches.length)
    for (const [i, b] of branches.entries()) {
      const section = sections[i]
      assert.equal(section.kind, b.surface)
      assert.equal(section.name, b.name)
      assert.deepEqual(gates.filter(g => g.section === section).map(g => g.s), [b.entry, b.exit])
      assert.ok(nearSign(route, signStation(section) - 8))
      for (const offset of [0, route.length]) {
        assert.equal(segmentAt(route, offset + b.entry - 91, 90), null)
        assert.equal(segmentAt(route, offset + b.entry - 90, 90), section)
        assert.equal(segmentAt(route, offset + b.entry), section)
        assert.equal(segmentAt(route, offset + b.exit - .01), section)
        assert.equal(segmentAt(route, offset + b.exit), null)
      }
    }
  }
})

test('Les montées soutenues suivent le relief et le col est annoncé avant le prochain tour', () => {
  const [, forest, alpine] = circuits
  assert.equal(raceSegments(forest).length, 4)
  assert.equal(raceSegments(alpine).length, 1)
  const [col] = raceSegments(alpine)
  assert.equal(segmentAt(alpine, alpine.length - 91, 90), null)
  assert.equal(segmentAt(alpine, alpine.length - 60, 90), col)
  assert.equal(segmentAt(alpine, alpine.length), col)
  for (const route of [forest, alpine]) {
    for (const section of raceSegments(route)) {
      const p = segmentProfile(route, section)
      assert.equal(segmentProfile(route, section), p)
      assert.ok(p.mean > 2 && p.max100 > p.mean)
      assert.ok(Math.abs(p.height(-1) - route.at(section.entry).y) < .001)
      assert.ok(Math.abs(p.height(p.length + 1) - route.at(section.exit).y) < .001)
      // Moyenne calculée indépendamment à partir des coordonnées de la spline.
      let horizontal = 0, last = route.at(section.entry)
      for (let i = 1; i <= 100; i++) {
        const next = route.at(section.entry + i)
        horizontal += Math.hypot(next.x - last.x, next.z - last.z)
        last = next
      }
      assert.ok(Math.abs(p.grade(0, 100) - 100 * (last.y - p.height(0)) / horizontal) < .01)
    }
  }
})

test('Le Ventoux enchaîne les profils IGN à la même arche sans boucler après le sommet', () => {
  const segments = raceSegments(ventoux)
  assert.equal(segments.length, 4)
  const gates = raceGates(ventoux)
  for (const [i, section] of segments.entries()) {
    const { entry, exit } = section
    assert.equal(entry, ventoux.landmarks[i].distanceM)
    assert.equal(exit, ventoux.landmarks[i + 1].distanceM)
    assert.equal(segmentAt(ventoux, exit - .1, 90), section)
    assert.equal(segmentAt(ventoux, exit, 90), segments[i + 1] ?? null)
    const matches = gates.filter(g => g.s === exit)
    assert.equal(matches.length, 1)
    assert.equal(matches[0].type, exit === ventoux.length ? 'finish' : 'pass')
    const p = segmentProfile(ventoux, section)
    assert.ok(Math.abs(p.mean - 100 * (ventoux.at(exit).y - ventoux.at(entry).y) / p.length) < .0001)
    assert.equal(p.grade(p.length - 30, p.length + 70), p.grade(p.length - 30, p.length))
  }
  assert.equal(segmentProfile(ventoux, segments[1]).mean.toFixed(2), '9.25')
  assert.equal(segmentAt(ventoux, ventoux.length + 1, 90), null)
})

test('Un seul secteur possède chaque arche, même aux frontières du worker et à l’arrivée', () => {
  for (const route of [...circuits, rivieraRoute(15), ventoux]) {
    const span = route.isLoop ? route.length / Math.round(route.length / 52) : 120
    const emitted = []
    assert.ok(atlasHeight(route) <= 2048)
    for (let i = 0; i * span < route.length - .001; i++) {
      const from = i * span
      const batch = raceFurniture(route, from, Math.min(from + span, route.length))
      if (!batch) continue
      emitted.push(...batch.gates)
      assert.ok(batch.vertices.every(Number.isFinite))
      assert.ok(batch.uv.every(n => n >= 0 && n <= 1))
      assert.equal(batch.vertices.length / 3, batch.uv.length / 2)
      assert.ok(batch.indices.every(index => index < batch.vertices.length / 3))
    }
    assert.equal(emitted.length, raceGates(route).length)
    assert.deepEqual(new Set(emitted), new Set(raceGates(route)))
  }
})

test('Les bandes du talus restent ordonnées dans le lacet avant l’arche de la Pinède', () => {
  const route = rivieraRoute(15)
  const branch = route.branches[0]
  const coast = coastBanks(route, null, branch.from)[1]
  const inland = coastBanks(route, branch, branch.from)[1]
  assert.deepEqual(inland, coast)
  for (let s = branch.from - route.sectorSpan; s <= branch.entry; s += 2) {
    const p = route.at(s)
    const bank = coastBanks(route, route.branchAt(s), s)[1]
    let previous = 0
    for (const [x,,z] of bank) {
      const offset = (z - p.z) * p.dx - (x - p.x) * p.dz
      assert.ok(offset > previous && offset * p.curve < 1)
      previous = offset
    }
  }
})
