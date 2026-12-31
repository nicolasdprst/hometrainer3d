import test from 'node:test'
import assert from 'node:assert/strict'
import { circuits } from '../src/simulation/circuits.js'
import { acceleration } from '../src/simulation/physics.js'
import { gap, slipstream } from '../src/simulation/peloton.js'
import { Ride, DemoSource, TICK, WHEEL_RADIUS, updatePose } from '../src/simulation/ride.js'
import { TAU, mod } from '../src/math.js'
import { duration, number } from '../src/ui/format.js'

const options = { body: 75, bike: 9 }
const near = (a, b, delta = 1e-6) => assert.ok(Math.abs(a - b) < delta, `${a} ≠ ${b}`)

test('trois boucles continues au raccord, distances, pentes et dénivelés', () => {
  assert.deepEqual(circuits.map(c => c.id), ['riviera', 'forest', 'alpine'])
  for (const [i, route] of circuits.entries()) {
    near(route.length, [10919, 10811, 15670][i], 1)
    near(route.gain, [36, 171, 618][i], 1)
    const limit = [2, 7.1, 11.1][i]
    let previous = route.at(-1), ascent = 0
    for (let d = 0; d < route.length; d++) {
      const current = route.at(d)
      assert.ok(Math.abs(current.grade) <= limit)
      near(Math.hypot(current.dx, current.dz), 1, .001)
      near(Math.hypot(current.x - previous.x, current.y - previous.y, current.z - previous.z), 1, .002)
      ascent += Math.max(0, current.y - previous.y)
      previous = current
    }
    near(ascent, route.gain, .1)
    const a = route.at(-.5, 1)
    const b = route.at(2 * route.length - .5, 1)
    for (const field of Object.keys(a)) near(a[field], b[field])
  }
})

test('inertie, pente, masse, traînée, démarrage et aspiration', () => {
  const steady = acceleration(10, 234, 84, 0, 0)
  near(steady, 0, .002)
  assert.ok(acceleration(10, 234, 84, 6, 0) < steady)
  assert.ok(acceleration(10, 234, 84, 0, 2000) > steady)
  assert.ok(acceleration(0, 0, 84, -5, 0) > 0)
  assert.ok(acceleration(1, 250, 84, 0, 0) > acceleration(1, 250, 105, 0, 0))
  const gain = slipstream(3, 0, 10)
  assert.ok(gain > .25 && gain < .4)
  assert.ok(acceleration(10, 234, 84, 0, 0, gain) > steady)
  assert.equal(slipstream(3, 2, 10), 0)
  assert.equal(slipstream(15, 0, 10), 0)
  near(gap(9999, 2, 10000), 3)
  near(gap(1, 9998, 10000), -3)
  const demo = new DemoSource(0)
  const ride = new Ride(circuits[0], options, demo)
  ride.advance(5)
  assert.equal(ride.rider.distance, 0)
  demo.watts = 200
  ride.advance(10)
  const before = ride.rider.speed
  demo.watts = 0
  ride.advance(1)
  assert.ok(ride.rider.speed > 0 && ride.rider.speed < before)
})

test('pas fixe, synchronisation des roues et des pédales, pause et résumé pondéré', () => {
  let metrics = { power: 180, cadence: 90 }
  const ride = new Ride(circuits[0], options, { read: () => metrics })
  for (let i = 0; i < 30; i++) ride.advance(1 / 30)
  near(ride.rider.crank, Math.PI)
  near(ride.rider.wheel, mod(ride.rider.distance / WHEEL_RADIUS, TAU))
  const before = ride.summary()
  ride.paused = true
  ride.advance(30)
  assert.deepEqual(ride.summary(), before)
  ride.paused = false
  metrics = { power: 300, cadence: 60, estimated: true }
  ride.advance(2)
  metrics = { power: 0, cadence: null }
  ride.advance(1)
  const summary = ride.summary()
  near(summary.time, 4)
  near(summary.cadence, 70)
  near(summary.power, 195)
  near(summary.maxPower, 300)
  assert.ok(summary.distance > before.distance && summary.gain > 0)
  assert.ok(summary.usedEstimation)
  assert.equal(number(null), '—')
  assert.equal(duration(3725), '1:02:05')
  assert.equal(duration(59.99), '00:59')
})

test('résultats indépendants de la fréquence de rendu', () => {
  const simulate = hz => {
    const ride = new Ride(circuits[1], { ...options, count: 4 }, new DemoSource())
    for (let i = 0; i < hz * 15; i++) ride.advance(1 / hz)
    return ride.summary()
  }
  const reference = simulate(60)
  for (const hz of [24, 30, 50, 90, 120, 144]) {
    const summary = simulate(hz)
    near(summary.time, 15)
    near(summary.distance, reference.distance)
    near(summary.cadence, reference.cadence)
  }
})

