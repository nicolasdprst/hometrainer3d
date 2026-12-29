import { add, lerp, up } from './geometry.js'
import { TAU } from '../math.js'
import { WHEEL_RADIUS } from '../simulation/ride.js'

export const BB = [0, 0.286, 0.073]
export const CRANK = 0.171
export const REAR = [0, WHEEL_RADIUS, 0.49]
export const FRONT = [0, WHEEL_RADIUS, -0.535]
export const GRIP = [0.202, 0.956, -0.574]
export const SIGNS = [-1, 1]

const carbon = 0x18202d, black = 0x0d111c, alloy = 0xbfc6ce
const fork = [0, 0.675, -0.438]
const headset = [0, 0.87, -0.38]
const topSeat = [0, 0.834, 0.213]
const saddle = [0, 0.967, 0.23]

function ring(batch, center, r, w, h, shade, steps) {
  const offset = batch.vertices.length / 3
  for (let i = 0; i < steps; i++) {
    const t = TAU * i / steps
    const c = Math.cos(t), s = Math.sin(t)
    for (let j = 0; j < 6; j++) {
      const a = TAU * (j + 0.5) / 6
      const length = r + h * Math.sin(a)
      const n = batch.vertex(add(center, [w * Math.cos(a), c * length, s * length]), shade)
      const m = (j === 5 ? n - 5 : n + 1)
      const row = i < steps - 1 ? 6 : -6 * (steps - 1)
      batch.indices.push(n, n + row, m + row, n, m + row, m)
    }
  }
}

export function buildWheel(b, detail, trim) {
  const center = [0, 0, 0]
  const segments = detail ? 52 : 28
  ring(b, center, WHEEL_RADIUS - 0.014, 0.016, 0.014, black, segments)
  ring(b, center, WHEEL_RADIUS - 0.055, 0.015, 0.035, 0x263344, segments)
  if (detail) {
    ring(b, center, WHEEL_RADIUS - 0.024, 0.0165, 0.0048, 0xac825b, segments)
    ring(b, center, WHEEL_RADIUS - 0.073, 0.009, 0.005, 0x101722, segments)
  }
  b.tube([-0.052, 0, 0], [0.052, 0, 0], 0.023, carbon)
  const spokes = detail ? 20 : 10
  for (let i = 0; i < spokes; i++) {
    const t = i * TAU / spokes
    b.tube([i % 2 ? 0.036 : -0.036, 0, 0], [0, 0.275 * Math.cos(t), 0.275 * Math.sin(t)],
      0.0016, carbon, 3)
  }
  for (const sign of SIGNS) {
    for (let i = 0; i < 2; i++) {
      for (let j = 0; j < 3; j++) {
        const a = i * Math.PI + j * 0.065
        const at = (da, r) => [sign * 0.01335, r * Math.cos(a + da), r * Math.sin(a + da)]
        b.quad(at(0, 0.278), at(0.038, 0.278), at(0.08, 0.305), at(0.042, 0.305),
          j === 0 ? trim : alloy)
      }
    }
  }
}

export function buildPedals(b, detail) {
  for (const sign of SIGNS) {
    const q = [sign * 0.065, sign * CRANK, 0]
    b.tube([sign * 0.065, 0, 0], q, 0.022, carbon, 7, 0.015)
    b.tube(q, add(q, [sign * 0.04, 0, 0]), 0.009, alloy)
    if (detail) {
      for (let i = 0; i < 3; i++) {
        const t = Math.PI * i / 3
        b.tube([0.053, 0, 0], [0.053, sign * 0.104 * Math.cos(t), sign * 0.104 * Math.sin(t)], 0.011, carbon, 6)
      }
    }
  }
}

function handlebar(b, sign) {
  const hood = [sign * GRIP[0], GRIP[1], GRIP[2]]
  const points = [
    [0, 0.953, -0.469], [sign * 0.165, 0.953, -0.469],
    [sign * 0.2, 0.95, -0.5], hood,
    [sign * 0.207, 0.919, -0.6], [sign * 0.207, 0.865, -0.598],
    [sign * 0.21, 0.825, -0.56], [sign * 0.212, 0.797, -0.446],
  ]
  for (let i = 1; i < points.length; i++) b.tube(points[i - 1], points[i], 0.017, carbon, 8)
  b.tube(hood, add(hood, [0, 0.047, -0.036]), 0.022, black, 8, 0.017)
  b.tube(add(hood, [0, 0.02, -0.032]), add(hood, [0, -0.089, -0.063]), 0.008, carbon, 6)
}

