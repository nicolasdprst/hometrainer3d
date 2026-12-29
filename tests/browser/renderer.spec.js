import { test, expect } from '@playwright/test'

test('les trois circuits pendant une journée · surfaces, préchargement et libération WebGL', async ({ page }) => {
  test.setTimeout(150000)
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  await page.setViewportSize({ width: 640, height: 384 })
  await page.goto('/')
  const { reports, final } = await page.evaluate(async () => {
    const { RideRenderer } = await import('/src/world/renderer.js')
    const { circuits } = await import('/src/simulation/circuits.js')
    const { DemoSource, Ride, updatePose } = await import('/src/simulation/ride.js')
    const reports = []
    document.querySelector('#menu').hidden = true
    document.querySelector('#ride').hidden = false
    const engine = new RideRenderer(document.querySelector('#world'), 'medium')
    const gl = engine.gl.getContext()
    const sample = new Uint8Array(4)
    for (const circuit of circuits) {
      const ride = new Ride(circuit, { body: 70, bike: 9, count: 2 }, new DemoSource())
      engine.start(ride)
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
