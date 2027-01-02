import { models as palette } from './palettes.js'
import { windMargin } from './nature.js'
import { Box3, Color, DoubleSide, Float32BufferAttribute, Group, InstancedMesh, Matrix4, Uint8BufferAttribute, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { finishMaterial } from './finish.js'
import { EnvironmentActors, disposeActors } from './environmentActors.js'

const base = (import.meta.env?.BASE_URL ?? '/') + 'col-assets/'

// Les GLB sélectionnés utilisent des aplats sans textures. Une couleur par
// sommet permet de dessiner toutes les primitives compatibles en un appel.
function prepare({ scene, animations }, path, uniforms, range) {
  const kind = /animals|spectators/.test(path) ? 'actor'
    : /vegetation|agriculture/.test(path) ? 'foliage' : 'solid'
  const plants = kind === 'foliage'
  let material
  scene.updateMatrixWorld(true)
  const parts = [], skins = []
  scene.traverse(mesh => {
    if (!mesh.isMesh) return
    const g = mesh.geometry
    if (mesh.isSkinnedMesh) skins.push(mesh)
    else g.applyMatrix4(mesh.matrixWorld)
    // Les primitives retenues ont les mêmes paramètres PBR par fichier.
    // Conserver UV, normales et propriétés du matériau original.
    if (!material) {
      material = mesh.material.clone()
      material.vertexColors = true
      material.color.setHex(0xffffff)
      if (plants) {
        material.roughness = .89
        // Même face d'ombre pour les feuilles ouvertes et les houppiers fermés.
        material.shadowSide = DoubleSide
      }
      if (uniforms) finishMaterial(material, kind, uniforms, range)
    }
    const color = palette[mesh.material.name] ? new Color(palette[mesh.material.name]) : mesh.material.color
    const rgb = new Float32Array(3 * g.attributes.position.count)
    const original = g.attributes.color
    for (let i = 0; i < rgb.length; i += 3) {
      color.toArray(rgb, i)
      if (original) {
        rgb[i] *= original.getX(i / 3)
        rgb[i + 1] *= original.getY(i / 3)
        rgb[i + 2] *= original.getZ(i / 3)
      }
    }
    if (plants) {
      // Ne pas entraîner le tronc dans le mouvement de la canopée.
      const surface = new Uint8BufferAttribute(g.attributes.position.count, 1)
      if (mesh.material.name === 'Wood') surface.array.fill(3)
      g.setAttribute('surface', surface)
    }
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
    return { scene: root, geometry, material, clips, pool: [] }
  }
  geometry.translate(-center.x, -box.min.y, -center.z).scale(scale, scale, scale)
  const { color, position, surface } = geometry.attributes
  for (let i = 0; i < color.count; i++) {
    const t = position.getY(i)
    // Occlusion des fondations, gradation plus chaude en tête des houppiers.
    const leaf = plants && surface.getX(i) !== 3
    const side = leaf ? Math.sin(17*position.getX(i) + 8*t + 13*position.getZ(i)) : 0
    const k = plants ? .54 + .79*t + .105*side : .69 + .31 * Math.min(1, t * 5)
    color.setXYZ(i, k * color.getX(i) * (plants ? .9 + .24*t : 1),
      k * color.getY(i), k * color.getZ(i) * (plants ? 1.15 - .24*t : 1))
    if (leaf) surface.setX(i, 4 + Math.round(193 * t * t))
  }
  return { geometry, material }
}

function instantiate(batch, geometry, material) {
  const mesh = new InstancedMesh(geometry, material, batch.items.length)
  mesh.name = batch.id
  mesh.receiveShadow = true
  const transform = new Matrix4(), scale = new Vector3()
  const tint = new Color()
  const width = batch.id === 'crops_pack/Wheat_4' ? 2.8 : 1
  batch.items.forEach(({ position, yaw, height, spread = width }, i) => {
    const grove = batch.id.startsWith('nature_pack/')
    const shape = grove ? .13*Math.sin(position[0]*2.59 + position[2]) : 0
    transform.makeRotationY(yaw).scale(scale.set(height * spread*(1+shape), height, height * spread*(1-shape)))
    if (batch.id.startsWith('nature_pack/') || batch.id.startsWith('crops_pack/')) {
      const hue = Math.sin(position[0] * 5 + position[2])
      mesh.setColorAt(i, tint.setRGB(1 + .19*hue, 1 + .075*hue, .98 - .14*hue))
    }
    mesh.setMatrixAt(i, transform.setPosition(...position))
  })
  return mesh
}

// Cache borné par la sélection publiée, partagé entre secteurs d'une sortie.
// Seuls les buffers d'instances appartiennent au secteur.
export class Environment {
  constructor() {
    this.actors = new EnvironmentActors()
    this.loader = new GLTFLoader()
    this.cache = new Map()
    this.resources = new Set()
    this.queue = []
    this.running = 0
  }

  load(path, range) {
    if (!this.cache.has(path)) {
      this.cache.set(path, new Promise(resolve => {
        this.queue.push({ path, range, resolve })
        this.pump()
      }))
    }
    return this.cache.get(path)
  }

  pump() {
    while (this.queue.length && this.running < 4) {
      const { path, range, resolve } = this.queue.shift()
      this.running++
      this.loader.loadAsync(base + path).then(gltf =>
        this.disposed ? null : prepare(gltf, path, this.uniforms, range)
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
    for (const batch of group.userData.batches) batch.items.sort((a, b) => a.s - b.s)
  }

  update(group, delta, high) {
    for (const batch of group.userData.batches) {
      const ahead = delta + (batch.items[0].s + batch.items.at(-1).s) / 2
      const d = Math.abs(ahead)
      // Déclencher le lot au premier rang du champ, pas à son centre.
      const start = delta + batch.items[0].s
      const range = batch.range * (high ? 1 : .8)
      const visible = group.visible && ahead > -32 && start < range
      const near = high && d < (batch.near ? 52 : 42)
      batch.visible = visible
      batch.distance = d
      batch.ahead = ahead
      if (batch.template) {
        if (visible && ahead > -12) this.actors.show(batch, group, high)
        else this.actors.hide(batch)
        continue
      }
      // Limiter le dessin au préfixe du lot qui entre dans le fondu.
      // La sphère englobante reste celle du lot complet.
      let count = visible ? batch.items.length : 0
      while (count && delta + batch.items[count - 1].s > range + 4) count--
      batch.count = count
      if (batch.mesh) {
        batch.mesh.count = count
        batch.mesh.visible = visible
        batch.mesh.castShadow = high && d < 30 && batch.items[0].height > 2
        if (batch.fallback) batch.fallback.visible = !visible
      }
      if (ahead < -32 || start > range + 64) continue
      // Anticiper le LOD proche sans remplacer prématurément la silhouette.
      if (high && !near && d < 72 && batch.detail && !batch.prefetched) {
        batch.prefetched = true
        this.load(batch.detail, batch.fadeRange)
      }
      if (batch.near === near) continue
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
    if (asset.lods[1]) batch.detail = asset.lods[0].path
    // Les façades ont déjà une silhouette procédurale de secours.
    batch.fadeRange = batch.fallback ? 0 : batch.range
    const model = await this.load(path, batch.fadeRange)
    if (!model || !group.parent || batch.near !== near) return
    if (model.scene) {
      this.warm(model, model.scene)
      batch.template = model
      if (batch.ahead > -12) this.actors.show(batch, group, high)
      return
    }
    const { geometry } = model
    if (batch.mesh) {
      batch.mesh.geometry = geometry
      batch.mesh.material = model.material
      batch.mesh.count = batch.items.length
    } else {
      batch.mesh = instantiate(batch, geometry, model.material)
      batch.mesh.castShadow = high && batch.distance < 30 && batch.items[0].height > 2
      batch.mesh.visible = batch.visible
      if (batch.fallback) batch.fallback.visible = !batch.visible
      group.add(batch.mesh)
    }
    batch.mesh.computeBoundingSphere()
    if (geometry.attributes.surface) {
      batch.mesh.customDepthMaterial = this.windDepth
      batch.mesh.boundingSphere.radius += windMargin
      if (high && this.warmDepth?.(batch.mesh)) this.warmDepth = null
    }
    batch.mesh.count = batch.count
    this.warm(model, batch.mesh)
    batch.path = path
  }

  // Profiter du préchargement du GLB pour lier le programme hors champ.
  warm(model, object) {
    if (!this.precompile || model.compiling) return
    model.compiling = true
    this.precompile(object)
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
      model.material.dispose()
      model.geometry.dispose()
    }
    this.resources.clear()
    this.cache.clear()
  }
}
