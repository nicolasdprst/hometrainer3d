import { test, expect } from '@playwright/test'

test('vent, ombres et résolution restent cohérents pendant les changements de qualité', async ({ page }) => {
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  await page.setViewportSize({ width: 640, height: 360 })
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const { RideRenderer } = await import('./src/world/renderer.js')
    const { circuits } = await import('./src/simulation/circuits.js')
    const { DemoSource, Ride, updatePose } = await import('./src/simulation/ride.js')
    document.querySelector('#menu').hidden = true
    document.querySelector('#ride').hidden = false
    const engine = new RideRenderer(document.querySelector('#world'), 'high')
    const ride = new Ride(circuits[1], { body: 75, bike: 9, count: 0 }, new DemoSource(220))
    ride.time = 115
    ride.rider.distance = 2500
    updatePose(ride.route, ride.rider, 2500, 0)
    engine.start(ride)
    await engine.player.ready
    engine.draw(0)
    const gl = engine.gl.getContext()
    const { atmosphere, landscape, camera, scene } = engine
    // Seule l'horloge des feuilles varie. Les vélos et les nuages sont immobiles.
    atmosphere.sky.visible = atmosphere.sea.visible = false
    const render = clock => {
      atmosphere.uniforms.uClock.value = clock
      engine.gl.render(scene, camera)
      const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight
      const pixels = new Uint8Array(4*w*h)
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      if (gl.getError() !== gl.NO_ERROR) throw Error('Erreur de rendu')
      return pixels
    }
    const checks = []
    for (const profile of ['high', 'medium', 'high']) {
      engine.setQuality(profile)
      const trees = []
      scene.traverse(o => { if (o.name === 'nature') trees.push(o) })
      const a = render(115)
      const programs = engine.gl.info.programs.length
      const b = render(117)
      const c = render(115)
      checks.push({
        changed: a.some((v, i) => v !== b[i]),
        repeatable: a.every((v, i) => v === c[i]),
        batched: trees.length > 0 && trees.every(o =>
          o.geometry.attributes.surface && o.customDepthMaterial === landscape.windDepth),
        maps: scene.children.filter(o => o.isLight && o.castShadow).map(o => o.shadow.map.width),
        stable: programs === engine.gl.info.programs.length,
      })
    }
    const sizes = [gl.drawingBufferWidth]
    for (const [dt, count] of [[.04,120], [1/60,240]]) {
      for (let i = 0; i < count; i++) engine.adaptResolution(dt)
      render(115)
      sizes.push(gl.drawingBufferWidth)
    }
    engine.dispose()
    return { checks, sizes, memory: engine.gl.info.memory }
  })
  expect(errors).toEqual([])
  expect(result.sizes).toEqual([640, 576, 640])
  expect(result.memory).toEqual({ geometries: 0, textures: 0 })
  for (const [i, check] of result.checks.entries()) {
    expect(check).toEqual({
      changed: i !== 1, repeatable: true, batched: true, maps: [i === 1 ? 1024 : 1536], stable: true,
    })
  }
})

test('Corniche · le premier arbre visible en qualité moyenne utilise le programme du départ', async ({ page }) => {
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const { RideRenderer } = await import('./src/world/renderer.js')
    const { circuits } = await import('./src/simulation/circuits.js')
    const { DemoSource, Ride, updatePose } = await import('./src/simulation/ride.js')
    document.querySelector('#menu').hidden = true
    document.querySelector('#ride').hidden = false
    const engine = new RideRenderer(document.querySelector('#world'), 'medium')
    const ride = new Ride(circuits[0], { body: 75, bike: 9, count: 0 }, new DemoSource(220))
    engine.start(ride)
    await engine.landscape.assets.ready()
    const shaders = () => engine.gl.info.programs
      .filter(p => p.cacheKey.endsWith('velosim-foliage-range')).map(p => p.id)
    const start = shaders()
    ride.rider.distance = 16
    updatePose(ride.route, ride.rider, 0, 0)
    engine.draw(0)
    const after = shaders()
    engine.dispose()
    return { start, after }
  })
  expect(result.start.length).toBeGreaterThan(0)
  expect(result.after).toEqual(result.start)
})

test('la première ombre des arbres instanciés réutilise le programme préparé', async ({ page }) => {
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  await page.setViewportSize({ width: 640, height: 360 })
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const { RideRenderer } = await import('./src/world/renderer.js')
    const { circuits } = await import('./src/simulation/circuits.js')
    const { DemoSource, Ride, updatePose } = await import('./src/simulation/ride.js')
    document.querySelector('#menu').hidden = true
    document.querySelector('#ride').hidden = false
    const engine = new RideRenderer(document.querySelector('#world'), 'high')
    const ride = new Ride(circuits[0], { body: 75, bike: 9, count: 0 }, new DemoSource(220))
    const at = distance => {
      ride.rider.distance = distance
      updatePose(ride.route, ride.rider, distance, 0)
    }
    at(561)
    engine.start(ride)
    const world = engine.landscape
    const fog = engine.scene.fog
    await engine.player.ready
    await world.assets.ready()
    engine.draw(0)
    const shaders = () => engine.gl.info.programs
      .filter(p => p.cacheKey.endsWith(world.windDepth.customProgramCacheKey())).map(p => p.id)
    const prepared = shaders()
    const trees = []
    engine.scene.traverse(o => {
      if (o.isInstancedMesh && o.geometry.attributes.surface) trees.push(o)
    })
    let shadows = 0
    for (const o of trees) {
      if (o.customDepthMaterial !== world.windDepth) throw Error('Ombre de végétation désynchronisée')
      o.onBeforeShadow = () => shadows++
    }
    for (const d of [569.3, 571, 578]) {
      at(d)
      engine.draw(0)
      await world.assets.ready()
    }
    engine.draw(0)
    const end = shaders()
    const restored = engine.scene.fog === fog && engine.gl.getRenderTarget() === null
    engine.dispose()
    return { prepared, end, shadows, restored, memory: engine.gl.info.memory }
  })
  expect(errors).toEqual([])
  expect(result.shadows).toBeGreaterThan(0)
  expect(result.prepared).toEqual(result.end)
  expect(result.restored).toBe(true)
  expect(result.memory).toEqual({ geometries: 0, textures: 0 })
})
