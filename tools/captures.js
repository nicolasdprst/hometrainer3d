import { createServer } from 'vite'
import { chromium } from 'playwright'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'

// Identifiant, parcours, abscisse en mètres, secondes actives, caméra, bots.
const shots = [
  ['corniche', 0, 42, 0, 0],
  ['phare', 0, 115, 0, 2],
  ['village', 0, 270, 12, 1],
  ['ferme', 0, 356, 0, 0],
  ['peloton', 0, 561, 0, 0, 12],
  ['soleil', 0, 3350, 56, 1],
  ['pluie', 0, 410, 240, 0],
  ['nuit', 0, 270, 470, 0],
  ['lac', 1, 25, 0, 1],
  ['foret', 1, 1150, 110, 0],
  ['sous-bois', 1, 2500, 115, 0],
  ['erables', 1, 4371, 117, 3],
  ['bois', 1, 5125, 125, 0],
  ['alpages', 2, 1345, 0, 1],
  ['aiguilles', 2, 7550, 0, 0],
  ['neige', 2, 7300, 173, 0],
  ['pinede', 3, 1040, 0, 0],
  ['lavandes', 3, 3420, 0, 1],
  ['bles', 3, 6110, 0, 0],
  ['gorges', 3, 9410, 0, 0],
  ['bedoin', 4, 90, 0, 0],
  ['ventoux', 4, 19000, 0, 1],
  ['vignes', 4, 2790, 0, 0],
  ['saint-esteve', 4, 8830, 0, 0],
  ['reynard', 4, 15152, 0, 0],
  ['tempetes', 4, 20415, 0, 0],
  ['observatoire', 4, 21180, 0, 1],
  ['pont', 0, 709, 0, 1],
  ['suspendu', 0, 754, 0, 0],
  ['tunnel', 0, 2630, 0, 0],
  ['voute', 0, 2676, 0, 0],
  ['lampes', 0, 230, 465, 0],
  ['lignes', 0, 461, 0, 1],
  ['treillis', 1, 978, 111, 1],
  ['viaduc', 1, 3271, 111, 0],
  ['arc', 2, 3206, 0, 1],
  ['galerie', 2, 5744, 0, 0],
  ['defile', 3, 9011, 0, 0],
]
const [out = '.local/captures', quality = 'high', ...names] = process.argv.slice(2)
if (!['medium', 'high'].includes(quality) || names.some(name => !shots.some(s => s[0] === name))) {
  throw Error('Profil ou scène de capture inconnu')
}
mkdirSync(out, { recursive: true })
const server = await createServer({ base: '/', server: { host: '127.0.0.1', port: 5194, hmr: false } })
await server.listen()
const browser = await chromium.launch({
  channel: existsSync('/usr/bin/google-chrome') ? 'chrome' : undefined,
  args: process.env.SOFTWARE ? ['--enable-unsafe-swiftshader'] : ['--enable-gpu', '--use-angle=vulkan', '--ignore-gpu-blocklist'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  await page.goto(server.resolvedUrls.local[0], { waitUntil: 'networkidle' })
  await page.evaluate(async quality => {
    const { RideRenderer } = await import('/src/world/renderer.js')
    const { circuits, rivieraRoute } = await import('/src/simulation/circuits.js')
    const { Ride, DemoSource, updatePose } = await import('/src/simulation/ride.js')
    document.querySelector('#menu').hidden = true
    document.querySelector('#ride').hidden = false
    const engine = new RideRenderer(document.querySelector('#world'), quality)
    window.finishCapture = () => engine.dispose()
    const routes = [...circuits, rivieraRoute(15)]
    window.capture = async ([name, index, distance, seconds, view, count = 0]) => {
      if (!routes[index]) {
        const { loadMountain } = await import('/src/world/mountain.js')
        routes[index] = await loadMountain('/col-assets/ventoux/')
      }
      const route = routes[index]
      if (engine.ride?.route !== route || engine.ride.bots.length !== count) {
        engine.end()
        const ride = new Ride(route, { body: 75, bike: 9, count }, new DemoSource(220))
        ride.rider.distance = distance
        updatePose(route, ride.rider, distance, 0)
        engine.start(ride)
        await engine.player.ready
        if (!engine.player.models) throw Error('GLB manquant')
      }
      const ride = engine.ride
      ride.time = seconds
      ride.pack.forEach((r, i) => {
        r.distance = distance + (i ? 3 + Math.floor((i - 1) / 3) * 3.4 + (i % 3) * .78 : 0)
        if (i) r.lane = (i % 3 - 1) * 1.48 + .2 * Math.sin(i)
        r.speed = 9.5
        r.cadence = 83
        r.crank = .7 + i
        updatePose(route, r, r.distance, 0)
      })
      engine.viewIndex = view
      engine.side = -1
      engine.draw(0)
      await engine.landscape.assets?.ready()
      engine.draw(0)
      const gl = engine.gl.getContext()
      if (gl.getError() !== gl.NO_ERROR) throw Error('Erreur WebGL sur ' + name)
      const png = engine.canvas.toDataURL()
      const { calls, triangles } = engine.gl.info.render
      const { position, quaternion, fov } = engine.camera
      return { png, name, quality, distance, seconds, view, count, weather: ride.climate.description,
        pose: [...position.toArray(), ...quaternion.toArray(), fov], circuit: route.id, mask: route.mask,
        calls, triangles, ...engine.gl.info.memory, size: [engine.canvas.width, engine.canvas.height] }
    }
  }, quality)
  for (const shot of shots) {
    if (names.length && !names.includes(shot[0])) continue
    const { png, ...info } = await page.evaluate(shot => window.capture(shot), shot)
    if (errors.length) throw Error(errors.join('\n'))
    writeFileSync(out + '/' + info.name + '.png', Buffer.from(png.split(',')[1], 'base64'))
    console.log(JSON.stringify(info))
  }
  await page.evaluate(() => window.finishCapture())
} finally {
  await browser.close()
  await server.close()
}
