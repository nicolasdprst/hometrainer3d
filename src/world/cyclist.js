import {
  Bone, Box3, DoubleSide, Group, MeshStandardMaterial, Skeleton,
  SkinnedMesh, Sphere, Vector3,
} from 'three'
import { clamp, damp } from '../math.js'
import { Batch, add, lerp, mul, normalize, sub, tint, up, yaw } from './geometry.js'
import { BB, CRANK, FRONT, GRIP, REAR, SIGNS, buildBike, buildPedals, buildWheel } from './bicycle.js'

const bib = 0x18202d, seam = 0x2d3749, white = 0xf6faff, black = 0x11151e
const thigh = 0.437, shin = 0.431
const helmet = 0x1f2733

export const PLAYER_KIT = { jersey: 0xddff19, stripe: 0x17222f, skin: 0xd6956a, helmet }

function buildHead(b, kit, detail) {
  const { skin } = kit
  const head = [0, 0.473, -0.588]
  b.tube([0, 0.309, -0.413], head, 0.076, skin, 10, 0.066)
  b.oval(head, [0.087, 0.118, 0.099], skin, 12, 8)
  b.oval(add(head, [0, 0.028, 0.026]), [0.091, 0.098, 0.09], 0x382c29, 12)
  b.oval(add(head, [0, 0.014, -0.059]), [0.095, 0.036, 0.056], 0x162940, 12)
  b.oval(add(head, [0, -0.02, -0.097]), [0.017, 0.026, 0.022], skin, 8)
  for (const s of SIGNS) {
    b.oval(add(head, [s * 0.087, -0.01, 0.005]), [0.013, 0.029, 0.021], skin, 7)
    b.tube(add(head, [s * 0.09, 0.03, 0.04]), add(head, [s * 0.066, -0.094, -0.02]), 0.005, black)
  }
  const cap = add(head, [0, 0.067, 0.019])
  b.oval(cap, [0.108, 0.085, 0.151], black, 14)
  const amount = detail ? 3 : 2
  for (let i = -amount; i <= amount; i++) {
    const k = i / amount
    const base = add(cap, [k * 0.089, 0.048 - 0.053 * k ** 2, 0.005])
    const length = 0.157 - 0.054 * k ** 2
    b.loft(add(base, [0, -0.038, length]), add(base, [0, -0.009, -length]), [
      [0, 0.01, 0.019], [0.22, 0.015, 0.035], [0.5, 0.014, 0.035, tint(kit.helmet, 1.7), 0, -0.035],
      [0.82, 0.017, 0.023], [1, 0.011, 0.01],
    ], kit.helmet, 6)
  }
  for (const side of SIGNS) {
    b.tube(add(cap, [side * 0.04, -0.026, 0.132]), add(cap, [side * 0.084, -0.017, 0.089]),
      0.006, kit.jersey, 6)
  }
  b.box(add(head, [0, 0.002, 0.11]), 0.09, 0.014, 0.012, black)
}

