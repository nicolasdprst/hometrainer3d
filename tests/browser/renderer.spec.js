import { test, expect } from '@playwright/test'

test('les trois circuits et les vingt ambiances · surfaces, préchargement et libération WebGL', async ({ page }) => {
  test.setTimeout(150000)
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  await page.setViewportSize({ width: 640, height: 384 })
  await page.goto('/')
  const reports = await page.evaluate(async () => {
    const { RideRenderer } = await import('/src/world/renderer.js')
    const { circuits } = await import('/src/simulation/circuits.js')
    const { DemoSource, Ride, updatePose } = await import('/src/simulation/ride.js')
    const { weatherChoices, lightChoices } = await import('/src/conditions.js')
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
      for (const weather of weatherChoices) {
        for (const light of lightChoices) {
          engine.setConditions({ weather: weather.id, light: light.id })
          if (engine.atmosphere.fall.visible !== ['rain', 'snow'].includes(weather.id)) {
            throw Error('Précipitations incohérentes')
          }
          gl.readPixels(296, 68, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, sample)
          pixels.add(sample.join(','))
          if (gl.getError() !== gl.NO_ERROR) throw Error('Erreur de rendu ' + circuit.id)
        }
      }
      engine.end()
      reports.push({ distinct: pixels.size, ...engine.gl.info.memory })
    }
    engine.dispose()
    return reports
  })
  expect(errors).toEqual([])
  expect(reports).toHaveLength(3)
  for (const report of reports) {
    expect(report.distinct).toBeGreaterThan(10)
    expect(report.geometries).toBe(0)
    // La carte d'ombre de contact est partagée entre les sorties.
    expect(report.textures).toBeLessThanOrEqual(1)
  }
})
