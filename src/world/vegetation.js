import { coast } from './palettes.js'
import { TAU } from '../math.js'
import { add, lerp, mul, tint, up } from './geometry.js'

export const pick = (list, rand) => list[Math.floor(rand() * list.length)]
export const around = (p, angle, r, h) => [p[0] + r * Math.cos(angle), p[1] + h, p[2] + r * Math.sin(angle)]

// Même volume pour les congères et les bouquets de feuilles. Seuls
// les bouquets reçoivent la transmission lumineuse et le vent.
export function mound(b, rand, p, w, h, d, shade, sides = 6, jagged = 0.27) {
  b.loft(up(p, -h), up(p, h), [
    [0, w * 0.45, d * 0.48, tint(shade, 0.38)],
    [0.39, w, d, tint(shade, 0.79)],
    [0.82, w * 0.77, d * 0.75, shade, w * (rand() - 0.5) * 0.48],
    [1, w * 0.19, d * 0.23, tint(shade, 1.17)],
  ], shade, sides, { noise: () => (1 - 0.5 * jagged) + rand() * jagged, twist: rand() })
}

export function clump(b, rand, p, w, h, d, shade, sides, jagged) {
  const start = b.count
  mound(b, rand, p, w, h, d, shade, sides, jagged)
  b.leaves(start, p[1] - h, 2*h, Math.min(160, 45*h))
}

export function stonePine(b, rand, p, height, detailed) {
  const h = height, lean = (rand() - 0.5) * h * 0.25
  b.anchor(p, h * .42)
  const trunk = b.count
  const root = up(p, -h * 0.42)
  const fork = add(p, [lean * 0.45, h * 0.49, 0])
  const crown = add(p, [lean, h * 0.84, 0])
  const wood = pick([0x74503a, 0x7d5743, 0x705048], rand)
  const green = pick(coast.pine, rand)
  b.tube(root, fork, h * 0.035, wood, 7, h * 0.021)
  b.tube(fork, crown, h * 0.022, wood, 5, h * 0.014)
  b.mark(trunk, 3)
  const baseTier = b.tier
  const count = detailed ? 8 : 4
  const turn = rand() * Math.PI
  for (let i = 0; i < count; i++) {
    b.tier = Math.max(baseTier, detailed && i % 2 ? 1 : 0)
    const t = TAU * i / count + turn
    const radius = h * (0.214 + rand() * 0.126)
    const outer = around(crown, t, radius, h * (rand() * 0.16 - 0.19))
    const branch = up(lerp(fork, outer, 0.7), -0.058 * h)
    const size = h * (0.139 + rand() * 0.113)
    b.tube(up(fork, (rand() - 0.4) * h * 0.19), branch, h * 0.016, wood, 5, h * 0.01)
    b.tube(branch, outer, h * 0.01, wood, 4, h * 0.005)
    clump(b, rand, outer, size, size * 0.59, size, tint(green, 0.66 + rand() * 0.45), detailed ? 7 : 5, 0.53)
    if (detailed) {
      b.tier = 2
      const foliage = around(outer, t + 0.8, size * 0.62, size * 0.28)
      clump(b, rand, foliage, size * 0.69, size * 0.42, size * 0.73, tint(green, 1.19), 6, 0.48)
    }
  }
  b.tier = baseTier
  clump(b, rand, crown, 0.305 * h, 0.16 * h, 0.32 * h, tint(green, 1.21), 9, 0.43)
}

export function cypress(b, rand, p, h) {
  b.anchor(p, h * .26)
  const trunk = b.count
  const wood = 0x634731
  const color = pick(coast.cypress, rand)
  b.tube(up(p, -2.91), up(p, 0.23 * h), 0.018 * h, wood, 5)
  b.mark(trunk, 3)
  const start = b.count
  const w = h * (0.055 + rand() * 0.055)
  b.loft(p, up(p, h), [[0.106, w * 0.43, w * 0.5, tint(color, 0.61)], [0.22, w],
    [0.51, w * 0.92], [0.753, w * 0.63], [0.929, w * 0.29, w * 0.38, tint(color, 1.45)],
    [1, 0.022]], color, 8, { noise: () => 0.78 + rand() * 0.41 })
  b.leaves(start, p[1], h, 190)
}

export function shrub(b, rand, p, radius, bloom, detail) {
  const color = pick(coast.shrub, rand)
  const h = radius * (0.54 + rand() * 0.62)
  clump(b, rand, up(p, h * 0.37), radius, h * 0.63, radius, color, 6, 0.55)
  const baseTier = b.tier
  b.tier = Math.max(baseTier, 1)
  if (detail) {
    for (let i = 0; i < 3; i++) {
      const base = around(p, i * 2.094, radius * 0.64, h * 0.36)
      const size = radius * (0.29 + rand() * 0.54)
      clump(b, rand, base, size, size * 0.9, size, tint(color, 0.71 + rand() * 0.55), 5, 0.56)
    }
  }
  if (bloom) {
    b.tier = 2
    const petals = pick([0xf04b78, 0xe03577, 0xff7782, 0xfff9ec, 0xf6be43], rand)
    const n = detail ? 19 : 6
    for (let i = 0; i < n; i++) {
      const t = rand() * 0.85
      const center = around(p, rand() * TAU, radius * 0.88 * Math.sqrt(1 - t * t), h * (0.42 + t * 0.654))
      const size = radius * (0.05 + rand() * 0.098)
      b.tube(lerp(up(p, h * 0.26), center, 0.63), center, radius * 0.052, color, 3)
      b.loft(up(center, -size), up(center, size),
        [[0, 0.01], [0.57, size * 1.3, size], [1, 0.025, 0.025, tint(petals, 1.35)]], petals, 4)
    }
  }
  b.tier = baseTier
}

export function grasses(b, rand, p, tall, shade, n = 7) {
  const tier = b.tier
  b.tier = 2
  const start = b.count
  const base = tint(shade, 0.43)
  for (let i = 0; i < n; i++) {
    const t = rand() * TAU
    const root = around(p, t, rand() * tall * 0.63, -0.055)
    const top = around(root, t, rand() * 0.65 * tall, tall * (0.46 + rand() * 0.67))
    const q = b.vertex(around(root, t + 1.6, tall * 0.11, 0), base)
    b.vertex(around(root, t - 1.6, tall * 0.11, 0), base)
    b.vertex(top, shade)
    b.indices.push(q, q + 1, q + 2)
  }
  b.leaves(start, p[1], tall, Math.min(196, 159*tall))
  b.tier = tier
}

export function boulder(b, rand, p, size, shade, aspect = 0.72) {
  const tier = b.tier
  b.tier = Math.max(tier, size < 0.38 ? 2 : size < 1.33 ? 1 : 0)
  const start = b.count
  if (size > 1) b.anchor(p, size * 1.55)
  const width = size * (0.57 + rand() * 0.69)
  const height = size * aspect
  const depth = size * (0.67 + rand() * 0.71)
  b.loft(up(p, -height * 1.42), up(p, height), [
    [0, width * 0.95, depth, tint(shade, 0.62)], [0.57, width, depth],
    [0.8, width * 0.67, depth * 0.87, tint(shade, 1.02), width * 0.12],
    [1, width * 0.4, depth * 0.46, tint(shade, 1.35)],
  ], shade, 6, { noise: () => 0.66 + rand() * 0.61, twist: 0.18 + rand() * 0.37 })
  b.mark(start, 2)
  b.tier = tier
}
