import { createServer } from 'vite'
import { chromium } from 'playwright'
import { existsSync } from 'node:fs'

const packed = process.env.PACKED === '1'
const sync = process.env.SYNC === '1'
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
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  await page.goto(server.resolvedUrls.local[0], { waitUntil: 'networkidle' })
  const info = await page.evaluate(async () => {
    const { RideRenderer } = await import('/src/world/renderer.js')
    const { circuits, rivieraRoute } = await import('/src/simulation/circuits.js')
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
    window.benchmark = async ({ frames, index, quality, count, seconds, distance, packed, sync }) => {
      const t0 = performance.now()
      renderer.setQuality(quality)
      const route = index === 4 ? await (await import('/src/world/mountain.js')).loadMountain('/col-assets/ventoux/')
        : index === 3 ? rivieraRoute(15) : circuits[index]
      const ride = new Ride(route, { body: 75, bike: 9, populationSize: count }, new DemoSource(220))
      // Avancer l'horloge indépendamment du parcours pour comparer les rendus
      // au même emplacement, en file rapprochée ou en répartition normale.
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
      const times = [], cpu = [], gpu = [], pending = [], crossings = []
      let totalCalls = 0, totalTriangles = 0
      const world = renderer.landscape
      const pixel = new Uint8Array(4)
      // Lecture bloquante facultative pour estimer le coût hors synchronisation verticale.
      const drain = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
      const measure = dt => {
        ride.advance(dt)
        renderer.draw(dt)
      }
      function collect() {
        if (gl.getParameter(timer.GPU_DISJOINT_EXT)) {
          for (const q of pending) gl.deleteQuery(q)
          pending.length = 0
        }
        while (pending.length && gl.getQueryParameter(pending[0], gl.QUERY_RESULT_AVAILABLE)) {
          const query = pending.shift()
          gpu.push(gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6)
          gl.deleteQuery(query)
        }
      }
      const warmup = Math.min(28, Math.max(3, frames / 4))
      for (let n = 0; n < warmup; n++) { await next(); measure(1/60) }
      drain()
      const stalls = []
      let programs = renderer.gl.info.programs.length
      let prev = await next()
      for (let n = 0; n < frames; n++) {
        const begin = performance.now()
        let q
        if (timer && !sync) {
          q = gl.createQuery()
          gl.beginQuery(timer.TIME_ELAPSED_EXT, q)
        }
        const sector = world.lastIndex ?? world.last
        const prepared = world.prepared?.index
        measure(1/60)
        if (n % 6 === 0) hud.update()
        if (q) {
          gl.endQuery(timer.TIME_ELAPSED_EXT)
          pending.push(q)
          collect()
        }
        const submit = performance.now() - begin
        cpu.push(submit)
        totalCalls += renderer.gl.info.render.calls
        totalTriangles += renderer.gl.info.render.triangles
        if (sync) drain()
        const now = sync ? performance.now() : await next()
        const elapsed = sync ? now - begin : now - prev
        times.push(elapsed)
        if (sector !== (world.lastIndex ?? world.last)) crossings.push({
          index: world.lastIndex, meters: +ride.rider.distance.toFixed(2),
          prepared: world.sectors ? prepared === (world.lastIndex + world.front) % world.count : null,
          cpu: +submit.toFixed(2), frame: +elapsed.toFixed(2),
        })
        const active = renderer.gl.info.programs.length
        if ((submit > 16.7 || elapsed > 25) && stalls.length < 8) stalls.push({
          n, distance: +ride.rider.distance.toFixed(2), programs: active - programs,
          cpu: +submit.toFixed(2), frame: +elapsed.toFixed(2),
        })
        programs = active
        prev = now
      }
      // Les dernières requêtes asynchrones ne sont dépouillées qu'après
      // les mesures, sans inclure cette attente dans les temps par image.
      for (let i = 0; i < 8 && pending.length; i++) { await next(); collect() }
      for (const q of pending) gl.deleteQuery(q)
      if (gl.getError() !== gl.NO_ERROR) throw Error('Erreur WebGL sur ' + route.id)
      const { calls, triangles } = renderer.gl.info.render
      const { geometries, textures } = renderer.gl.info.memory
      const sectors = (world.sectors ?? world.chunks).size
      const mean = values => values.reduce((a,b) => a + b, 0) / values.length
      const slow = times.slice().sort((a,b) => b - a).slice(0, Math.ceil(frames * .01))
      const assets = renderer.landscape.assets?.cache.size ?? 0
      renderer.end()
      hud.dispose()
      return {
        circuit: route.id, quality, count, bots: ride.bots.length, packed, seconds, weather: ride.climate.description,
        hour: +ride.climate.hour.toFixed(2), distance, start, ready, calls, triangles, geometries, textures, sectors, assets,
        fps: +(1000 / mean(times)).toFixed(1), fpsMin: +(1000 / slow[0]).toFixed(1),
        low1: frames >= 100 ? +(1000 / mean(slow)).toFixed(1) : null,
        frameMean: +mean(times).toFixed(2), crossings, stalls, programs,
        meanCalls: +(totalCalls / frames).toFixed(1), meanTriangles: Math.round(totalTriangles / frames),
        buffer: [gl.drawingBufferWidth, gl.drawingBufferHeight],
        frame50: percentile(times, .5), frame95: percentile(times, .95), worst: percentile(times, 1),
        cpu50: percentile(cpu, .5), cpu95: percentile(cpu, .95), cpuMax: percentile(cpu, 1),
        gpuSamples: gpu.length, gpu50: percentile(gpu, .5), gpu95: percentile(gpu, .95),
      }
    }
    window.finishBenchmark = () => renderer.dispose()
    const debug = gl.getExtension('WEBGL_debug_renderer_info')
    return gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER)
  })
  console.log(JSON.stringify({ gpu: info, width, height, frames, sync }))
  const runs = process.argv.slice(2)
  if (!runs.length) runs.push('0','1','2','0,medium,10','1,medium,10','2,medium,10')
  for (const run of runs) {
    const [index, quality = 'high', count = '4', seconds = '0', distance = '42'] = run.split(',')
    const stats = await page.evaluate(opts => window.benchmark(opts), {
      frames, index: Number(index), quality, count: Number(count), seconds: Number(seconds), distance: Number(distance), packed, sync,
    })
    if (errors.length) throw Error(errors.join('\n'))
    console.log(JSON.stringify(stats))
  }
  await page.evaluate(() => window.finishBenchmark())
} finally {
  await browser.close()
  await server.close()
}
