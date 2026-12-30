import {
  Bone, Box3, DoubleSide, Float32BufferAttribute, Group, MeshStandardMaterial, Skeleton,
  SkinnedMesh, Sphere, Vector3,
} from 'three'
import { clamp, damp } from '../math.js'
import { Batch, add, lerp, tint, yaw } from './geometry.js'
import { RiderPose, THIGH as thigh, SHIN as shin, HUMERUS, FOREARM } from './pose.js'
import { BB, FRONT, REAR, SIGNS, buildBike, buildPedals, buildWheel } from './bicycle.js'

const bib = 0x18202d, seam = 0x2d3749, white = 0xf6faff, black = 0x11151e
const helmet = 0x1f2733
// Valeurs par défaut des pièces que le peloton ne précise pas.
const BASE = { bib, shoes: white, shell: black }

export const PLAYER_KIT = { jersey: 0xddff19, stripe: 0x17222f, skin: 0xd6956a, helmet }

function buildHead(b, kit, detail) {
  const { skin } = kit
  const head = [0, 0, 0]
  b.loft([0, -.119, -.044], [0, .061, .001], [
    [0, .045, .046], [.25, .073, .067], [.54, .086, .088], [1, .068, .063],
  ], skin, 12)
  b.oval(head, [0.087, 0.118, 0.099], skin, 12, 8)
  b.oval(add(head, [0, 0.028, 0.026]), [0.089, 0.093, 0.083], 0x382c29, 12)
  b.oval(add(head, [0, 0.014, -0.059]), [0.095, 0.036, 0.056], 0x162940, 12)
  b.oval(add(head, [0, -0.02, -0.097]), [0.017, 0.026, 0.022], skin, 8)
  for (const s of SIGNS) {
    b.oval(add(head, [s * 0.087, -0.01, 0.005]), [0.013, 0.029, 0.021], skin, 7)
    b.tube(add(head, [s * 0.09, 0.03, 0.04]), add(head, [s * 0.066, -0.094, -0.02]), 0.005, black)
  }
  if (detail) {
    b.tube([-.026, -.048, -.099], [.026, -.048, -.099], .0038, 0x8c493c, 6)
    b.oval([0, -.083, -.064], [.042, .03, .034], skin, 8, 5)
    for (const s of SIGNS) b.tube([s * .014, .05, -.097], [s * .062, .046, -.08], .005, 0x2a1d19, 5)
    for (const sign of SIGNS) {
      b.tube([.091*sign, .019, -.043], [.092*sign, .009, .034], .005, kit.jersey, 6)
      b.oval([sign*.046, .016, -.095], [.04, .023, .017], 0x26718a, 8)
    }
  }
  const cap = add(head, [0, 0.067, 0.019])
  b.oval(cap, [0.108, 0.085, 0.151], kit.shell, 14)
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
  const { jersey, stripe, skin, bib } = kit
  const torso = [0, 0.028, -0.014], neck = [0, 0.374, -0.476]
  b.tube([0, .316, -.42], [0, .454, -.562], .073, skin, 12, .057)
  b.loft(torso, neck, [
    [0.007, 0.156, 0.117, bib], [0.081, 0.163, 0.14, seam], [0.095, 0.159, 0.138, tint(jersey, 0.55)],
    [0.13, .155, .138], [.22, .146, .129], [.29, .145, .126], [.42, .15, .12],
    [.60, .176, .136], [.75, .199, .139], [.83, .206, .134], [.91, .195, .115],
    [0.96, 0.179, 0.094], [1.035, 0.074, 0.07],
  ], jersey, detail ? 28 : 12)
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
    // Coutures obliques et empiècements sous les épaules.
    for (const s of SIGNS) {
      const strip = (x, t, z) => back(s * x, t, z)
      for (let k = 0; k < 2; k++) {
        const d = k * .023
        b.quad(strip(.115, .49 + d, .093), strip(.135, .48 + d, .075),
          strip(.187, .79 + d, .045), strip(.172, .79 + d, .076), tint(jersey, .59 + .14 * k))
      }
    }
    for (const dir of SIGNS) {
      const v = (s, t) => back(dir * s, t, .142 - s * s * 1.53)
      b.quad(v(0, 0.513), v(0.021, 0.513), v(0.084, 0.742), v(0.047, 0.742), stripe)
    }
    // Dossard épinglé et son numéro.
    const plate = (x, t, lift = 0) => back(x, t, .145 + lift - x * x * 1.6)
    const patch = (x, t, w, h, c, lift) => b.quad(plate(x - w, t, lift), plate(x + w, t, lift),
      plate(x + w, t + h, lift), plate(x - w, t + h, lift), c)
    patch(-.04, .36, .04, .14, white, 0)
    patch(.04, .36, .04, .14, white, 0)
    patch(-.045, .385, .007, .09, black, .003)
    for (const t of [.385, .425, .465]) patch(.025, t, .028, .012, black, .003)
    patch(.047, .385, .007, .09, black, .003)

    b.quad(back(0.058, 0.584, 0.141), back(0.086, 0.584, 0.141),
      back(0.126, 0.74, 0.127), back(0.099, 0.74, 0.131), stripe)
  }
}

