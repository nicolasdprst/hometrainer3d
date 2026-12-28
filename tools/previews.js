// Captures du vrai moteur sans interface pour les cartes de sélection.
import { createServer } from 'vite'
import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import sharp from 'sharp'

const server = await createServer({ server: { host: '127.0.0.1', port: 5193, hmr: false } })
await server.listen()
const browser = await chromium.launch({
  channel: existsSync('/usr/bin/google-chrome') ? 'chrome' : undefined,
  args: ['--enable-gpu', '--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1080, height: 696 } })
  page.on('pageerror', console.error)
  await page.goto(server.resolvedUrls.local[0], { waitUntil: 'networkidle' })
  const ids = await page.evaluate(async () => {
    const { RideRenderer } = await import('/src/world/renderer.js')
    const { circuits } = await import('/src/simulation/circuits.js')
    const { Ride, DemoSource, updatePose } = await import('/src/simulation/ride.js')
    document.querySelector('#menu').hidden = true
    document.querySelector('#ride').hidden = false
    const canvas = document.querySelector('#world')
    const renderer = new RideRenderer(canvas, 'high')
    window.capture = (index, distance, view) => {
      const ride = new Ride(circuits[index], { body: 75, bike: 9 }, new DemoSource())
      ride.rider.distance = distance
      updatePose(ride.route, ride.rider, distance, 0)
      renderer.start(ride)
      renderer.player.root.visible = false
      renderer.viewIndex = view
      renderer.draw(0)
      const png = canvas.toDataURL()
      renderer.end()
      return png
    }
    return circuits.map(c => c.id)
  })
  for (const [i, id] of ids.entries()) {
    if (process.argv[2] && process.argv[2] !== id) continue
    const distance = [44, 2274, 5780][i]
    const png = await page.evaluate(([i, distance]) => window.capture(i, distance, 1), [i, distance])
    const buffer = Buffer.from(png.split(',')[1], 'base64')
    await sharp(buffer).webp({ quality: 90 }).toFile('public/art/' + id + '-preview.webp')
    console.log(id)
  }
} finally {
  await browser.close()
  await server.close()
}