function buildUpperBody(b, kit, detail) {
  const { jersey, stripe, skin } = kit
  const torso = [0, 0.028, -0.014], neck = [0, 0.374, -0.476]
  b.oval([0, 0.018, 0.016], [0.173, 0.13, 0.146], bib, 16, 10)
  b.loft(torso, neck, [
    [0.007, 0.156, 0.117, bib], [0.081, 0.163, 0.14, seam], [0.095, 0.159, 0.138, tint(jersey, 0.55)],
    [0.13, 0.155, 0.138], [0.29, 0.145, 0.126], [0.42, 0.148, 0.119],
    [0.62, 0.178, 0.137], [0.78, 0.2, 0.138], [0.89, 0.209, 0.118],
    [0.96, 0.179, 0.094], [1.035, 0.074, 0.07],
  ], jersey, detail ? 20 : 12)
  b.tube(lerp(torso, neck, 1.008), lerp(torso, neck, 1.056), 0.084, stripe, 14, 0.08)
  // Trois poches et monogramme sur le dos du maillot.
  const back = (x, t, depth) => add(lerp(torso, neck, t), [x, 0.8 * depth, 0.6 * depth])
  if (detail) {
    for (let i = -1; i <= 1; i++) {
      const x = i * 0.078
      const size = i ? 0.025 : 0
      b.quad(back(x - 0.037, 0.12, 0.147 - size), back(x + 0.037, 0.12, 0.147 - size),
        back(x + 0.037, 0.347, 0.136 - size), back(x - 0.037, 0.347, 0.136 - size),
        tint(jersey, 0.81), jersey)
      b.quad(back(x - 0.037, 0.337, 0.136 - size), back(x + 0.037, 0.337, 0.136 - size),
        back(x + 0.037, 0.351, 0.137 - size), back(x - 0.037, 0.351, 0.137 - size),
        tint(jersey, 0.51))
    }
    for (const dir of SIGNS) {
      const v = (s, t) => back(dir * s, t, 0.143)
      b.quad(v(0, 0.513), v(0.021, 0.513), v(0.084, 0.742), v(0.047, 0.742), stripe)
    }
    b.quad(back(0.058, 0.584, 0.141), back(0.086, 0.584, 0.141),
      back(0.126, 0.74, 0.127), back(0.099, 0.74, 0.131), stripe)
  }
  for (const s of SIGNS) {
    const shoulder = [s * 0.192, 0.327, -0.412]
    const elbow = [s * 0.259, 0.075, -0.406]
    const hand = [s * GRIP[0], GRIP[1] - 1.026, GRIP[2] - 0.173]
    b.oval(shoulder, [0.078, 0.081, 0.091], jersey, 11)
    b.loft(shoulder, elbow, [
      [0, 0.078, 0.084], [0.36, 0.063, 0.065], [0.52, 0.059, 0.062],
      [0.53, 0.059, 0.062, stripe], [0.645, 0.057, 0.059, stripe],
      [0.66, 0.055, 0.059], [0.71, 0.055, 0.058],
      [0.716, 0.051, 0.055, skin], [1, 0.042, 0.045, skin],
    ], jersey)
    b.oval(elbow, [0.043, 0.045, 0.046], skin)
    b.loft(elbow, hand, [[0, 0.042], [0.22, 0.046], [0.83, 0.027], [1, 0.026]], skin)
    b.oval(hand, [0.036, 0.042, 0.057], black, 8)
  }
  buildHead(b, kit, detail)
}

function buildLeg(b, kind, kit, detail) {
  const { skin, jersey } = kit
  const origin = [0, 0, 0]
  if (kind === 'thigh') {
    b.loft(origin, [0, thigh, 0], [
      [-0.08, 0.083, 0.08], [0.06, 0.095, 0.116], [0.31, 0.088, 0.101],
      [0.556, 0.072, 0.083], [0.57, 0.071, 0.082, seam], [0.652, 0.069, 0.076, seam],
      [0.67, 0.069, 0.074, bib], [0.676, 0.066, 0.071, skin], [0.82, 0.05, 0.059, skin],
      [0.95, 0.048, 0.054, skin], [1.035, 0.039, 0.04, skin],
    ], bib, detail ? 14 : 9)
  } else if (kind === 'shin') {
    b.oval(origin, [0.051, 0.055, 0.057], skin, 10)
    b.loft(origin, [0, shin, 0], [
      [0, 0.046, 0.048], [0.15, 0.052, 0.054, skin, 0, 0.01], [0.31, 0.049, 0.055, skin, 0, 0.016],
      [0.51, 0.037, 0.04, skin, 0, 0.01], [0.56, 0.034, 0.036, skin, 0, 0.006],
      [0.565, 0.036, 0.038, white, 0, 0.006], [0.605, 0.035, 0.036, white, 0, 0.006],
      [0.61, 0.034, 0.035, bib], [0.632, 0.034, 0.034, bib], [0.64, 0.034, 0.034, white],
      [0.82, 0.027, 0.027, white], [1.03, 0.031, 0.032, white],
    ], skin, detail ? 12 : 8)
  } else {
    b.loft([0, 0.032, 0.173], [0, 0.029, -0.101],
      [[0, 0.023, 0.02], [0.09, 0.037, 0.038], [0.24, 0.038, 0.047], [0.51, 0.039, 0.04],
        [0.74, 0.046, 0.03], [0.91, 0.041, 0.024], [1, 0.017, 0.008]], white)
    b.oval([0, 0.006, 0.034], [0.046, 0.011, 0.134], bib, 10)
    b.box([0, 0.034, 0.172], 0.033, 0.013, 0.005, jersey)
    b.box([0, -0.009, 0], 0.064, 0.014, 0.055, black)
  }
}

