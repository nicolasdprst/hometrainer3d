import { test, expect } from '@playwright/test'

test('Corniche · modèles proches, LOD, budgets, tour suivant et libération', async ({ page }) => {
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  await page.setViewportSize({ width: 640, height: 400 })
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const { RideRenderer } = await import('./src/world/renderer.js')
    const { circuits } = await import('./src/simulation/circuits.js')
    const { Ride, DemoSource, updatePose } = await import('./src/simulation/ride.js')
    document.querySelector('#menu').hidden = true
    document.querySelector('#ride').hidden = false
    const engine = new RideRenderer(document.querySelector('#world'), 'high')
    const ride = new Ride(circuits[0], { body: 75, bike: 9, populationSize: 4 }, new DemoSource())
    engine.start(ride)
    await engine.player.ready
    const world = engine.landscape
    const assets = world.assets
    const at = async distance => {
      ride.rider.distance = distance
      updatePose(ride.route, ride.rider, distance, 0)
      world.update(distance, 0)
      await assets.ready()
    }
    await at(0)
    const start = assets.cache.size
    const fan = [...assets.actors.active].find(a => a.root.name.startsWith('modular_'))
    const arm = fan.root.getObjectByName('LowerArmL')
    const first = arm.quaternion.clone()
    engine.draw(.2)
    const wave = first.angleTo(arm.quaternion)
    await at(356)
    engine.draw(0)
    const { calls, triangles } = engine.gl.info.render
    const farm = world.sectors.get(7)
    const stable = farm.getObjectByName('medieval_village_pack/Stable')
    const far = stable.geometry
    if (!far.attributes.uv || !stable.material.isMeshStandardMaterial) throw Error('UV ou matériau PBR perdu')
    const cows = [...assets.actors.active].filter(a => a.root.name === 'animals_pack/Cow')
    const head = cows[0].root.getObjectByName('Head')
    const pose = head.quaternion.clone()
    engine.draw(.3)
    const movement = pose.angleTo(head.quaternion)
    // Franchir une frontière de secteur sans bouger la caméra ni le soleil.
    // Une bande sombre apparaissait sur la chaussée à cet endroit.
    const snapshot = () => {
      engine.gl.render(engine.scene, engine.camera)
      const gl = engine.gl.getContext()
      const { drawingBufferWidth: w, drawingBufferHeight: h } = gl
      const pixels = new Uint8Array(w * h * 4)
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      return pixels
    }
    await at(362)
    engine.draw(0)
    const a = snapshot()
    world.update(364.1, 0)
    await assets.ready()
    const b = snapshot()
    let changed = 0
    for (let i = 1; i < a.length; i += 4) {
      if (Math.abs(a[i] - b[i]) > 12) changed++
    }
    if (changed > a.length / 4 * .0008) throw Error('Transition de secteur visible (' + changed + ' pixels)')
    await at(366)
    const close = stable.geometry
    await at(353)
    const hysteresis = stable.geometry === close
    await at(340)
    const restored = stable.geometry === far
    await at(406)
    engine.draw(0)
    const wheat = world.sectors.get(8).getObjectByName('crops_pack/Wheat_4')
    const rows = wheat.isInstancedMesh && wheat.count
    const before = assets.cache.size
    await at(ride.route.length + 356)
    const after = assets.cache.size
    engine.setQuality('medium')
    await assets.ready()
    engine.draw(.1)
    const light = { ...engine.gl.info.render }
    const actors = assets.actors.active.size
    for (let n = 0; n < 120; n++) engine.adaptResolution(.04)
    const reduced = engine.resolution
    for (let n = 0; n < 240; n++) engine.adaptResolution(.016)
    if (reduced >= 1 || engine.resolution !== 1) throw Error('Résolution adaptative bloquée')
    engine.end()
    const released = { ...engine.gl.info.memory }
    engine.dispose()
    return { start, calls, triangles, wave, cows: cows.length, movement, rows,
      lod: close.index.count > far.index.count, hysteresis, restored, before, after, light, actors, released }
  })
  expect(errors).toEqual([])
  expect(result.start).toBeLessThan(8)
  expect(result.wave).toBeGreaterThan(.001)
  expect(result.cows).toBe(2)
  expect(result.movement).toBeGreaterThan(.0001)
  expect(result.rows).toBeGreaterThan(100)
  expect(result.lod && result.hysteresis && result.restored).toBe(true)
  expect(result.after).toBe(result.before)
  expect(result.calls).toBeLessThan(90)
  expect(result.triangles).toBeLessThan(375000)
  expect(result.light.triangles).toBeLessThan(266000)
  expect(result.actors).toBeLessThanOrEqual(5)
  expect(result.released.geometries).toBe(0)
  expect(result.released.textures).toBeLessThanOrEqual(2)
})

test('sans manifeste, la Corniche conserve son décor procédural', async ({ page }) => {
  await page.route('**/col-assets/manifest.json', route => route.abort())
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const { Landscape } = await import('./src/world/landscape.js')
    const { circuits } = await import('./src/simulation/circuits.js')
    const { Scene, FogExp2 } = await import('./node_modules/three/build/three.module.js')
    const scene = new Scene()
    scene.fog = new FogExp2()
    scene.fog.density = .005
    const world = new Landscape(scene, circuits[0], 'medium', 1)
    world.update(356, 0)
    await world.assets.ready()
    const farm = world.sectors.get(7)
    const result = [farm.getObjectByName('farmhouse').visible, farm.getObjectByName('asphalt').visible, world.assets.cache.size]
    world.dispose()
    return result
  })
  expect(result).toEqual([true, true, 0])
})

test('PWA · les GLB du décor entrent dans le cache à la demande', async ({ page, context }) => {
  await page.goto(`http://127.0.0.1:${process.env.VELOSIM_PREVIEW_PORT || 5188}/`)
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  const path = await page.evaluate(async () => {
    const names = await caches.keys()
    const cache = await caches.open(names.find(name => name.startsWith('velosim/')))
    if ((await cache.keys()).some(r => r.url.includes('/col-assets/'))) throw Error('Préchargement complet du décor')
    const { assets } = await (await fetch('./col-assets/manifest.json')).json()
    const path = './col-assets/' + assets[0].path
    const response = await fetch(path)
    if ((await response.arrayBuffer()).byteLength !== assets[0].bytes) throw Error('GLB incomplet')
    return path
  })
  await context.setOffline(true)
  expect(await page.evaluate(async path => (await fetch(path)).ok, path)).toBe(true)
})
