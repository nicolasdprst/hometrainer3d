import { Float32BufferAttribute } from 'three'
import { randomSeed } from '../math.js'
import { Batch } from './geometry.js'
import { buildAsphalt, shoulder } from './road.js'
import { coastGround, coastSector } from './coast.js'
import { highlandGround, highlandSector } from './highlands.js'
import { crowdSector } from './crowd.js'

// La même géométrie déterministe sert au chargement initial et au worker.
// Aucun accès au DOM ni au contexte WebGL dans la génération du relief.
export function buildSector(route, index, span, high) {
  const from = index * span, to = from + span
  const rand = randomSeed(index * 15113 + 7453)
  const nature = new Batch()
  const solid = new Batch()
  const stone = new Batch({ uv: true })
  const asphalt = buildAsphalt(route, from, to)
  const n = Math.ceil(span / 1.9)
  for (let i = 0; i < n; i++) {
    const a = route.at(from + span * i / n)
    const b = route.at(from + span * (i + 1) / n)
    for (const side of [-1, 1]) shoulder(nature, a, b, side, 0xcbb598)
  }
  const decorate = route.id === 'riviera' ? coastSector : highlandSector
  decorate({ route, from, to, index, rand, nature, solid, stone, high })
  const crowd = new Batch()
  const terrain = route.id === 'riviera' ? coastGround : highlandGround
  const wave = crowdSector({ route, from, to, index, high, crowd, solid, nature, ground: (s, side, w) => terrain(route, s, side, w) })
  const meshes = {}
  for (const [kind, batch] of Object.entries({ asphalt, nature, solid, stone, crowd })) {
    if (!batch.vertices.length) continue
    const geometry = batch.geometry({ smooth: kind !== 'nature' })
    if (kind === 'crowd') geometry.setAttribute('wave', new Float32BufferAttribute(wave, 4))
    geometry.computeBoundingSphere()
    meshes[kind] = geometry
  }
  return meshes
}
