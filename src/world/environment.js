import { Box3, Color, Float32BufferAttribute, Group, InstancedMesh, Matrix4, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { EnvironmentActors, disposeActors } from './environmentActors.js'

const base = (import.meta.env?.BASE_URL ?? '/') + 'col-assets/'
const palette = {
  Green: 0x688640, DarkGreen: 0x426437, Green_Tree: 0x799442, DarkGreen_Tree: 0x557735,
  RoofTiles: 0xb95836, RoofTiles_Red: 0xb95836, Windows: 0x224055,
  Beige: 0xf1cf9f, Plaster: 0xffe1b4, Stone_Light: 0xb5ab96,
  DarkRed: 0xdf5533, Yellow: 0xe7bd62,
}

// Les GLB sélectionnés utilisent des aplats sans textures. Une couleur par
// sommet permet de dessiner toutes les primitives compatibles en un appel.
function prepare({ scene, animations }, material) {
  scene.updateMatrixWorld(true)
  const parts = [], skins = []
  scene.traverse(mesh => {
    if (!mesh.isMesh) return
    const g = mesh.geometry
    if (mesh.isSkinnedMesh) skins.push(mesh)
    else g.applyMatrix4(mesh.matrixWorld)
    g.deleteAttribute('uv')
    const color = palette[mesh.material.name] ? new Color(palette[mesh.material.name]) : mesh.material.color
    const rgb = new Float32Array(3 * g.attributes.position.count)
    for (let i = 0; i < rgb.length; i += 3) color.toArray(rgb, i)
    g.setAttribute('color', new Float32BufferAttribute(rgb, 3))
    parts.push(g)
  })
  const geometry = mergeGeometries(parts)
  const box = skins.length ? new Box3().setFromObject(scene, true)
    : new Box3().setFromBufferAttribute(geometry.attributes.position)
  const center = box.getCenter(new Vector3())
  const scale = 1 / (box.max.y - box.min.y)
  if (!Number.isFinite(scale)) throw new Error('Dimensions du modèle invalides')
  if (skins.length) {
    // Ces modèles partagent le même bind et les mêmes articulations entre primitives.
    const [body, ...others] = skins
    for (const mesh of others) mesh.removeFromParent()
    body.geometry = geometry
    body.material = material
    body.receiveShadow = true
    const root = new Group()
    root.add(scene)
    root.scale.setScalar(scale)
    root.position.set(-center.x, -box.min.y, -center.z).multiplyScalar(scale)
    const clips = animations.filter(a => /\|(Idle|Eating)$/.test(a.name))
    return { scene: root, geometry, clips, pool: [] }
  }
  geometry.translate(-center.x, -box.min.y, -center.z).scale(scale, scale, scale)
  return { geometry }
}

function instantiate(batch, geometry, material) {
  const mesh = new InstancedMesh(geometry, material, batch.items.length)
  mesh.name = batch.id
  mesh.receiveShadow = true
  const transform = new Matrix4(), scale = new Vector3()
  const width = batch.id === 'crops_pack/Wheat_4' ? 2.8 : 1
  batch.items.forEach(({ position, yaw, height }, i) => {
    transform.makeRotationY(yaw).scale(scale.set(height * width, height, height * width))
    mesh.setMatrixAt(i, transform.setPosition(...position))
  })
  mesh.computeBoundingSphere()
  return mesh
}

// Cache borné par la sélection publiée, partagé entre secteurs d'une sortie.
// Seuls les buffers d'instances appartiennent au secteur.
export class Environment {
  constructor(materials) {
    this.materials = materials
    this.actors = new EnvironmentActors()
    this.loader = new GLTFLoader()
    this.cache = new Map()
    this.resources = new Set()
    this.queue = []
    this.running = 0
  }

  load(path) {
    if (!this.cache.has(path)) {
      this.cache.set(path, new Promise(resolve => {
        this.queue.push({ path, resolve })
        this.pump()
      }))
    }
    return this.cache.get(path)
  }

  pump() {
    while (this.queue.length && this.running < 4) {
      const { path, resolve } = this.queue.shift()
      this.running++
      this.loader.loadAsync(base + path).then(gltf =>
        this.disposed ? null : prepare(gltf, this.materials.solid)
      ).catch(() => {
        this.cache.delete(path)
        return null
      }).then(model => {
        if (model) this.resources.add(model)
        resolve(model)
      }).finally(() => {
        this.running--
        this.pump()
      })
    }
  }

  attach(group, placements) {
    const batches = new Map()
    for (const p of placements) {
      if (!batches.has(p.id)) {
        const fallback = p.farmhouse ? group.getObjectByName('farmhouse') : null
        batches.set(p.id, { id: p.id, items: [], range: p.range, fallback })
      }
      batches.get(p.id).items.push(p)
    }
    group.userData.batches = [...batches.values()]
  }

  update(group, delta, high) {
    for (const batch of group.userData.batches) {
      const ahead = delta + (batch.items[0].s + batch.items.at(-1).s) / 2
      const d = Math.abs(ahead)
      const visible = group.visible && ahead > -32 && d < batch.range * (high ? 1 : .8)
      const near = high && d < (batch.near ? 52 : 42)
      batch.visible = visible
      batch.distance = d
      batch.ahead = ahead
      if (batch.template) {
        if (visible && ahead > -12) this.actors.show(batch, group, high)
        else this.actors.hide(batch)
        continue
      }
      if (batch.mesh) {
        batch.mesh.visible = visible
        if (batch.fallback) batch.fallback.visible = !visible
      }
      if (ahead < -32 || d > batch.range + 45 || batch.near === near) continue
      batch.near = near
      this.request(group, batch, near, high)
    }
  }

  async request(group, batch, near, high) {
    this.manifest ??= fetch(base + 'manifest.json').then(r => r.json())
      .then(({ assets }) => new Map(assets.map(a => [a.id, a]))).catch(() => new Map())
    const asset = (await this.manifest).get(batch.id)
    if (!asset || !group.parent) return
    const path = (near ? asset.lods[0] : asset.lods[1] ?? asset.lods[0]).path
    if (path === batch.path) return
    const model = await this.load(path)
    if (!model || !group.parent || batch.near !== near) return
    if (model.scene) {
      batch.template = model
      if (batch.ahead > -12) this.actors.show(batch, group, high)
      return
    }
    const { geometry } = model
    if (batch.mesh) {
      batch.mesh.geometry = geometry
      batch.mesh.computeBoundingSphere()
    } else {
      const kind = asset.category === 'buildings' ? 'solid' : batch.id === 'crops_pack/Wheat_4' ? 'wheat' : 'nature'
      batch.mesh = instantiate(batch, geometry, this.materials[kind])
      batch.mesh.visible = batch.visible
      if (batch.fallback) batch.fallback.visible = !batch.visible
      group.add(batch.mesh)
    }
    batch.path = path
  }

  async ready() {
    await this.manifest
    await Promise.all(this.cache.values())
  }

  dispose() {
    this.disposed = true
    for (const job of this.queue) job.resolve(null)
    this.queue.length = 0
    for (const model of this.resources) {
      if (model.pool) disposeActors(model)
      model.geometry.dispose()
    }
    this.resources.clear()
    this.cache.clear()
  }
}
