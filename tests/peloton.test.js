import test from 'node:test'
import assert from 'node:assert/strict'
import { Ride, DemoSource, TICK } from '../src/simulation/ride.js'
import { gap, slipstream } from '../src/simulation/peloton.js'
import { circuits } from '../src/simulation/circuits.js'

function bunch(positions, power = 234, grade = 0) {
  const route = {
    length: 5000,
    at(s, l, out = {}) { return Object.assign(out, { grade, y: 0, dx: 1, dz: 0, curve: 0 }) },
  }
  const ride = new Ride(route, { body: 75, bike: 9, count: positions.length - 1 }, new DemoSource(power))
  ride.pack.forEach((r, i) => Object.assign(r, {
    speed: 10, distance: positions[i], lane: .9, aim: .9, mass: 84,
    personalPace: 234, ftp: 252, aggression: .2, cooperation: .8, watts: 234,
  }))
  return ride
}

test('trois minutes en roue à puissance réduite puis décrochage sans assistance motrice', () => {
  const ride = bunch([0, 3.5])
  const [player, leader] = ride.pack
  leader.lane = leader.aim = .6
  ride.advance(4)
  ride.source.watts = 184
  for (let i = 0; i < 180; i++) {
    ride.advance(1)
    assert.ok(player.target === leader && Math.abs(player.lane - .6) < .01)
    assert.ok(player.draft > .22 && player.watts === 184)
    assert.ok(leader.distance - player.distance >= 2.32 && leader.distance - player.distance < 4)
  }
  ride.source.watts = 0
  ride.advance(20)
  assert.ok(!player.target && player.draft === 0 && player.speed < leader.speed)
})

test('priorité manuelle et accélération franche pour sortir', () => {
  const ride = bunch([0, 3.5])
  ride.rider.manualLane = -.4
  ride.advance(3)
  assert.ok(ride.rider.lane < -.35)
  ride.rider.manualLane = null
  ride.advance(5)
  assert.ok(ride.rider.target === ride.bots[0])
  ride.source.watts = 550
  ride.advance(8)
  assert.ok(ride.rider.distance > ride.bots[0].distance)
  assert.equal(ride.rider.reason, 'accélération')
})

test('vent transversal et saturation du sillage collectif', () => {
  assert.ok(slipstream(3, .45, 10, 1.5) > slipstream(3, -.45, 10, 1.5))
  const ride = bunch([0, 3, 6, 9])
  ride.step(TICK)
  assert.ok(ride.rider.draft > slipstream(3, 0, 10) && ride.rider.draft <= .45)
})

test('le joueur mène, puis deux bots se succèdent dans sa roue', () => {
  const ride = bunch([0, -3.5, -7, -10.5])
  const [player, a, b] = ride.pack
  ride.advance(10)
  assert.ok(a.target === player && b.target === a && a.draft > .2)
  ride.advance(17)
  assert.ok(a.state === 'TAKE_RELAY' && b.target === player)
  ride.advance(12)
  assert.ok(a.distance > player.distance && player.target === a)
})

test('rotation de cinq bots et retour dans la file', () => {
  const ride = bunch([0, 97, 93.5, 90, 86.5, 83])
  const rotated = new Set(), recovered = new Set(), pulls = new Set()
  for (let i = 0; i < 190; i++) {
    ride.advance(1)
    for (const r of ride.bots) {
      if (r.state === 'ROTATE_BACK') rotated.add(r.id)
      if (r.state === 'TAKE_RELAY') pulls.add(r.id)
      if (r.state === 'RECOVER' && r.target && r.draft > .1) recovered.add(r.id)
    }
  }
  assert.ok(rotated.size >= 3 && recovered.size >= 2 && pulls.size >= 3)
})

test('fusion de deux groupes puis fragmentation en côte', () => {
  const ride = bunch([0, 100, 96, 80, 76])
  for (const r of ride.bots.slice(2)) r.speed = 12
  ride.step(TICK)
  assert.notEqual(ride.pack[1].group, ride.pack[4].group)
  ride.advance(6)
  assert.equal(ride.pack[1].group, ride.pack[4].group)
  const weak = ride.pack[4]
  weak.ftp = weak.personalPace = 110
  const at = ride.route.at
  ride.route.at = (...args) => Object.assign(at(...args), { grade: 9 })
  ride.advance(35)
  assert.notEqual(ride.pack[1].group, weak.group)
})

test('attaque et poursuite sélective', () => {
  const ride = bunch([0, 100, 96, 92], 234, 4)
  const [a, b, c] = ride.bots
  a.aggression = .8
  a.nextAttack = 0
  b.aggression = .5
  ride.advance(1)
  assert.equal(a.state, 'ATTACK')
  assert.equal(b.state, 'CHASE')
  assert.notEqual(c.state, 'CHASE')
})

for (const size of [30, 60, 100, 150]) {
  test(`stabilité à ${size} bots, virages et raccord compris`, () => {
    const route = circuits[1]
    const ride = new Ride(route, { body: 75, bike: 9, populationSize: size }, new DemoSource(240))
    assert.equal(ride.bots.length, size)
    for (let i = 0; i < 1200; i++) {
      ride.step(TICK)
      for (const r of ride.pack) {
        assert.ok(r.distance >= r.previous && Math.abs(r.lane) <= 2.55 && Math.abs(r.sideSpeed) <= .851)
        for (const n of r.neighbors) {
          assert.ok(Math.abs(r.lane - n.lane) >= .97 || Math.abs(gap(r.distance, n.distance, route.length)) >= 2.3199)
        }
      }
    }
  })
}

test('un arrêt du joueur laisse les bots contourner son vélo', () => {
  const ride = bunch([0, -3.2], 0)
  ride.rider.speed = ride.bots[0].speed = 0
  ride.advance(23)
  assert.ok(ride.bots[0].distance > 3 && ride.rider.distance === 0)
})

test('virage serré, un pic bref ne déclenche pas de sortie de roue', () => {
  const ride = bunch([0, 3.5])
  const at = ride.route.at
  ride.route.at = (...args) => Object.assign(at(...args), { curve: .04 })
  ride.advance(2)
  ride.source.watts = 500
  ride.advance(.2)
  ride.source.watts = 210
  for (let i = 0; i < 600; i++) {
    ride.step(TICK)
    assert.equal(ride.rider.lane, .9)
    assert.ok(ride.rider.target === ride.bots[0] && ride.bots[0].distance - ride.rider.distance >= 2.32)
  }
})