for (const route of circuits) {
  test(route.name + ' · à 8 W/kg, dépassement et progression sans double intégration', () => {
    const ride = new Ride(route, options, new DemoSource(600))
    const first = ride.bots[0]
    assert.ok(first.distance > 0)
    for (let i = 0; i < 60 * 45; i++) {
      ride.step(TICK)
      for (const bot of ride.bots) {
        const dx = bot.distance - bot.previous
        assert.ok(dx >= 0 && dx <= (bot.speed + .1) * TICK)
      }
      if (ride.rider.distance >= first.distance) {
        assert.ok(Math.abs(first.lane - ride.rider.lane) >= .97)
        return
      }
    }
    assert.fail('Le premier cycliste reste hors de portée')
  })

  test(route.name + ' · les dix autres cyclistes démarrent en mouvement sur toute la boucle', () => {
    const { bots } = new Ride(route, { ...options, count: 10 }, new DemoSource())
    const segments = bots.map((bot, i) => (bots[(i + 1) % bots.length].distance - bot.distance + route.length) % route.length)
    assert.ok(segments.every(d => d > .06 * route.length && d < .14 * route.length))
    assert.ok(bots.every(bot => bot.speed > 0 && bot.distance < route.length))
    assert.equal(bots[0].distance, 43)
  })

  test(route.name + ' · dix cyclistes, insertions, dépassements et passage de la ligne', () => {
    const demo = new DemoSource()
    const ride = new Ride(route, { ...options, count: 10 }, demo)
    assert.equal(new Set(ride.bots.map(bot => bot.jersey)).size, 10)
    // Rassembler temporairement les vélos de part et d'autre de la ligne pour
    // éprouver les changements de file sans attendre de rattraper tout le monde.
    const positions = [0, 5.8, 7.6, 11.4, 15.7, 18.1, -3.6, -6.9, 22.2, 24.7, -9.3]
    ride.pack.forEach((r, i) => {
      r.distance = positions[i]
      r.speed = 0
      updatePose(route, r, r.distance, 0)
    })
    let changed = false, drafting = false
    const initial = ride.pack.map(r => r.lane)
    for (let step = 0; step < 60 * 90; step++) {
      demo.watts = [200, 400, 0, 600, 150, 100][Math.floor(step / 900)]
      ride.step(TICK)
      for (let i = 0; i < ride.pack.length; i++) {
        const a = ride.pack[i]
        assert.ok(a.distance >= a.previous && Math.abs(a.lane) <= 2.56)
        if (a.lane !== initial[i]) changed = true
        if (a.draft > .04) drafting = true
        for (let j = 0; j < i; j++) {
          const b = ride.pack[j]
          assert.ok(Math.abs(a.lane - b.lane) >= .97 || Math.abs(gap(a.distance, b.distance, route.length)) >= 2.2399)
        }
      }
    }
    assert.ok(changed && drafting)
  })
}

test('peloton personnalisé et départ automatique indépendant des réglages manuels', () => {
  const route = circuits[0]
  const ride = settings => new Ride(route, { ...options, ...settings }, new DemoSource())
  assert.equal(ride({ count: 0 }).bots.length, 0)
  const manual = ride({ count: 6, level: 'race' })
  assert.equal(manual.bots.length, 6)
  for (const bot of manual.bots) near(bot.personalPace / bot.body, 3.6)
  const automatic = ride({ count: 0, level: 'race', autoPopulation: true })
  assert.deepEqual(automatic.bots, ride({ autoPopulation: true }).bots)
})

test('IA du peloton · prise de roue, relais, attaque et explosion', () => {
  const route = circuits[0]
  const demo = new DemoSource(320)
  const ride = new Ride(route, { ...options, autoPopulation: true }, demo)
  const bot = ride.bots.find(b => b.type === 'sporty' || b.type === 'experienced')
  assert.ok(bot)
  ride.rider.distance = 100
  ride.rider.speed = 11
  bot.distance = 94
  bot.speed = 11
  bot.lane = ride.rider.lane
  bot.line = ride.rider.line
  const tactics = new Set()
  for (let i = 0; i < 60 * 35; i++) {
    ride.step(TICK)
    tactics.add(bot.tactic)
  }
  assert.ok(tactics.has('wheel') || tactics.has('relay'))

  // En forçant un rythme trop élevé, l'endurance baisse jusqu'à l'explosion.
  bot.stamina = 0.08
  bot.tactic = 'wheel'
  bot.tacticUntil = 0
  bot.blownUntil = 0
  bot.distance = ride.rider.distance - 4
  bot.speed = ride.rider.speed
  bot.lane = ride.rider.lane
  bot.line = ride.rider.line
  demo.watts = 340
  for (let i = 0; i < 60 * 8; i++) {
    ride.step(TICK)
    if (bot.tactic === 'blown') break
  }
  assert.equal(bot.tactic, 'blown')
  assert.ok(bot.watts < bot.personalPace * 0.7)
})

test('une durée invalide ne corrompt pas le prochain pas de simulation', () => {
  const ride = new Ride(circuits[0], { ...options, count: 0 }, new DemoSource())
  ride.advance(TICK / 2)
  for (const dt of [-1, NaN, undefined]) ride.advance(dt)
  ride.advance(TICK / 2)
  assert.equal(ride.time, TICK)
})
