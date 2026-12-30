import { createServer } from 'vite'
import { chromium } from 'playwright'
import { existsSync } from 'node:fs'

const packed = process.env.PACKED === '1'
const swift = Boolean(process.env.SOFTWARE)
const frames = Number(process.env.FRAMES || (swift ? 12 : 180))
const width = Number(process.env.WIDTH || 1280), height = Number(process.env.HEIGHT || 800)
const server = await createServer({ base: '/', server: { host: '127.0.0.1', port: 5195, hmr: false } })
await server.listen()
const browser = await chromium.launch({
  channel: existsSync('/usr/bin/google-chrome') ? 'chrome' : undefined,
  args: swift ? ['--enable-unsafe-swiftshader'] : ['--enable-gpu', '--use-angle=vulkan', '--ignore-gpu-blocklist'],
})
try {
  const page = await browser.newPage({ viewport: { width, height } })
  page.on('pageerror', console.error)
  page.on('console', m => { if (m.type() === 'error') console.error(m.text()) })
  await page.goto(server.resolvedUrls.local[0], { waitUntil: 'networkidle' })
  const info = await page.evaluate(async () => {
    const { RideRenderer } = await import('/src/world/renderer.js')
    const { circuits } = await import('/src/simulation/circuits.js')
    const { Ride, DemoSource, updatePose } = await import('/src/simulation/ride.js')
    const { Hud } = await import('/src/ui/hud.js')
    document.querySelector('#menu').hidden = true
    document.querySelector('#ride').hidden = false
    const canvas = document.querySelector('#world')
    const renderer = new RideRenderer(canvas, 'high')
    const gl = renderer.gl.getContext()
    const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2')
    const percentile = (a, p) => {
      if (!a.length) return null
      a.sort((a,b) => a - b)
      return +a[Math.floor((a.length - 1) * p)].toFixed(2)
    }
    const next = () => new Promise(requestAnimationFrame)
    window.benchmark = async ({ frames, index, quality, count, seconds, distance, packed }) => {
      const t0 = performance.now()
      renderer.setQuality(quality)
      const route = circuits[index]
      const ride = new Ride(route, { body: 75, bike: 9, populationSize: count }, new DemoSource(220))
      // Avancer l'horloge indépendamment du parcours pour comparer les rendus
      // au même emplacement, avec ou sans dix vélos visibles.
      ride.time = seconds
      for (const rider of ride.pack) {
        rider.distance = (packed ? (rider.index == null ? 0 : (rider.index + 1) * 3) : rider.distance) + distance
        rider.speed = 9.5
        updatePose(route, rider, rider.distance, 0)
      }
      renderer.start(ride)
      const hud = new Hud(document.querySelector('#hud'), ride, true, () => {})
      const start = Math.round(performance.now() - t0)
      await renderer.player.ready
      await renderer.landscape.assets?.ready()
      const ready = Math.round(performance.now() - t0)
      const times = [], cpu = [], gpu = [], pending = []
      const measure = dt => {
        ride.advance(dt)
        renderer.draw(dt)
      }
      const warmup = Math.min(28, Math.max(3, frames / 4))
      for (let n = 0; n < warmup; n++) { await next(); measure(1/60) }
      let prev = await next()
      for (let n = 0; n < frames; n++) {
        const begin = performance.now()
        let q
        if (timer) {
          q = gl.createQuery()
          gl.beginQuery(timer.TIME_ELAPSED_EXT, q)
        }
        measure(1/60)
        if (n % 6 === 0) hud.update()
        if (timer) {
          gl.endQuery(timer.TIME_ELAPSED_EXT)
          pending.push(q)
          const disjoint = gl.getParameter(timer.GPU_DISJOINT_EXT)
          while (pending.length && gl.getQueryParameter(pending[0], gl.QUERY_RESULT_AVAILABLE)) {
            const query = pending.shift()
            if (!disjoint) gpu.push(gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6)
            gl.deleteQuery(query)
          }
        }
        cpu.push(performance.now() - begin)
        const now = await next()
        times.push(now - prev)
        prev = now
      }
      for (const q of pending) gl.deleteQuery(q)
      const { calls, triangles } = renderer.gl.info.render
      const { geometries, textures } = renderer.gl.info.memory
      const sectors = renderer.landscape.sectors.size
      const assets = renderer.landscape.assets?.cache.size ?? 0
      renderer.end()
      hud.dispose()
      return {
        circuit: route.id, quality, count, bots: ride.bots.length, packed, seconds, weather: ride.climate.description,
        hour: +ride.climate.hour.toFixed(2), distance, start, ready, calls, triangles, geometries, textures, sectors, assets,
        fps: +(1000 * frames / times.reduce((a,b) => a + b)).toFixed(1),
        frame50: percentile(times, .5), frame95: percentile(times, .95), worst: percentile(times, 1),
        cpu50: percentile(cpu, .5), cpu95: percentile(cpu, .95), cpuMax: percentile(cpu, 1),
        gpu50: percentile(gpu, .5), gpu95: percentile(gpu, .95),
      }
    }
    return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
  })
  console.log(JSON.stringify({ gpu: info, width, height, frames }))
  const runs = process.argv.slice(2)
  if (!runs.length) runs.push('0','1','2','0,medium,10','1,medium,10','2,medium,10')
  for (const run of runs) {
    const [index, quality = 'high', count = '4', seconds = '0', distance = '42'] = run.split(',')
    const stats = await page.evaluate(opts => window.benchmark(opts), {
      frames, index: Number(index), quality, count: Number(count), seconds: Number(seconds), distance: Number(distance), packed,
    })
    console.log(JSON.stringify(stats))
  }
} finally {
  await browser.close()
  await server.close()
}
