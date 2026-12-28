import { BufferAttribute, BufferGeometry, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3 } from 'three'
import { TAU, randomSeed } from '../math.js'
import { palettes, variants, routeConfigs } from './spectators.js'

// ── Géométrie spectateur (16 triangles) ─────────────────────────────
function createSpectatorGeometry() {
  // Body (torso + head)
  const headR = 0.07
  const torsoH = 0.45
  const torsoW = 0.13
  const waistY = 1.28
  const hipY = 0.88
  // Legs
  const legGap = 0.05
  const footY = 0
  // Arms (raised for clapping)
  const armStartY = 1.58
  const armEndY = 1.72

  const positions = new Float32Array([
    /* ── Torso (+ neck) */
     torsoW, torsoH + waistY, 0, -torsoW, torsoH + waistY, 0, -torsoW, waistY, 0,
     torsoW, torsoH + waistY, 0, -torsoW, waistY, 0, torsoW, waistY, 0,
    /* ── Head */
     headR, torsoH + waistY + 0.12, 0, -headR, torsoH + waistY + 0.12, 0, 0, (torsoH + waistY + 0.12) * 2, 0,
     headR, torsoH + waistY + 0.12, 0, 0, (torsoH + waistY + 0.12) * 2, 0, 0, torsoH + waistY + 0.12, headR,
    /* ── Left leg */
     -legGap, waistY, 0, -legGap - 0.035, hipY, 0, -legGap - 0.035, footY + 0.04, 0,
     -legGap, waistY, 0, -legGap - 0.035, footY + 0.04, 0, -legGap, footY + 0.04, 0,
    /* ── Right leg */
      legGap, waistY, 0, legGap + 0.035, hipY, 0, legGap + 0.035, footY + 0.04, 0,
      legGap, waistY, 0, legGap + 0.035, footY + 0.04, 0, legGap, footY + 0.04, 0,
    /* ── Left arm (reaching up) */
     torsoW + 0.02, armStartY, -0.06, torsoW + 0.18, armEndY, -0.14, torsoW + 0.05, hipY + 0.15, -0.05,
     torsoW + 0.02, armStartY, -0.06, torsoW + 0.05, hipY + 0.15, -0.05, torsoW + 0.18, hipY + 0.05, -0.14,
    /* ── Right arm (reaching up) */
    -torsoW - 0.02, armStartY, 0.06, -torsoW - 0.18, armEndY, 0.14, -torsoW - 0.05, hipY + 0.15, 0.05,
    -torsoW - 0.02, armStartY, 0.06, -torsoW - 0.05, hipY + 0.15, 0.05, -torsoW - 0.18, hipY + 0.05, 0.14,
  ])

  const normals = new Float32Array(positions.length)
  for (let i = 0; i < positions.length; i += 9) {
    const ax = positions[i], ay = positions[i + 1], az = positions[i + 2]
    const bx = positions[i + 3], by = positions[i + 4], bz = positions[i + 5]
    const cx = positions[i + 6], cy = positions[i + 7], cz = positions[i + 8]
    // Cross product (b-a) × (c-a)
    let nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay)
    let ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az)
    let nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
    const len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1
    nx /= len; ny /= len; nz /= len
    normals[i]     = nx; normals[i + 1] = ny; normals[i + 2] = nz
    normals[i + 3] = nx; normals[i + 4] = ny; normals[i + 5] = nz
    normals[i + 6] = nx; normals[i + 7] = ny; normals[i + 8] = nz
  }

  const indices = new Uint16Array([
    0,1,2, 3,4,5, 6,7,8, 9,10,11, 12,13,14, 15,16,17, 18,19,20, 21,22,23, 24,25,26, 27,28,29,
  ])

  const geo = new BufferGeometry()
  geo.setAttribute('position', new BufferAttribute(positions, 3))
  geo.setAttribute('normal', new BufferAttribute(normals, 3))
  geo.setIndex(new BufferAttribute(indices, 1))
  return geo
}

