import { test, expect } from '@playwright/test'

test('Corniche · les quatre variantes sont praticables sur deux tours', async ({ page }) => {
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  await page.setViewportSize({ width: 640, height: 400 })
  await page.goto('/')
  const surfaces = await page.evaluate(async () => {
    const { RideRenderer } = await import('./src/world/renderer.js')
    const { rivieraRoute } = await import('./src/simulation/circuits.js')
    const { Ride, DemoSource, updatePose } = await import('./src/simulation/ride.js')
    document.querySelector('#menu').hidden = true
    document.querySelector('#ride').hidden = false
    const engine = new RideRenderer(document.querySelector('#world'), 'high')
    const route = rivieraRoute(15)
    const ride = new Ride(route, { body: 75, bike: 9, populationSize: 4 }, new DemoSource())
    engine.start(ride)
    await engine.player.ready
    const world = engine.landscape
    const result = []
    for (const index of [5, 13, 22, 31, 5]) {
      const distance = route.anchorDistances[index] + (result.length === 4 ? route.length : 0)
      ride.rider.distance = distance
      updatePose(route, ride.rider, distance, 0)
      world.update(distance, 0)
      engine.draw(0)
      const sector = world.sectors.get(Math.floor((distance % route.length) / world.span))
      result.push(sector.getObjectByName(route.surfaceAt(distance))?.name)
    }
    return result
  })
  expect(surfaces).toEqual(['gravel', 'cobbles', 'gravel', 'cobbles', 'gravel'])
  expect(errors).toEqual([])
})

test('Choix des variantes, mémoire et retour à la côte', async ({ page }) => {
  await page.goto('/')
  const choose = page.locator('[data-action="choose"]').first()
  await choose.tap()
  const card = page.locator('[data-circuit="riviera"]')
  const pick = bit => page.locator(`[data-detour="${bit}"]`)
  const stats = card.locator('.details span')
  const initial = await stats.innerText()
  await expect(pick(0)).toHaveAttribute('aria-pressed', 'true')
  await pick(1).tap()
  await pick(2).tap()
  await expect(stats).not.toHaveText(initial)
  const selected = await stats.innerText()
  await page.locator('[data-circuit="forest"]').tap()
  await expect(pick(1)).toBeHidden()
  await card.tap()
  await page.reload()
  await choose.tap()
  await expect(stats).toHaveText(selected)
  for (const bit of [1, 2]) await expect(pick(bit)).toHaveAttribute('aria-pressed', 'true')
  await pick(0).tap()
  await expect(stats).toHaveText(initial)
})
