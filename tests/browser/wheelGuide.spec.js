import { test, expect } from '@playwright/test'

test('schéma de roue · écart entre pneus, aspiration et maintien de vitesse', async ({ page }) => {
  await page.goto('/hometrainer3d/')
  await page.evaluate(async () => {
    const { Ride, DemoSource } = await import('./src/simulation/ride.js')
    const { circuits } = await import('./src/simulation/circuits.js')
    const { Hud } = await import('./src/ui/hud.js')
    const { sense } = await import('./src/simulation/wheels.js')
    document.querySelector('#menu').hidden = true
    document.querySelector('#ride').hidden = false
    const ride = new Ride(circuits[0], { body: 75, bike: 9, count: 1 }, new DemoSource(200))
    const hud = new Hud(document.querySelector('#hud'), ride, true, () => {})
    const [player, bot] = ride.pack
    player.speed = bot.speed = 10
    player.road.grade = player.road.y = 0
    bot.lane = player.lane
    player.distance = ride.route.length - 2
    player.neighbors.push(bot)
    ride.metrics = { power: 200, cadence: 80 }
    window.setGap = meters => {
      bot.distance = meters - 2
      ride.time += 10
      player.target = meters > 0 ? bot : null
      sense(player, ride.route.length)
      hud.update()
    }
  })
  const panel = page.locator('.wheel-guide')
  await expect(panel).toBeHidden()
  await page.evaluate(() => window.setGap(13))
  await expect(panel).toBeVisible()
  await expect(panel.locator('text')).toHaveText('11,3 m')
  const before = await panel.locator('.my-bike').boundingBox()
  await page.evaluate(() => window.setGap(3))
  await expect(panel.locator('text')).toHaveText('1,3 m')
  await expect(panel.locator('[data-value=shelter]')).toHaveText('−32 %')
  await expect(panel.locator('[data-value=holdWatts]')).toHaveText('170 W')
  await expect.poll(async () => (await panel.locator('.my-bike').boundingBox()).x).toBeGreaterThan(before.x + 10)
  for (const [width, height] of [[1024, 768], [667, 375], [390, 844]]) {
    await page.setViewportSize({ width, height })
    const guide = await panel.boundingBox()
    const trip = await page.locator('.trip').boundingBox()
    expect(guide.y).toBeGreaterThan(trip.y + trip.height)
    for (const name of ['.ride-stack', '.right-stack']) {
      const box = await page.locator(name).boundingBox()
      expect(box.x + box.width <= guide.x || box.x >= guide.x + guide.width || box.y >= guide.y + guide.height).toBeTruthy()
    }
  }
  await page.evaluate(() => window.setGap(-2))
  await expect(panel).toBeHidden()
})
