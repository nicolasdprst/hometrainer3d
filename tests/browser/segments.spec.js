import { test, expect } from '@playwright/test'

test('Le profil suit les deux tours, le pourcentage et la sortie des pavés', async ({ page }) => {
  await page.goto('/hometrainer3d/')
  await page.evaluate(async () => {
    const { Ride, DemoSource, updatePose } = await import('./src/simulation/ride.js')
    const { rivieraRoute } = await import('./src/simulation/circuits.js')
    const { Hud } = await import('./src/ui/hud.js')
    document.querySelector('#menu').hidden = true
    document.querySelector('#ride').hidden = false
    const route = rivieraRoute(15)
    const ride = new Ride(route, { body: 75, bike: 9, count: 1 }, new DemoSource())
    const hud = new Hud(document.querySelector('#hud'), ride, true, () => {})
    const { entry, exit } = route.branches[1]
    window.place = (at, lap = 0) => {
      const { rider } = ride
      rider.distance = [entry - 89.5, (entry + exit) / 2, exit - 24.5, exit][at] + lap * route.length
      updatePose(route, rider, rider.distance, 0)
      hud.update()
      return rider.road.grade.toFixed(2).replace('.', ',')
    }
  })
  const panel = page.locator('.segment-panel')
  const map = page.locator('.map-section')
  const overview = page.locator('.navigation .profile')
  await expect(panel).toBeHidden()
  await expect(overview).toBeVisible()
  await page.evaluate(() => window.place(0))
  await expect(panel).toBeVisible()
  await expect(overview).toBeHidden()
  await expect(panel.locator('.segment-name')).toHaveText('Lavandes')
  await expect(panel.locator('.segment-distance')).toHaveText('Dans 90 m')
  await expect(panel.locator('.segment-quarters span')).toHaveCount(4)
  await expect(panel.locator('.segment-grade')).toHaveText('+1,67 %')
  await expect(map).not.toHaveAttribute('stroke', 'none')
  const grade = await page.evaluate(() => window.place(1))
  await expect(page.locator('[data-value=slope]')).toContainText(grade)
  await expect(panel.locator('.segment-done')).toHaveAttribute('width', '150.00')
  await expect(panel.locator('.segment-ahead')).toHaveText('100 m')
  await page.evaluate(() => window.place(2))
  await expect(panel.locator('.segment-distance')).toHaveText('Reste 25 m')
  await expect(panel.locator('.segment-ahead')).toHaveText('Fin')
  await page.evaluate(() => window.place(3))
  await expect(panel).toBeHidden()
  await expect(overview).toBeVisible()
  await expect(map).toHaveAttribute('stroke', 'none')
  await page.evaluate(() => window.place(0, 1))
  await expect(panel).toBeVisible()
  await expect(panel.locator('.segment-done')).toHaveAttribute('width', '0.00')
  await expect(page.locator('[data-value=lap]')).toHaveText('2')
  for (const [width, height] of [[1024, 768], [667, 375], [375, 812]]) {
    await page.setViewportSize({ width, height })
    const box = await panel.boundingBox()
    const actions = await page.locator('.controls').boundingBox()
    expect(box.y + box.height).toBeLessThan(actions.y)
    expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  }
})
