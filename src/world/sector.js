import { Float32BufferAttribute, Uint8BufferAttribute } from 'three'
import { randomSeed } from '../math.js'
import { NatureBatch, windMargin } from './nature.js'
import { Batch } from './geometry.js'
import { house } from './architecture.js'
import { buildAsphalt, shoulder } from './road.js'
import { coastGround, coastSector } from './coast.js'
import { highlandGround, highlandSector } from './highlands.js'
import { approachSign } from './sectorSigns.js'
import { crowdSector } from './crowd.js'

// La même géométrie déterministe sert au chargement initial et au worker.
// Aucun accès au DOM ni au contexte WebGL dans la génération du relief.
export function buildSector(route, index, span, high, placements = []) {
  const from = index * span, to = from + span
  const rand = randomSeed(index * 15113 + 7453)
  const nature = new NatureBatch()
  const solid = new Batch()
  const stone = new Batch({ uv: true })
  const surface = route.surfaceAt?.((from + to) / 2) ?? 'asphalt'
  const asphalt = buildAsphalt(route, from, to)
  const n = Math.ceil(span / 1.9)
  for (let i = 0; i < n; i++) {
    const a = route.at(from + span * i / n)
    const b = route.at(from + span * (i + 1) / n)
    for (const side of [-1, 1]) shoulder(nature, a, b, side, 0xcbb598)
  }
  const decorate = route.id === 'riviera' ? coastSector : highlandSector
  decorate({ route, from, to, index, rand, nature, solid, stone, high, placements })
  for (const item of placements) {
    if (item.height > 2) nature.anchor(item.position, item.farmhouse ? 6 : item.height * .56)
  }
  const crowd = new Batch()
  const terrain = route.id === 'riviera' ? coastGround : highlandGround
  const wave = route.branchAt?.((from + to) / 2) ? [] : crowdSector({ route, from, to, index, high, crowd, solid, nature, placements, ground: (s, side, w) => terrain(route, s, side, w) })
  // Silhouette de fond et de secours si le GLB de ferme est indisponible.
  const batches = { [surface]: asphalt, nature, solid, stone, crowd }
  const building = placements.find(item => item.farmhouse)
  if (building) {
    const p = route.at(from + building.s)
    batches.farmhouse = new Batch()
    house(batches.farmhouse, randomSeed(index * 31), p, 12.25, building.position[1] - p.y)
  }
  if (route.branches) {
    const sign = approachSign(route, from, to, solid)
    if (sign) batches.sign = sign
  }
  const meshes = {}
  for (const [kind, batch] of Object.entries(batches)) {
    if (!batch.vertices.length) continue
    const geometry = batch.geometry({ smooth: kind !== 'nature' })
    if (kind === 'crowd') geometry.setAttribute('wave', new Float32BufferAttribute(wave, 4))
    if (route.id === 'riviera' && (kind === 'nature' || kind === 'crowd')) {
      // Un octet par sommet, transféré avec le secteur par le worker.
      const tiers = new Uint8Array(geometry.attributes.position.count)
      for (const tier of [2, 1, 0]) {
        for (const vertex of batch.groups[tier]) tiers[vertex] = tier
      }
      geometry.setAttribute('tier', new Uint8BufferAttribute(tiers, 1))
    }
    geometry.computeBoundingSphere()
    if (kind === 'nature') geometry.boundingSphere.radius += windMargin
    meshes[kind] = geometry
  }
  return meshes
}