function buildArm(b, kit, detail, sign) {
  const { skin, jersey, stripe } = kit
  const sides = detail ? 14 : 8
  const origin = [0, 0, 0]
  b.joint = sign < 0 ? 12 : 15
  b.oval(origin, [.071, .079, .077], jersey, sides)
  b.loft(origin, [0, HUMERUS, 0], [
    [0, .071, .078], [.17, .071, .076], [.4, .061, .066], [.53, .058, .061],
    [.534, .058, .061, stripe], [.609, .056, .059, stripe],
    [.613, .056, .059], [.671, .055, .058], [.674, .051, .054, tint(skin,.7)],
    [.74, .049, .053, skin], [.94, .039, .041, skin], [1, .038, .04, skin],
  ], jersey, sides)
  b.joint++
  b.oval(origin, [.039, .042, .042], skin, sides, 5)
  b.loft(origin, [0, FOREARM, 0], [
    [0, .038], [.147, .045, .046], [.29, .042, .044], [.49, .034, .038],
    [.72, .024, .031], [.8, .024, .027], [.92, .026, .026], [1, .028],
  ], skin, sides)
  if (detail && sign < 0) {
    b.tube([0,.222,0], [0,.246,0], .033, black, 12)
    b.oval([-.028,.235,0], [.008,.018,.018], 0x466176, 12)
  }
  b.joint++
  b.oval(origin, [.036, .037, .054], black, 10)
  b.oval([-.025 * sign, -.016, -.013], [.019,.013,.028], skin, 7)
  if (detail) {
    for (let i = 0; i < 4; i++) {
      b.oval([sign * .013,-.024,-.033 + i*.019], [.021,.014,.0095], tint(skin,.82), 7, 4)
    }
    b.tube([sign * .026,.021,-.021], [sign * .024,.022,.015], .004, jersey, 6)
  }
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
  b.loft([0,-.074,.003], [0,.116,.007], [
    [0,.107,.079], [.15,.14,.123], [.36,.161,.14], [.6,.164,.136],
    [.83,.157,.109], [1,.139,.071],
  ], bib, detail ? 22 : 12)
  if (!detail) return
  for (const sign of SIGNS) {
    b.oval([sign*.068, -.009, .035], [.09,.087,.105], bib, 14, 8)
    b.tube([sign*.131,.061,.092], [sign*.08,.085,.118], .003, seam, 6)
    b.tube([sign*.13,.018,.122], [sign*.101,.024,.151], .003, tint(kit.jersey,.77), 6)
  }
}

function buildLeg(b, kind, kit, detail) {
  const { skin, jersey, bib, shoes } = kit
  const origin = [0, 0, 0]
  if (kind === 'thigh') {
    b.loft(origin, [0, thigh, 0], [
      [-.09, .071, .078], [.06, .089, .111], [.2, .088, .111], [.31, .083, .102],
      [0.556, 0.072, 0.083], [0.57, 0.071, 0.082, tint(bib, 1.6)], [0.652, 0.069, 0.076, tint(bib, 1.6)],
      [0.67, 0.069, 0.074, bib], [0.676, 0.066, 0.071, skin], [.757, .062, .069, tint(skin, .85)], [.84, .052, .061, skin],
      [0.95, 0.048, 0.054, skin], [1.035, 0.039, 0.04, skin],
    ], bib, detail ? 14 : 9)
    if (detail) {
      for (const s of SIGNS) b.oval([s * .028, thigh * .79, -.025], [.031, .075, .033], skin, 8, 6)
    }
  } else if (kind === 'shin') {
    if (detail) {
      for (const s of SIGNS) b.oval([s * .017, shin * .27, .032], [.028, .088, .031], skin, 8, 6)
    }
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
  const b = new Batch({ skin: true })
  kit = { ...BASE, ...kit }
  const trim = kit.trim ?? kit.jersey
  b.joint = 0
  buildBike(b, detail, trim, kit.frame)
  b.joint = 1
  buildWheel(b, detail, trim)
  b.joint = 2
  buildWheel(b, detail, trim)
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
  b.joint = 11
  buildHead(b, kit, detail)
  for (const sign of SIGNS) buildArm(b, kit, detail, sign)
  b.joint = 18
  if (detail) buildBottle(b, kit)
  b.joint = 19
  buildPelvis(b, detail, kit)
  const geometry = b.geometry()
  geometry.setAttribute('rough', new Float32BufferAttribute(roughness(b), 1))
  return geometry
}

// Carbone et métal brillants, pneus et tissus mats, visière presque lisse.
function roughness(b) {
  return Array.from({ length: b.vertices.length / 3 }, (_, v) => {
    const bone = b.bones[v * 4]
    const [r, g, blue] = b.colors.slice(v * 3, v * 3 + 3)
    const light = 0.21 * r + 0.72 * g + 0.07 * blue
    if (bone < 4 || bone === 18) return light < 0.008 ? 0.92 : 0.32
    if (bone === 11 && blue > r * 4) return 0.12
    if (bone === 11 && light < 0.03) return 0.3
    if (bone === 7 || bone === 10) return 0.38
    return r > g * 1.3 && g > blue ? 0.58 : 0.84
  })
}

export class Cyclist {
  constructor(kit = PLAYER_KIT, detail = true) {
    this.root = new Group()
    const bones = Array.from({ length: 20 }, () => new Bone())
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
    this.pose = new RiderPose(bones, detail)
    this.lean = 0
  }

  update(rider, dt, time = 0) {
    const { road, crank, wheel, speed } = rider
    this.root.position.set(road.x, road.y + 0.009, road.z)
    this.root.rotation.set(Math.atan(road.grade / 100), yaw(road), 0, 'YXZ')
    const steer = Math.atan2(rider.sideSpeed ?? 0, Math.max(speed, 4))
    this.root.rotation.y -= steer
    const angle = Math.atan(speed ** 2 * road.curve / 9.81) + 0.36 * steer
    this.lean = damp(this.lean, clamp(angle, -0.38, 0.38), 5, dt)
    this.mesh.rotation.z = -this.lean + this.pose.update(rider, dt, time, this.lean)
    for (const bone of this.wheels) bone.rotation.x = -wheel
    this.crank.rotation.x = -this.pose.crank
  }

  dispose() {
    this.mesh.skeleton.dispose()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