function poseLeg(leg, sign, phase, hip) {
  const pedal = [sign * 0.1, BB[1] + sign * CRANK * Math.cos(phase), BB[2] - sign * CRANK * Math.sin(phase)]
  const footAngle = -0.19 + sign * 0.18 * Math.sin(phase + 0.58)
  const c = Math.cos(footAngle), s = Math.sin(footAngle)
  const ankleY = pedal[1] + 0.07 * c - 0.115 * s
  const ankleZ = pedal[2] + 0.115 * c + 0.07 * s
  // Cinématique inverse dans le plan sagittal, genou orienté vers l'avant.
  const dy = ankleY - hip[1], dz = ankleZ - hip[2]
  const distance = Math.hypot(dy, dz)
  const side = (thigh ** 2 - shin ** 2 + distance ** 2) / (2 * distance)
  const bend = Math.sqrt(Math.max(0, thigh ** 2 - side ** 2))
  const kneeY = hip[1] + (dy * side - dz * bend) / distance
  const kneeZ = hip[2] + (dz * side + dy * bend) / distance
  leg.thigh.position.set(sign * 0.1, hip[1], hip[2])
  leg.thigh.rotation.x = Math.atan2(kneeZ - hip[2], kneeY - hip[1])
  leg.shin.position.set(sign * 0.1, kneeY, kneeZ)
  leg.shin.rotation.x = Math.atan2(ankleZ - kneeZ, ankleY - kneeY)
  leg.shoe.position.fromArray(pedal)
  leg.shoe.rotation.x = footAngle
}

export function cyclistGeometry(kit, detail = true) {
  const b = new Batch({ skin: true })
  b.joint = 0
  buildBike(b, detail, kit.jersey)
  b.joint = 1
  buildWheel(b, detail, kit.jersey)
  b.joint = 2
  buildWheel(b, detail, kit.jersey)
  b.joint = 3
  buildPedals(b, detail)
  b.joint = 4
  buildUpperBody(b, kit, detail)
  for (const side of SIGNS) {
    for (const part of ['thigh', 'shin', 'shoe']) {
      b.joint++
      buildLeg(b, part, kit, detail)
    }
  }
  return b.geometry()
}

export class Cyclist {
  constructor(kit = PLAYER_KIT, detail = true) {
    this.root = new Group()
    const bones = Array.from({ length: 11 }, () => new Bone())
    this.mesh = new SkinnedMesh(cyclistGeometry(kit, detail), new MeshStandardMaterial({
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
    this.torso = bones[4]
    this.legs = [5, 8].map(i => ({ thigh: bones[i], shin: bones[i + 1], shoe: bones[i + 2] }))
    this.lean = 0
  }

  update(rider, dt) {
    const { road, crank, wheel, speed, cadence } = rider
    this.root.position.set(road.x, road.y + 0.009, road.z)
    this.root.rotation.set(Math.atan(road.grade / 100), yaw(road), 0, 'YXZ')
    const steer = Math.atan2(rider.sideSpeed ?? 0, Math.max(speed, 4))
    this.root.rotation.y -= steer
    const angle = Math.atan(speed ** 2 * road.curve / 9.81) + 0.36 * steer
    this.lean = damp(this.lean, clamp(angle, -0.38, 0.38), 5, dt)
    const effort = clamp(cadence / 80, 0, 1.1)
    this.mesh.rotation.z = -this.lean + 0.014 * Math.sin(crank) * effort
    for (const bone of this.wheels) bone.rotation.x = -wheel
    this.crank.rotation.x = -crank
    const hip = [0, 1.026 + Math.cos(crank * 2) * 0.004 * effort, 0.173]
    this.torso.position.fromArray(hip)
    this.torso.rotation.z = -this.lean * 0.44 - 0.041 * Math.sin(crank + 0.2) * effort
    this.torso.rotation.y = -0.021 * Math.cos(crank) * effort
    this.torso.rotation.x = 0.008 * Math.cos(crank * 2 + 0.5) * effort
    poseLeg(this.legs[0], -1, crank, hip)
    poseLeg(this.legs[1], 1, crank, hip)
  }

  dispose() {
    this.mesh.skeleton.dispose()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
