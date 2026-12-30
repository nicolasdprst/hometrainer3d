import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { circuits } from '../src/simulation/circuits.js'
import { buildSector } from '../src/world/sector.js'
import { HALF_WIDTH } from '../src/world/road.js'
import { inParking } from '../src/world/crowd.js'

const route = circuits[0]
const count = Math.round(route.length / 52)
const span = route.length / count
function sector(index, high = true, circuit = route) {
  const placements = []
  const meshes = buildSector(circuit, index, span, high, placements)
  for (const mesh of Object.values(meshes)) mesh.dispose()
  return placements
}

test('mêmes placements à chaque tour, aucun ajout sur les deux autres circuits', () => {
  for (const index of [0, 3, 6, 7, 8]) {
    const first = sector(index)
    assert.ok(first.length)
    assert.deepEqual(sector(index), first)
  }
  assert.ok(sector(8, false).length < sector(8).length)
  assert.ok(sector(7, false).length < sector(7).length)
  for (const circuit of circuits.slice(1)) assert.deepEqual(sector(0, true, circuit), [])
})

test('Corniche entière · modèles, marges de la route et zones réservées', () => {
  const manifest = JSON.parse(readFileSync('COL-assets/manifest.json'))
  const assets = new Map(manifest.assets.map(a => [a.id, a]))
  const used = new Set()
  for (let i = 0; i < count; i++) {
    for (const { id, position: [x, y, z], s, height, yaw } of sector(i)) {
      const asset = assets.get(id)
      assert.ok(asset, id)
      used.add(asset.category)
      assert.ok(y > 0 && height > 0 && Number.isFinite(yaw))
      assert.ok(s >= 0 && s < span)
      const distance = i * span + s
      assert.equal(inParking(route, distance), false, id + ' à ' + distance)
      // Vérifier également les autres branches du tracé dans les virages.
      const [w, h, d] = asset.localSceneBounds.size
      const radius = Math.hypot(w, d) * height / (2 * h)
      const margin = HALF_WIDTH + radius + .05
      assert.ok(route.path.every(p => (p.x - x) ** 2 + (p.z - z) ** 2 > margin ** 2), id + ' à ' + distance)
    }
  }
  assert.deepEqual([...used].sort(), ['agriculture', 'animals', 'buildings', 'spectators', 'vegetation'])
})
