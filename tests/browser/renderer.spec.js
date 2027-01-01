import { test, expect } from '@playwright/test'

test('les trois circuits pendant une journée · surfaces, préchargement et libération WebGL', async ({ page }) => {
  test.setTimeout(150000)
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  await page.setViewportSize({ width: 640, height: 384 })
  await page.goto('/')
  const { reports, final } = await page.evaluate(async () => {
    const { RideRenderer } = await import('./src/world/renderer.js')
    const { circuits } = await import('./src/simulation/circuits.js')
    const { DemoSource, Ride, updatePose } = await import('./src/simulation/ride.js')
    const reports = []
    document.querySelector('#menu').hidden = true
    document.querySelector('#ride').hidden = false
    const engine = new RideRenderer(document.querySelector('#world'), 'medium')
    const gl = engine.gl.getContext()
    const sample = new Uint8Array(4)
    for (const circuit of circuits) {
      const ride = new Ride(circuit, { body: 70, bike: 9, count: 2 }, new DemoSource())
      engine.start(ride)
      await engine.player.ready
      if (!engine.player.models) throw Error('Modèles GLB manquants')
      const athlete = engine.player.mesh.children.find(child => child.isSkinnedMesh)
      if (!athlete?.material.map || !athlete.geometry.attributes.skinWeight) throw Error('Cycliste incomplet')
      const world = engine.landscape
      const start = performance.now()
      while (!world.prepared && performance.now() - start < 8000) {
        await new Promise(resolve => setTimeout(resolve, 40))
      }
      if (!world.prepared) throw Error('Aucun tronçon préparé sur ' + circuit.id)
      const { index, parts } = world.prepared
      for (const rider of ride.pack) {
        rider.distance += world.span + 1
        updatePose(circuit, rider, rider.distance, 0)
      }
      engine.draw(0)
      const actual = world.sectors.get(index).children[0].geometry
      if (actual.index.array !== parts.asphalt.indices) throw Error('Le maillage transféré a été ignoré')
      const pixels = new Set()
      for (const seconds of [0, 40, 87, 135, 180, 254, 331, 459, 580, 740, 875, 980, 1100, 1290, 1500, 1700, 1799]) {
        ride.time = seconds
        engine.draw(0)
        if (engine.atmosphere.fall.visible !== (ride.climate.snow + ride.climate.rain > .005)) {
          throw Error('Précipitations incohérentes')
        }
        gl.readPixels(296, 68, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, sample)
        pixels.add(sample.join(','))
        if (gl.getError() !== gl.NO_ERROR) throw Error('Erreur de rendu ' + circuit.id)
      }
      engine.end()
      reports.push({ distinct: pixels.size, ...engine.gl.info.memory })
    }
    engine.dispose()
    return { reports, final: { ...engine.gl.info.memory } }
  })
  expect(errors).toEqual([])
  expect(final).toEqual({ geometries: 0, textures: 0 })
  expect(new Set(reports.map(r => r.textures)).size).toBe(1)
  expect(reports).toHaveLength(3)
  for (const report of reports) {
    expect(report.distinct).toBeGreaterThan(10)
    expect(report.geometries).toBe(0)
    // Une texture interne Three.js et l'ombre de contact restent partagées
    // entre les sorties. La destruction du moteur doit libérer les deux.
    expect(report.textures).toBeLessThanOrEqual(2)
  }
})

test('la vitrine conserve le modèle chargé pendant les changements de tenue', async ({ page }) => {
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const { Showroom } = await import('./src/world/showroom.js')
    const { resolveKit } = await import('./src/customization/catalog.js')
    const canvas = document.createElement('canvas')
    document.body.append(canvas)
    const room = new Showroom(canvas)
    try {
      room.setKit(resolveKit({}))
      const rider = room.rider
      await rider.ready
      const model = rider.mesh.children.find(o => o.isSkinnedMesh)
      if (!model) throw Error('Aucun GLB dans la vitrine')
      const frames = []
      const render = room.gl.render.bind(room.gl)
      room.gl.render = (scene, camera) => {
        frames.push(!!scene.getObjectById(model.id))
        render(scene, camera)
      }
      room.setKit(resolveKit({ jersey: 'jersey-brick' }))
      const print = rider.mesh.material.map.image.data.slice()
      room.setKit(resolveKit({ jersey: 'jersey-lagoon', bike: 'bike-ivory' }))
      await new Promise(resolve => requestAnimationFrame(resolve))
      return { frames, changed: print.some((v, i) => v !== rider.mesh.material.map.image.data[i]) }
    } finally {
      room.dispose()
      canvas.remove()
    }
  })
  expect(result.frames.length).toBeGreaterThanOrEqual(2)
  expect(result.frames.every(Boolean)).toBe(true)
  expect(result.changed).toBe(true)
})