// ── Pool de spectateurs ──────────────────────────────────────────────
export class SpectatorPool {
  constructor(scene) {
    this.scene = scene
    this.meshes = new Map()
    this.instances = []
    this.geometry = null
    this._quat = new Quaternion()
    this._m4a = new Matrix4()
    this._m4b = new Matrix4()
    this.maxVisible = 0
    this.routeLength = 0
  }

  init(route) {
    if (!this.geometry) this.geometry = createSpectatorGeometry()
    const cfg = routeConfigs(route)
    this.routeLength = route.length
    this.instances = this._generateInstances(route, cfg)

    // Group by variantIndex for per-variant InstancedMesh
    const groups = new Map()
    for (const inst of this.instances) {
      if (!groups.has(inst.variantIndex)) groups.set(inst.variantIndex, [])
      groups.get(inst.variantIndex).push(inst)
    }

    this.meshes.clear()
    const allMeshes = []
    const palette = palettes[route.id]
    const shirtColors = palette[0]

    for (const [vIdx, group] of groups) {
      const mat = new MeshStandardMaterial({
        vertexColors: true, flatShading: true, roughness: 0.85, metalness: 0,
      })
      const mesh = new InstancedMesh(this.geometry, mat, group.length)
      mesh.castShadow = false
      mesh.receiveShadow = true
      // frustum culling is expensive for instanced meshes; disable it
      mesh.frustumCulled = false

      const colorArr = new Float32Array(group.length * 3)
      for (let i = 0; i < group.length; i++) {
        const col = shirtColors[Math.floor(Math.random() * shirtColors.length)]
        // Set RGB directly (avoids Three.js Color dependency)
        colorArr[i * 3]     = ((col >> 16) & 0xff) / 255
        colorArr[i * 3 + 1] = ((col >> 8) & 0xff) / 255
        colorArr[i * 3 + 2] = (col & 0xff) / 255
        this._setMatrixAt(mesh, i, group[i])
      }
      // Use standard BufferAttribute; mark as instanced
      mesh.instanceColor = new BufferAttribute(colorArr, 3)
      mesh.instanceColor.setUsage(35048 /* THREE.DynamicDrawUsage */)
      mesh.instanceMatrix.needsUpdate = true

      this.meshes.set(vIdx, { mesh, group })
      allMeshes.push(mesh)
    }

    for (const m of allMeshes) this.scene.add(m)
    return allMeshes
  }

  // ── Placement procédural ───────────────────────────────────────────
  _generateInstances(route, cfg) {
    const instances = []
    let idx = 0
    const rand = randomSeed(42)

    for (const [label, config] of Object.entries(cfg)) {
      if (label === 'totalScale') continue
      const [startDist, endDist, sideBias] = config
      const range = endDist - startDist
      // Number of spectators in this zone
      const count = Math.max(1, Math.floor(range * 0.12 * cfg.totalScale))

      for (let i = 0; i < count; i++) {
        // Uneven spacing for natural look
        const t = i / count
        const jitter = rand() * 0.3 - 0.15
        const tJittered = Math.max(0, Math.min(1, t + jitter))
        const dist = startDist + tJittered * range

        if (dist > this.routeLength) continue
        const sPos = mod(dist, route.length)
        // Sample on-road position for reference
        const roadPt = route.at(sPos)

        // Side: biased by sideBias (-1 = mostly left, +1 = mostly right)
        const sideRand = rand()
        const side = sideRand < (0.3 + sideBias * 0.5) ? -1 : 1

        // Offset perpendicular to road direction using the road normal
        const latOff = 4.5 + rand() * 7.5
        const normX = -roadPt.dz
        const normZ = roadPt.dx

        const offX = roadPt.x + normX * latOff
        const offZ = roadPt.z + normZ * latOff
        const onRoadY = roadPt.y
        const groundOffset = this._groundNoise(offX, offZ, rand)
        const yClamp = clamp(groundOffset, -1.5, 2.0)
        const yOff = onRoadY + yClamp * 0.3

        const longitudinal = (rand() - 0.5) * 8
        const latJitter = (rand() - 0.5) * 3

        const placePos = [
          offX + normZ * latJitter + (-normZ) * longitudinal,
          yOff + rand() * 0.15,
          offZ + normX * latJitter + normX * longitudinal,
        ]

        const vIdx = ((idx * 7 + i * 3) % variants.length)
        // Yaw: mostly facing the road (towards center line), with some variation
        const targetAngle = Math.atan2(-normZ * side, -normX * side)
        const yaw = targetAngle + (rand() - 0.5) * 0.6

        instances.push({
          index: idx++, position: placePos, variantIndex: vIdx,
          yaw, phase: rand() * TAU, dist, side, visible: true,
        })
      }
    }
    return instances
  }

