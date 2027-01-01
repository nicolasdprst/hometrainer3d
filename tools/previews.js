// Captures du vrai moteur sans interface pour les cartes de sélection.
import { createServer } from 'vite'
import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import sharp from 'sharp'

const server = await createServer({ base: '/', server: { host: '127.0.0.1', port: 5193, hmr: false } })
await server.listen()
const browser = await chromium.launch({
  channel: existsSync('/usr/bin/google-chrome') ? 'chrome' : undefined,
  args: process.env.SOFTWARE ? ['--enable-unsafe-swiftshader'] : ['--enable-gpu', '--use-angle=vulkan', '--ignore-gpu-blocklist'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1080, height: 696 } })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  await page.goto(server.resolvedUrls.local[0], { waitUntil: 'networkidle' })
  const ids = await page.evaluate(async () => {
    const { RideRenderer } = await import('/src/world/renderer.js')
    const { circuits } = await import('/src/simulation/circuits.js')
    const { Ride, DemoSource, updatePose } = await import('/src/simulation/ride.js')
    document.querySelector('#menu').hidden = true
    document.querySelector('#ride').hidden = false
    const canvas = document.querySelector('#world')
    const renderer = new RideRenderer(canvas, 'high')
    window.capture = async (index, distance, seconds) => {
      const route = circuits[index] ?? await (await import('/src/world/mountain.js')).loadMountain('/col-assets/ventoux/')
      const ride = new Ride(route, { body: 75, bike: 9, count: 0 }, new DemoSource())
      ride.rider.distance = distance
      ride.time = seconds
      updatePose(route, ride.rider, distance, 0)
      renderer.start(ride)
      await renderer.landscape.assets?.ready()
      renderer.player.root.visible = false
      renderer.viewIndex = 1
      renderer.draw(0)
      const png = canvas.toDataURL()
      renderer.end()
      return png
    }
    window.closePreview = () => renderer.dispose()
    return [...circuits.map(c => c.id), 'mont-ventoux-bedoin']
  })
  for (const [i, id] of ids.entries()) {
    if (process.argv[2] && process.argv[2] !== id) continue
    const [distance, seconds] = [[698,0],[1150,110],[1345,0],[21180,0]][i]
    const png = await page.evaluate(args => window.capture(...args), [i, distance, seconds])
    if (errors.length) throw Error(errors.join('\n'))
    const buffer = Buffer.from(png.split(',')[1], 'base64')
    await sharp(buffer).webp({ quality: 90 }).toFile('public/art/' + id + '-preview.webp')
    console.log(id)
  }
  await page.evaluate(() => window.closePreview())
} finally {
  await browser.close()
  await server.close()
}
