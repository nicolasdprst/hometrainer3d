import { BufferAttribute, BufferGeometry, Group, Mesh, Sphere } from 'three'
import { mod } from '../math.js'
import { sectorSigns } from './sectorSigns.js'
import { raceMaterial } from './raceArt.js'
import { roadMaterials } from './road.js'
import { Environment } from './environment.js'
import { buildSector } from './sector.js'

function unpack(parts) {
  const meshes = {}
  for (const [kind, part] of Object.entries(parts)) {
    const geometry = new BufferGeometry()
    for (const [name, attr] of Object.entries(part.attributes)) {
      geometry.setAttribute(name, new BufferAttribute(attr.array, attr.size))
    }
    geometry.setIndex(new BufferAttribute(part.indices, 1))
    geometry.userData.ranges = part.ranges
    geometry.boundingSphere = new Sphere()
    geometry.boundingSphere.center.fromArray(part.center)
    geometry.boundingSphere.radius = part.radius
    meshes[kind] = geometry
  }
  return meshes
}

function removeSector(group, assets) {
  if (assets) for (const batch of group.userData.batches) assets.actors.hide(batch)
  group.removeFromParent()
  for (const mesh of group.children) {
    if (mesh.isInstancedMesh) mesh.dispose()
    else mesh.geometry.dispose()
  }
}

export class Landscape {
  constructor(scene, route, quality, anisotropy) {
    this.scene = scene
    this.route = route
    this.count = Math.round(route.length / 52)
    this.span = route.length / this.count
    this.materials = roadMaterials(anisotropy, route.branches)
    this.materials.race = raceMaterial(route, anisotropy)
    if (route.branches) this.materials.sign = sectorSigns(route.branches)
    if (route.id === 'riviera' && import.meta.env?.MODE !== 'portable') {
      this.assets = new Environment()
    }
    this.sectors = new Map()
    this.keep = new Set()
    this.quality(quality)
    // Un seul secteur d'avance. Le dessin ne dépend jamais du délai de réponse.
    try {
      this.worker = new Worker(new URL('./sector-worker.js', import.meta.url), { type: 'module' })
      this.worker.onmessage = ({ data }) => {
        if (data.index === this.expected && data.high === this.high) this.prepared = data
      }
      this.worker.onerror = () => {
        this.worker.terminate()
        this.worker = null
      }
    } catch { /* Sans worker, les mêmes secteurs sont calculés localement. */ }
  }

  quality(quality) {
    this.high = quality === 'high'
    const wooded = this.route.id === 'forest'
    this.front = wooded ? (this.high ? 6 : 5) : (this.high ? 9 : 7)
    this.behind = 2
    this.prepared = this.expected = this.lastIndex = null
    for (const group of this.sectors.values()) removeSector(group, this.assets)
    this.sectors.clear()
  }

  build(index) {
    const group = new Group()
    const prepared = this.prepared?.index === index
    const placements = prepared ? this.prepared.placements : []
    const meshes = prepared
      ? unpack(this.prepared.parts)
      : buildSector(this.route, index, this.span, this.high, placements)
    for (const [kind, geometry] of Object.entries(meshes)) {
      const mesh = new Mesh(geometry, this.materials[kind === 'farmhouse' ? 'solid' : kind])
      mesh.name = kind
      if (kind === 'nature') {
        mesh.customDepthMaterial = this.windDepth
        // À la résolution de la carte PCF, les tiges et les pétales
        // n'ajoutent pas de silhouette lisible. Garder les houppiers.
        const limit = geometry.userData.ranges[this.high || !this.assets ? 1 : 0]
        let saved
        mesh.onBeforeShadow = () => {
          saved = geometry.drawRange.count
          geometry.drawRange.count = Math.min(saved, limit)
        }
        mesh.onAfterShadow = () => { geometry.drawRange.count = saved }
      }
      mesh.receiveShadow = true
      mesh.userData.caster = !['asphalt', 'gravel', 'cobbles'].includes(kind)
      group.add(mesh)
    }
    this.assets?.attach(group, placements)
    this.scene.add(group)
    this.sectors.set(index, group)
  }

  update(distance, dt) {
    this.assets?.actors.update(dt)
    const current = Math.floor(distance / this.span)
    const density = this.scene.fog.density
    const moved = current !== this.lastIndex
    const visible = Math.ceil(2.2 / (this.span * density))
    const detailed = Math.ceil(1.18 / (this.span * density))
    // Passé 24 m, les détails fins du tronçon précédent sont derrière
    // les quatre caméras. Garder sa silhouette pour les ombres.
    const passed = this.assets && distance - current * this.span > 24
    const changed = moved || passed !== this.passed || this.visible !== visible || this.detailed !== detailed
    if (!changed && (!this.assets || Math.abs(distance - this.lastDistance) < 2)) return
    this.passed = passed
    this.lastDistance = distance
    this.visible = visible
    this.detailed = detailed
    this.lastIndex = current
    const { keep } = this
    keep.clear()
    for (let i = current - this.behind; i <= current + this.front; i++) {
      const index = mod(i, this.count)
      keep.add(index)
      if (!this.sectors.has(index)) this.build(index)
      const delta = Math.abs(i - current)
      const group = this.sectors.get(index)
      // FogExp2 a déjà masqué plus de 99 % du secteur à cette distance.
      group.visible = delta <= visible
      const tier = delta <= 1 && !(passed && i < current) ? 2 : delta <= Math.min(3, detailed) ? 1 : 0
      this.assets?.update(group, i * this.span - distance, this.high)
      if (!changed) continue
      for (const mesh of group.children) {
        if (mesh.isInstancedMesh || mesh.isGroup) continue
        mesh.geometry.setDrawRange(0, mesh.geometry.userData.ranges[tier])
        mesh.castShadow = mesh.userData.caster && delta <= 1
      }
    }
    for (const [index, group] of this.sectors) {
      if (keep.has(index)) continue
      removeSector(group, this.assets)
      this.sectors.delete(index)
    }
    if (!moved) return
    this.prepared = null
    this.expected = mod(current + this.front + 1, this.count)
    this.worker?.postMessage({ id: this.route.id, mask: this.route.mask, index: this.expected, span: this.span, high: this.high })
  }

  dispose() {
    this.worker?.terminate()
    this.prepared = null
    for (const group of this.sectors.values()) removeSector(group, this.assets)
    this.sectors.clear()
    this.assets?.dispose()
    for (const mat of Object.values(this.materials)) {
      mat.map?.dispose()
      mat.dispose()
    }
  }
}
