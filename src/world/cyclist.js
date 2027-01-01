import { BIKE_MODELS } from '../customization/catalog.js'
import { buildHead } from './head.js'
import { glove } from './cockpit.js'
import { jerseySurface, jerseyTexture } from './jersey.js'
import {
  Bone, Box3, DoubleSide, Float32BufferAttribute, Group, MeshStandardMaterial, Skeleton,
  SkinnedMesh, Sphere, Vector3,
} from 'three'
import { clamp, damp } from '../math.js'
import { Batch, tint, yaw } from './geometry.js'
import { RiderPose, THIGH as thigh, SHIN as shin, HUMERUS, FOREARM } from './pose.js'
import { BB, FRONT, REAR, SIGNS, bottlePosition, buildBike, buildPedals, buildWheel } from './bicycle.js'

const bib = 0x18202d, seam = 0x2d3749, white = 0xf6faff, black = 0x11151e
const helmet = 0x1f2733
// Valeurs par défaut des pièces que le peloton ne précise pas.
const BASE = { model: BIKE_MODELS[0], bib, shoes: white, shell: black,
  face: 'oval', hair: 0x412b22, cut: 'short', beard: 'stubble' }

export const PLAYER_KIT = { jersey: 0xddff19, stripe: 0x17222f, skin: 0xd6956a, helmet }

function buildUpperBody(b, kit, detail) {
  const { jersey, stripe, skin, bib } = kit
  const torso = [0, 0.028, -0.014], neck = [0, 0.374, -0.476]
  // Le cou suit le torse jusqu'au pivot de la tête, même en rotation.
  b.tier = 0
  b.loft([0,.33,-.413], [0,.438,-.535], [
    [0,.065], [.36,.064], [.65,.056], [.87,.055], [1,.05],
  ], tint(skin,.77), 14)
  b.loft([0,.342,-.431], [0,.38,-.48], [
    [0,.093,.09], [.77,.077,.075], [.78,.076,.074,stripe],
    [.95,.072,.071,stripe], [1,.067,.067,stripe],
  ], jersey, 16)
  b.tier = 1
  const sections = [
    [.007,.15,.116,bib], [.081,.155,.125,seam], [.13,.155,.131], [.29,.143,.123],
    [.42,.15,.12], [.6,.182,.139], [.75,.205,.145], [.83,.208,.134],
    [.91,.19,.113], [.96,.161,.094], [1.01,.074,.07],
  ]
  if (detail) jerseySurface(b, torso, neck, sections, 20)
  else b.loft(torso, neck, sections, jersey, 12)

}

function buildArm(b, kit, detail, sign) {
  const { skin, jersey, stripe } = kit
  const sides = detail ? 14 : 8
  const origin = [0, 0, 0]
  b.joint = sign < 0 ? 12 : 15
  b.oval(origin, [.071, .079, .077], jersey, sides)
  b.loft(origin, [0, HUMERUS, 0], [
    [0, .071, .078], [.17, .076, .081], [.4, .067, .071], [.53, .063, .066],
    [.534, .063, .066, stripe], [.609, .061, .064, stripe],
    [.613, .061, .064], [.671, .058, .062], [.674, .055, .058, tint(skin,.7)],
    [.74, .053, .056, skin], [.94, .039, .041, skin], [1, .038, .04, skin],
  ], jersey, sides)
  b.joint++
  b.oval(origin, [.039, .042, .042], skin, sides, 5)
  b.loft(origin, [0, FOREARM, 0], [
    [0, .038], [.147, .048, .05], [.29, .046, .049], [.49, .037, .04],
    [.72, .024, .031], [.8, .024, .027], [.92, .026, .026], [1, .028],
  ], skin, sides)
  if (detail && sign < 0) {
    b.tube([0,.222,0], [0,.246,0], .033, black, 12)
    b.oval([-.028,.235,0], [.008,.018,.018], 0x466176, 12)
  }
  b.tier = 0
  b.loft([0,FOREARM-.024,0], [0,FOREARM+.008,0], [
    [0,.032], [.18,.033], [.19,.033,.033,jersey], [.3,.033,.033,jersey],
    [.31,.033], [1,.03],
  ], black, sides)
  b.oval([0,FOREARM,0], [.03,.026,.03], black, sides, 5)
  b.joint++
  glove(b, sign, kit, detail)
  b.tier = 1
}

function buildBottle(b, kit) {
  b.loft([0,-.129,0], [0,.112,0], [
    [0,.03], [.026,.036], [.16,.036], [.17,.037,.037,kit.jersey], [.39,.037,.037,kit.jersey],
    [.4,.036], [.65,.036], [.7,.03], [.75,.029], [.8,.036], [.86,.036],
    [.87,.037,.037,black], [.91,.035,.035,black], [.94,.012,.012,black], [1,.009,.009,black],
  ], white, 16)
}