test('la vitrine pédale sans perdre son angle et respecte la réduction des animations', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  const start = await page.evaluate(async () => {
    const { Showroom } = await import('./src/world/showroom.js')
    const { resolveKit } = await import('./src/customization/catalog.js')
    const canvas = document.createElement('canvas')
    canvas.style.cssText = 'position:fixed;top:0;left:0;width:300px;height:300px'
    document.body.append(canvas)
    const room = window.previewRoom = new Showroom(canvas)
    room.setKit(resolveKit({}))
    await room.rider.ready
    room.turn(.4)
    return room.rider.crank.rotation.x
  })
  await page.waitForFunction(x => Math.abs(window.previewRoom.rider.crank.rotation.x - x) > .3, start)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const paused = await page.evaluate(async () => {
    const room = window.previewRoom
    const frames = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    await frames()
    const before = room.rider.crank.rotation.x
    await frames()
    await frames()
    return room.rider.crank.rotation.x === before && room.rider.root.rotation.y === room.angle
  })
  expect(paused).toBe(true)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.waitForFunction(() => window.previewRoom.last != null)
  await page.evaluate(() => { window.previewRoom.canvas.hidden = true })
  await page.waitForFunction(() => !window.previewRoom.visible)
  await page.evaluate(() => window.previewRoom.dispose())
})

test('le modèle de vélo et sa peinture sont mémorisés séparément sur mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await page.goto('/')
  const bike = page.locator('[data-slot="bike"]')
  await bike.click()
  for (const model of ['climb', 'road', 'aero', 'chrono']) {
    const choice = page.locator(`[data-model="${model}"]`)
    await choice.click()
    await expect(choice).toHaveAttribute('aria-pressed', 'true')
  }
  const paint = page.locator('[data-item="bike-ivory"]')
  await paint.click()
  await page.reload()
  await bike.click()
  await expect(page.locator('[data-model="chrono"]')).toHaveAttribute('aria-pressed', 'true')
  await expect(paint).toHaveAttribute('aria-pressed', 'true')
})

test('le portrait choisi sur mobile est mémorisé et porté en course', async ({ page }) => {
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  await page.setViewportSize({ width: 390, height: 800 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const portrait = page.locator('[data-slot="portrait"]')
  const choices = { face: 'square', skin: 'ebony', cut: 'medium', hair: 'grey', beard: 'short' }
  await portrait.tap()
  for (const [part, value] of Object.entries(choices)) {
    await page.locator(`[data-part="${part}"]`).tap()
    await page.locator(`[data-item="${part}-${value}"]`).tap()
  }
  for (const view of ['front', 'side', 'rear', 'full']) await page.locator(`[data-view="${view}"]`).tap()
  await page.reload()
  await portrait.tap()
  for (const [part, value] of Object.entries(choices)) {
    await page.locator(`[data-part="${part}"]`).tap()
    await expect(page.locator(`[data-item="${part}-${value}"]`)).toHaveAttribute('aria-pressed', 'true')
  }
  const kit = await page.evaluate(async () => {
    const { RideRenderer } = await import('./src/world/renderer.js')
    const { circuits } = await import('./src/simulation/circuits.js')
    const { DemoSource, Ride } = await import('./src/simulation/ride.js')
    document.querySelector('#menu').hidden = true
    document.querySelector('#ride').hidden = false
    const engine = new RideRenderer(document.querySelector('#world'), 'medium')
    engine.start(new Ride(circuits[0], { body: 75, bike: 9, count: 0 }, new DemoSource()))
    await engine.player.ready
    engine.draw(0)
    const result = engine.player.kit
    engine.end()
    engine.dispose()
    return result
  })
  expect(kit).toMatchObject({ face: 'square', skin: 0x573427, cut: 'medium', hair: 0xaba9a4, beard: 'short' })
  expect(errors).toEqual([])
})