export function buildBike(b, detail, trim, frame = carbon) {
  // Tubes profilés : section aplatie, comme un cadre aéro.
  const aero = (a, z, w, d, w2 = w, d2 = d) => b.loft(a, z, [[0, w, d], [1, w2, d2]], frame, 8)
  aero(BB, fork, 0.027, 0.052, 0.022, 0.038)
  aero(BB, topSeat, 0.019, 0.038)
  b.tube(topSeat, saddle, 0.019, black)
  aero(topSeat, headset, 0.019, 0.025, 0.022, 0.032)
  b.tube(fork, headset, 0.036, frame)
  b.tube(headset, [0, 0.95, -0.36], 0.018, black)
  b.tube([0, 0.94, -0.36], [0, 0.954, -0.469], 0.018, carbon)
  b.tube([-0.061, ...BB.slice(1)], [0.061, ...BB.slice(1)], 0.039, black)
  b.oval([0, 0.974, 0.245], [0.078, 0.024, 0.091], black)
  b.tube([0, 0.974, 0.24], [0, 0.976, 0.075], 0.027, black, 7, 0.015)
  for (const s of SIGNS) {
    const rear = add(REAR, [0.061 * s, 0, 0])
    b.tube(rear, add(BB, [0.031 * s, 0, 0]), 0.012, frame, 7, 0.023)
    b.tube(rear, add(lerp(BB, topSeat, 0.79), [0.02 * s, 0, 0]), 0.012, frame, 7, 0.011)
    b.tube(add(FRONT, [0.049 * s, 0, 0]), add(fork, [0.014 * s, 0, 0]), 0.012, frame, 7, 0.022)
    handlebar(b, s)
  }
  b.box([0, 0.915, 0.254], 0.036, 0.046, 0.025, carbon)
  b.box([0, 0.916, 0.268], 0.027, 0.033, 0.006, 0xff3322)
  b.tube(lerp(BB, topSeat, 0.42), lerp(BB, topSeat, 0.54), 0.028, trim)
  b.tube(lerp(BB, fork, 0.65), lerp(BB, fork, 0.82), 0.037, trim)
  if (!detail) return

  // Compteur GPS, gaines, étriers et dérailleur.
  b.box([0, 0.975, -0.53], 0.052, 0.016, 0.078, black)
  b.box([0, 0.984, -0.53], 0.042, 0.003, 0.06, 0x5fd0e8)
  for (const s of SIGNS) {
    const cable = [[s * 0.2, 0.93, -0.53], [s * 0.11, 0.875, -0.575], [s * 0.025, 0.82, -0.47]]
    for (let i = 1; i < 3; i++) b.tube(cable[i - 1], cable[i], 0.0035, black, 4)
  }
  b.tube(add(REAR, [0.066, -0.02, 0]), [0.064, 0.19, 0.452], 0.013, alloy, 6, 0.008)
  b.tube([0, 0.9, 0.2], [0, 0.955, 0.19], 0.012, black, 6)

// Le bidon amovible suit la main du cycliste.
  for (const side of SIGNS) {
    b.tube([side * .032, .431, -.081], [side * .039, .538, -.161], .005, carbon)
    b.tube([side * .039, .538, -.161], [side * .012, .575, -.136], .004, trim)
  }

  // Freins à disque, cassette, chaîne et galets.
  for (const hub of [REAR, FRONT]) {
    ring(b, add(hub, [-0.037, 0, 0]), 0.071, 0.002, 0.009, 0x85909b, 24)
    b.tube(add(hub, [-0.042, 0.049, 0.04]), add(hub, [-0.042, 0.073, 0.017]), 0.015, carbon)
  }
  ring(b, add(BB, [0.053, 0, 0]), 0.099, 0.005, 0.009, carbon, 32)
  for (let i = 0; i < 8; i++) {
    b.tube(add(REAR, [0.023 + i * 0.004, 0, 0]), add(REAR, [0.025 + i * 0.004, 0, 0]),
      0.067 - 0.005 * i, i % 2 ? 0x475465 : alloy, 18)
  }
  const pulley = [0.062, 0.216, 0.462]
  b.tube(up(pulley, 0.004), add(REAR, [0.068, 0, 0]), 0.012, black)
  b.tube(pulley, add(pulley, [0.011, 0, 0]), 0.022, carbon)
  const chain = [[0.052, 0.19, 0.073], [0.056, 0.195, 0.461], [0.052, 0.326, 0.535],
    [0.052, 0.385, 0.49], [0.052, 0.391, 0.073]]
  for (let i = 1; i < chain.length; i++) b.tube(chain[i - 1], chain[i], 0.004, 0x687078, 4)
}