function buildPelvis(b, detail, kit) {
  const { bib } = kit
  b.loft([0,-.083,.015], [0,.116,.007], [
    [0,.107,.079], [.15,.14,.123], [.36,.164,.151], [.6,.164,.136],
    [.83,.157,.109], [1,.139,.071],
  ], bib, detail ? 16 : 12)
}

function buildLeg(b, kind, kit, detail) {
  const { skin, jersey, bib, shoes } = kit
  const origin = [0, 0, 0]
  if (kind === 'thigh') {
    b.loft(origin, [0, thigh, 0], [
      [-.09, .071, .078], [.06, .089, .111], [.2, .091, .115], [.31, .088, .109],
      [0.556, 0.072, 0.083], [0.57, 0.071, 0.082, tint(bib, 1.6)], [0.652, 0.069, 0.076, tint(bib, 1.6)],
      [0.67, 0.069, 0.074, bib], [0.676, 0.066, 0.071, skin], [.757, .062, .069, tint(skin, .85)], [.84, .052, .061, skin],
      [0.95, 0.048, 0.054, skin], [1.035, 0.039, 0.04, skin],
    ], bib, detail ? 14 : 9)
  } else if (kind === 'shin') {
    b.oval(origin, [0.051, 0.055, 0.057], skin, 10)
    b.loft(origin, [0, shin, 0], [
      [0, 0.046, 0.048], [0.15, 0.056, 0.057, skin, 0, 0.012], [0.31, 0.054, 0.06, skin, 0, 0.018],
      [0.51, 0.037, 0.04, skin, 0, 0.01], [0.56, 0.034, 0.036, skin, 0, 0.006],
      [0.565, 0.036, 0.038, white, 0, 0.006], [0.605, 0.035, 0.036, white, 0, 0.006],
      [0.61, 0.034, 0.035, bib], [0.632, 0.034, 0.034, bib], [0.64, 0.034, 0.034, white],
      [0.82, 0.027, 0.027, white], [1.03, 0.031, 0.032, white],
    ], skin, detail ? 12 : 8)
  } else {
    b.loft([0, 0.032, 0.173], [0, 0.029, -0.101],
      [[0, 0.023, 0.02], [0.09, 0.037, 0.038], [0.24, 0.038, 0.047], [0.51, 0.039, 0.04],
        [0.74, 0.046, 0.03], [0.91, 0.041, 0.024], [1, 0.017, 0.008]], shoes)
    b.oval([0, 0.006, 0.034], [0.046, 0.011, 0.134], bib, 10)
    b.box([0, 0.034, 0.172], 0.033, 0.013, 0.005, jersey)
    b.box([0, -0.009, 0], 0.064, 0.014, 0.055, black)
    if (detail) {
      for (const sign of SIGNS) {
        b.tube([sign * .035, .037, .132], [sign * .04, .023, .016], .004, seam, 5)
        for (const z of [.054, .016]) b.oval([sign * .037, .052, z], [.007, .01, .01], black, 6)
      }
    }
  }
}

export function cyclistGeometry(kit, detail = true) {
  const b = new Batch({ skin: true, uv: detail })
  kit = { ...BASE, ...kit }
  const trim = kit.trim ?? kit.jersey
  b.joint = 0
  buildBike(b, detail, trim, kit.frame, kit.model)
  b.joint = 1
  buildWheel(b, detail, trim, kit.model.front, kit.model.spokes)
  b.joint = 2
  buildWheel(b, detail, trim, kit.model.rear, kit.model.spokes)
  b.joint = 3
  buildPedals(b, detail)
  b.tier = 1
  b.joint = 4
  // Les UV automatiques des boîtes et des quads ne doivent pas échantillonner le maillot.
  b.uv?.fill(0)
  buildUpperBody(b, kit, detail)
  const jerseyEnd = b.uv?.length
  for (const side of SIGNS) {
    for (const part of ['thigh', 'shin', 'shoe']) {
      b.joint++
      buildLeg(b, part, kit, detail)
    }
  }
  b.joint = 11
  b.tier = 0
  buildHead(b, kit, detail)
  b.tier = 1
  for (const sign of SIGNS) buildArm(b, kit, detail, sign)
  b.tier = 0
  b.joint = 18
  if (detail) buildBottle(b, kit)
  b.tier = 1
  b.joint = 19
  buildPelvis(b, detail, kit)
  b.uv?.fill(0, jerseyEnd)
  const geometry = b.geometry()
  geometry.setAttribute('rough', new Float32BufferAttribute(roughness(b), 1))
  return geometry
}

