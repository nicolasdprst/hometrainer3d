import { test, expect } from '@playwright/test'

test('Ventoux · sélection, passages IGN, caméras et arrivée', async ({page}) => {
  const errors = []
  page.on('pageerror', e=>errors.push(e.message))
  page.on('console', m=> { if (m.type()==='error') errors.push(m.text()) })
  test.setTimeout(150000)
  await page.goto('/')
  await page.locator('[data-action="choose"]').first().click()
  await expect(page.locator('[data-circuit]')).toHaveCount(3)
  await page.locator('[data-group="real"]').click()
  await expect(page.locator('[data-circuit]')).toContainText('21,29 km')
  await page.evaluate(async () => {
    const { Ride } = await import('./src/simulation/ride.js')
    const advance = Ride.prototype.advance
    Ride.prototype.advance = function(dt) {
      window.ride = this
      advance.call(this,this.rider.distance > 21280 ? Math.min(dt,.04) : dt)
    }
    window.started = performance.now()
  })
  await page.locator('[data-action="start"]').click()
  await page.waitForFunction(()=>window.ride?.route, null, {timeout:30000})
  console.log("Chargement initial ms",await page.evaluate(()=>performance.now()-window.started))
  await page.locator('[data-action="pause"]').click()
  await page.getByText("Reprendre",{exact:true}).click()
  for (const s of [0,2400,5609,15020,20548,21210,21287]) {
    const fps = await page.evaluate(async s=>{
      const {rider,route} = window.ride
      rider.speed=0
      rider.distance=s
      route.at(s,rider.lane,rider.road)
      const frame = ()=>new Promise(requestAnimationFrame)
      await frame()
      const start = await frame()
      for(let i=0;i<5;i++) await frame()
      return 6000/((await frame())-start)
    },s)
    console.log(s, fps)
    if ([0,2400,5609,15020].includes(s)) await page.keyboard.press('c')
    if (process.env.VENTOUX_SHOTS) await page.screenshot({path:'/tmp/m'+s+'.jpg'})
  }
  await page.evaluate(()=>{window.ride.rider.distance=window.ride.route.length-.001;window.ride.rider.speed=4})
  await expect(page.locator('[data-journal="restart"]')).toBeVisible()
  await page.locator('[data-journal="routes"]').click()
  await expect(page.locator('[data-group="real"]')).toHaveAttribute('aria-pressed','true')
  expect(errors).toEqual([])
})
