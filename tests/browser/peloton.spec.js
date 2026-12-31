import { test, expect } from '@playwright/test'

test('roue, dépassement, interpolation et diagnostic du peloton', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 400 })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto('/hometrainer3d/?debugPack')
  const result = await page.evaluate(async () => {
    const { RideRenderer } = await import('./src/world/renderer.js')
    const { Ride, DemoSource } = await import('./src/simulation/ride.js')
    const { circuits } = await import('./src/simulation/circuits.js')
    document.querySelector('#menu').hidden = true
    document.querySelector('#ride').hidden = false
    const engine = new RideRenderer(document.querySelector('#world'), 'medium')
    const ride = new Ride(circuits[1], { body: 75, bike: 9, count: 1 }, new DemoSource(234))
    const [player, bot] = ride.pack
    Object.assign(bot, { lane: .9, aim: .9, distance: 3.5, speed: 10, personalPace: 234, watts: 234 })
    player.speed = 10
    engine.start(ride)
    await engine.player.ready
    ride.advance(4.01)
    engine.draw(.01)
    const following = player.target === bot && player.draft > .2
    const smooth = player.previous < player.visual.distance && player.visual.distance < player.distance
    const debug = document.querySelector('#pack-debug').textContent
    ride.source.watts = 620
    ride.advance(9)
    engine.draw(.02)
    const passed = player.distance > bot.distance
    engine.dispose()
    return { following, smooth, passed, debug }
  })
  expect(result.following && result.smooth && result.passed).toBe(true)
  expect(result.debug).toContain('FOLLOW_WHEEL')
  expect(result.debug).toContain('appels GL')
  await expect(page.locator('#pack-debug')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('150 bots, modèles réutilisés et diagnostic masqué par défaut', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 400 })
  await page.goto('/hometrainer3d/')
  const result = await page.evaluate(async () => {
    const { RideRenderer } = await import('./src/world/renderer.js')
    const { Ride, DemoSource } = await import('./src/simulation/ride.js')
    const { circuits } = await import('./src/simulation/circuits.js')
    document.querySelector('#menu').hidden = true
    document.querySelector('#ride').hidden = false
    const engine = new RideRenderer(document.querySelector('#world'), 'medium')
    const ride = new Ride(circuits[1], { body: 75, bike: 9, populationSize: 150 }, new DemoSource(220))
    ride.bots.forEach((bot, i) => { bot.distance = 500 + 5 * i })
    ride.bots[0].distance = 4
    engine.start(ride)
    await engine.player.ready
    // Les modèles suivants entrent dans le champ pendant la sortie, avec dt > 0.
    ride.bots.slice(0, 30).forEach((bot, i) => { bot.distance = 4 + 3 * i })
    const invalid = new Set()
    const drawn = new Set()
    for (let frame = 0; frame < 5; frame++) {
      ride.advance(1 / 60)
      engine.draw(1 / 60)
      for (const { model, bot, shadow } of engine.followers) {
        if (!model.root.visible || !shadow.visible) continue
        if (!model.mesh.matrixWorld.elements.every(Number.isFinite) ||
            model.mesh.skeleton.bones.some(bone => !bone.matrixWorld.elements.every(Number.isFinite))) {
          invalid.add(bot.index)
        }
        model.mesh.onAfterRender = (_, __, camera) => {
          if (camera === engine.camera) drawn.add(bot.index)
        }
      }
    }
    const result = { invalid: [...invalid], drawn: [...drawn], bots: ride.bots.length, pool: engine.followers.length,
      visible: engine.followers.filter(slot => slot.model.root.visible).length,
      debug: !!document.querySelector('#pack-debug') }
    engine.dispose()
    return result
  })
  expect(result.invalid).toEqual([])
  expect(result.drawn).toContain(1)
  expect(result.bots).toBe(150)
  expect(result.visible).toBeGreaterThanOrEqual(30)
  expect(result.pool).toBe(result.visible)
  expect(result.debug).toBe(false)
})