// Carbone et métal brillants, pneus et tissus mats, visière presque lisse.
function roughness(b) {
  return Array.from({ length: b.vertices.length / 3 }, (_, v) => {
    const bone = b.bones[v * 4]
    const r = b.colors[v*3], g = b.colors[v*3+1], blue = b.colors[v*3+2]
    const light = 0.21 * r + 0.72 * g + 0.07 * blue
    if (bone < 4 || bone === 18) return light < 0.008 ? 0.92 : 0.39
    if (bone === 11 && v >= b.helmetStart) return .43
    if (bone === 11 && blue > r * 4) return 0.12
    if (bone === 11 && light < 0.03) return 0.66
    if (bone === 7 || bone === 10) return 0.38
    return r > g * 1.3 && g > blue ? 0.58 : 0.84
  })
}

export class Cyclist {
  constructor(kit = PLAYER_KIT, detail = true) {
    this.root = new Group()
    const bones = Array.from({ length: 20 }, () => new Bone())
    this.mesh = new SkinnedMesh(cyclistGeometry(kit, detail), new MeshStandardMaterial({
      map: detail ? jerseyTexture({ ...BASE, ...kit }) : null, flatShading: true,
      vertexColors: true, roughness: 0.78, side: DoubleSide,
    }))
    this.mesh.add(...bones)
    this.mesh.bind(new Skeleton(bones))
    this.mesh.boundingSphere = new Sphere(new Vector3(0, 0.8, 0), 1.25)
    this.mesh.boundingBox = new Box3(new Vector3(-0.45, 0, -0.9), new Vector3(0.45, 1.72, 0.9))
    this.mesh.castShadow = true
    this.mesh.receiveShadow = true
    this.root.add(this.mesh)
    this.wheels = bones.slice(1, 3)
    this.wheels[0].position.fromArray(FRONT)
    this.wheels[1].position.fromArray(REAR)
    this.crank = bones[3]
    this.crank.position.fromArray(BB)
    this.pose = new RiderPose(bones, detail)
    this.kit = { ...BASE, ...PLAYER_KIT, ...kit }
    this.pose.cage = bottlePosition(this.kit.model.tube)
    this.lean = 0
    if (detail && typeof document !== 'undefined') {
      this.ready = import('./colModels.js').then(module => module.loadModels()).then(attach => {
        if (this.disposed) return
        this.models = attach(this.mesh, this.kit)
        this.mesh.geometry.setDrawRange(0, this.mesh.geometry.userData.ranges[0])
        this.models.update()
      }).catch(error => console.warn('COL · modèles de secours', error))
    }
  }

  // Dans la vitrine, conserver les GLB, la pose, les matériaux et leurs textures.
  setKit(kit) {
    const next = { ...this.kit, ...kit }
    if (next.jersey !== this.kit.jersey || next.stripe !== this.kit.stripe || next.bib !== this.kit.bib) {
      jerseyTexture(next, this.mesh.material.map)
    }
    if (next.model !== this.kit.model || !this.models || next.frame !== this.kit.frame ||
        next.hair !== this.kit.hair || next.cut !== this.kit.cut || next.beard !== this.kit.beard ||
        next.face !== this.kit.face || next.helmet !== this.kit.helmet || next.shell !== this.kit.shell || next.skin !== this.kit.skin ||
        next.stripe !== this.kit.stripe || next.trim !== this.kit.trim || next.jersey !== this.kit.jersey) {
      // La roue pleine et les différents rayonnages changent le nombre de sommets.
      const previous = this.mesh.geometry
      const geometry = cyclistGeometry(next)
      if (this.models) geometry.setDrawRange(0, geometry.userData.ranges[0])
      this.mesh.geometry = geometry
      previous.dispose()
      this.pose.cage = bottlePosition(next.model.tube)
      if (!this.pose.drink) this.mesh.skeleton.bones[18].position.fromArray(this.pose.cage)
    }
    this.kit = next
    this.models?.setKit(next)
  }

  place(rider) {
    const { road, speed } = rider
    this.root.position.set(road.x, road.y + 0.009, road.z)
    this.root.rotation.set(Math.atan(road.grade / 100), yaw(road), 0, 'YXZ')
    const steer = Math.atan2(rider.sideSpeed ?? 0, Math.max(speed, 4))
    this.root.rotation.y -= steer
    return steer
  }

  update(rider, dt, time = 0) {
    const { road, wheel, speed } = rider
    const steer = this.place(rider)
    const angle = Math.atan(speed ** 2 * road.curve / 9.81) + 0.36 * steer
    this.lean = damp(this.lean, clamp(angle, -0.38, 0.38), 5, dt)
    this.mesh.rotation.z = -this.lean + this.pose.update(rider, dt, time, this.lean)
    for (const bone of this.wheels) bone.rotation.x = -wheel
    this.crank.rotation.x = -this.pose.crank
    this.models?.update()
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    this.models?.dispose()
    this.mesh.skeleton.dispose()
    this.mesh.geometry.dispose()
    this.mesh.material.map?.dispose()
    this.mesh.material.dispose()
  }
}