  _groundNoise(x, z, _rand) {
    const n = Math.sin(x * 0.31 + z * 0.47) * Math.cos(x * 0.19 - z * 0.23) * 0.5 +
               Math.sin(x * 0.71 + z * 0.53) * Math.cos(z * 0.61) * 0.25
    return n
  }

  _setMatrixAt(mesh, i, inst) {
    const m = new Matrix4()
    const v = variants[inst.variantIndex]
    m.makeTranslation(inst.position[0], inst.position[1], inst.position[2])
    m.scale(new Vector3(v[1], v[0], v[1]), m)
    mesh.setMatrixAt(i, m)
  }

  // ── Mise à jour visuelle par frame (sans allocation per-frame) ─────
  update(cameraPos, viewDist, time) {
    let totalVisible = 0
    for (const [, { mesh, group }] of this.meshes) {
      let visibleCount = 0
      const mHidden = this._m4a // reuse as hidden-marker matrix
      for (let i = 0; i < group.length; i++) {
        const inst = group[i]

        const dx = cameraPos[0] - inst.position[0]
        const dz = cameraPos[2] - inst.position[2]
        const dist = Math.sqrt(dx * dx + dz * dz)

        inst.visible = dist < viewDist * 1.5 && inst.dist <= viewDist + 20

        if (!inst.visible) {
          mHidden.makeTranslation(0, 200, 0)
          mesh.setMatrixAt(i, mHidden)
        } else {
          totalVisible++
          visibleCount++

          // Animated for near spectators: subtle sway + bob
          if (dist < 80 && inst.dist <= viewDist) {
            const animPhase = inst.phase + time * 3.2
            const waveAmp = dist < 40 ? 1 : (dist < 60 ? 0.6 : 0.25)
            const sway = Math.sin(animPhase * 0.7) * 0.03 * waveAmp
            const bob = Math.sin(animPhase * 1.4) * 0.015 * waveAmp

            const v = variants[inst.variantIndex]
            this._m4b.makeRotationFromQuaternion(
              this._quat.setFromAxisAngle(new Vector3(0, 1, 0), inst.yaw + sway))
            this._m4a.makeScale(v[1], v[0], v[1])
            this._m4a.multiply(this._m4b)
            this._m4a.setPosition(inst.position[0], inst.position[1] + bob, inst.position[2])
            mesh.setMatrixAt(i, this._m4a)
          } else {
            this._setMatrixAt(mesh, i, inst)
          }
        }
      }
      mesh.count = visibleCount
      mesh.instanceMatrix.needsUpdate = true
    }
    this.maxVisible = totalVisible
  }

  dispose() {
    for (const [, { mesh }] of this.meshes) {
      this.scene.remove(mesh)
      if (mesh.geometry?.dispose) mesh.geometry.dispose()
      if (mesh.material?.dispose) mesh.material.dispose()
    }
    this.meshes.clear()
    this.instances = []
    if (this.geometry?.dispose) this.geometry.dispose()
    this.geometry = null
  }
}

function mod(x, n) { return ((x % n) + n) % n }
function clamp(v, min, max) { return Math.min(max, Math.max(min, v)) }
