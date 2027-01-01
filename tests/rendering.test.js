import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Color, DirectionalLight, FogExp2, HemisphereLight } from 'three'
import { climateAt } from '../src/simulation/climate.js'
import { circuits, rivieraRoute } from '../src/simulation/circuits.js'
import { RideRenderer } from '../src/world/renderer.js'
import { buildSector } from '../src/world/sector.js'
import { landmarks, shelterAt } from '../src/world/landmarks.js'
import { keepClear } from '../src/world/crowd.js'
import { windMargin } from '../src/world/nature.js'
import { applyWeather, atmosphereUniforms } from '../src/world/weather.js'
import { lakeLevel, shoreSpan, shoreTexture } from '../src/world/shore.js'
import { coastShore } from '../src/world/coast.js'
import { lakeShore } from '../src/world/highlands.js'

test('sol, rochers et plantes restent dans le lot déterministe du secteur', () => {
  for (const route of [...circuits, rivieraRoute(15)]) {
    const span = route.length / Math.round(route.length / 52)
    const index = route.branches ? 65 : 9
    for (const high of [false, true]) {
      const first = buildSector(route, index, span, high).nature
      const next = buildSector(route, index, span, high).nature
      const { surface, position, color } = first.attributes
      assert.equal(surface.array.byteLength, position.count)
      assert.deepEqual(surface.array, next.attributes.surface.array)
      assert.deepEqual(color.array, next.attributes.color.array)
      assert.ok(color.array.every(Number.isFinite))
      assert.ok(surface.array.includes(1))
      assert.ok(surface.array.some(v => v > 4))
      const radius = first.boundingSphere.radius
      first.computeBoundingSphere()
      assert.ok(radius - first.boundingSphere.radius >= windMargin - 1e-6)
      // Un triangle ne mélange jamais roche immobile et feuillage animé.
      const indices = first.index.array
      for (let i = 0; i < indices.length; i += 3) {
        const type = Math.min(4, surface.array[indices[i]])
        assert.equal(Math.min(4, surface.array[indices[i+1]]), type)
        assert.equal(Math.min(4, surface.array[indices[i+2]]), type)
      }
    }
  }
})

test('la bande turquoise suit le rivage de la boucle, même avec les détours', () => {
  for (const route of [circuits[0], circuits[1], rivieraRoute(15)]) {
    const texture = shoreTexture(route)
    const { data, width } = texture.image
    const sample = x => Math.floor(width * (.5 + x / shoreSpan))
    assert.ok(data.byteLength <= 1024*1024)
    for (let s = 0; s < route.length; s += 110) {
      if (route.branchAt?.(s)) continue
      const [x, y, z] = route.id === 'forest' ? lakeShore(route, s, lakeLevel) : coastShore(route, s)
      assert.ok(Math.abs(y - (route.id === 'forest' ? lakeLevel : 0)) < 1e-5)
      assert.ok(data[sample(z) * width + sample(x)] > 215)
    }
    assert.equal(data[0], 0)
    texture.dispose()
  }
})

test('le soleil et le remplissage sont opposés, le ciel et la brume se raccordent à minuit', () => {
  for (const biome of ['riviera', 'forest', 'alpine', 'mont-ventoux-bedoin']) {
    const uniforms = atmosphereUniforms(null, biome, true)
    const env = {
      biome, uniforms, high: true, sun: new DirectionalLight(), ambient: new HemisphereLight(),
      scene: { fog: new FogExp2() }, fog: new Color(), skyTint: new Color(), fall: {},
    }
    for (let t = 0; t <= 1800; t += 10) {
      applyWeather(env, climateAt(biome, t, 1720))
      assert.ok(Math.abs(uniforms.uSun.value.length() - 1) < 1e-6)
      assert.ok(Math.abs(uniforms.uFill.value.length() - 1) < 1e-6)
      assert.ok(uniforms.uSun.value.dot(uniforms.uFill.value) < 0)
      assert.ok(uniforms.uFillLight.value.b > uniforms.uFillLight.value.r)
      assert.ok(env.scene.fog.color.clone().convertLinearToSRGB().equals(uniforms.uMist.value))
    }
    const last = uniforms.uSun.value.clone()
    applyWeather(env, climateAt(biome, 0, 1720))
    assert.ok(last.distanceTo(uniforms.uSun.value) < 1e-6)
  }
})

test('résolution adaptative sur chaque parcours, seuils et bornes stables', () => {
  for (const route of [...circuits, { Terrain: class {} }]) {
    const engine = { ride: { route }, samples: 0, frameTime: 0, resolution: 1, fit(redraw) { assert.equal(redraw, false) } }
    function frames(dt, count) {
      for (let i = 0; i < count; i++) RideRenderer.prototype.adaptResolution.call(engine, dt)
    }
    frames(.064, 1)
    frames(1/60, 119)
    assert.equal(engine.resolution, 1)
    frames(.031, 480)
    assert.equal(engine.resolution, .75)
    frames(.018, 480)
    assert.equal(engine.resolution, .75)
    frames(1/60, 720)
    assert.equal(engine.resolution, 1)
    const window = route.Terrain ? 40 : 120
    frames(.031, window)
    frames(1/60, window)
    assert.equal(engine.resolution, .95)
    frames(.031, window)
    frames(1/60, 360)
    assert.equal(engine.resolution, .85)
    frames(1/60, 480)
    assert.equal(engine.resolution, 1)
  }
})

test('ouvrages sans emprise sur la chaussée, les parkings et les spectateurs', () => {
  for (const route of [...circuits,rivieraRoute(15)]) {
    const plan = landmarks(route)
    assert.ok(plan.sectors.some(s => s.work?.covered))
    assert.ok(plan.sectors.some(s => s.work && !s.work.covered))
    assert.ok(plan.sectors.some(s => s.poles))
    assert.ok(plan.sectors.some(s => s.lamps))
    for (const [i,{work}] of plan.sectors.entries()) {
      if (!work) continue
      const { span } = plan
      for (let k=0;k<=10;k++) assert.equal(keepClear(route,(i+k/10)*span),false)
      const meshes = buildSector(route,i,span,false)
      const road = meshes[route.surfaceAt?.((i+.5)*span) ?? 'asphalt']
      const { position, color } = road.attributes
      const mid = (work.entrance+work.exit)/2
      assert.equal(shelterAt(plan,mid+route.length),Number(work.covered))
      assert.equal(shelterAt(plan,work.start),0)
      for (let j=0;j<position.count;j+=2) {
        const s = span*(i+j/(position.count-2))
        const p = route.at(s)
        assert.ok(Math.abs(position.getY(j)-p.y)<.001)
        assert.ok(Math.abs(1-color.getY(j)-shelterAt(plan,s))<.0001)
      }
      for (const g of Object.values(meshes)) {
        assert.ok(Number.isFinite(g.boundingSphere.radius))
        g.dispose()
      }
    }
  }
})
