import { circuits, rivieraRoute } from '../simulation/circuits.js'
import { buildSector } from './sector.js'

// Transférer les tableaux typés, sans recopier les sommets sur le fil principal.
let variant
self.onmessage = ({ data: { id, mask, index, span, high } }) => {
  if (mask !== undefined && variant?.mask !== mask) variant = rivieraRoute(mask)
  const route = mask !== undefined ? variant : circuits.find(route => route.id === id)
  const placements = []
  const meshes = buildSector(route, index, span, high, placements)
  const parts = {}
  const buffers = []
  for (const [kind, geometry] of Object.entries(meshes)) {
    const { center, radius } = geometry.boundingSphere
    const indices = geometry.index.array
    buffers.push(indices.buffer)
    const attributes = {}
    for (const [name, attr] of Object.entries(geometry.attributes)) {
      attributes[name] = { array: attr.array, size: attr.itemSize }
      buffers.push(attr.array.buffer)
    }
    parts[kind] = { center: center.toArray(), radius, indices, attributes, ranges: geometry.userData.ranges }
  }
  self.postMessage({ index, high, parts, placements }, buffers)
}
