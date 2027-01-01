import { coast, mountain } from './palettes.js'
import { add, tint, up, yaw, point } from './geometry.js'
import { pick } from './vegetation.js'

// Repère local d'une façade, avec l'axe X tourné vers la chaussée.
export function house(b, rand, p, lateral, y, style = 'villa') {
  const cabin = style === 'chalet'
  const angle = yaw(p)
  const side = Math.sign(lateral)
  const at = (out, along, h) => point(p, lateral - side * out, y + h, along)
  const paint = cabin ? mountain : coast
  const wall = pick(paint.wall, rand)
  const roof = pick(paint.roof, rand)
  const shutter = pick(coast.shutter, rand)
  const width = 6 + rand() * 3.8, depth = 5 + rand() * 3
  const floors = 1 + Math.round(rand() * 1.4)
  const h = 2.85 * floors + 0.39
  const hw = width / 2, hd = depth / 2
  b.box(at(0, 0, -2.96), depth + 1.65, 6, width + 1.12, cabin ? 0x9a8f84 : 0xc1ac92, angle, 0x897464)
  b.box(at(0, 0, h / 2), depth, h, width, wall, angle, tint(wall, 0.68))
  const peak = h + (cabin ? 2.36 : 1.29)
  for (const dir of [-1, 1]) {
    const d = dir * (hd + (cabin ? 0.91 : 0.4))
    const w = hw + (cabin ? 0.86 : 0.38)
    b.quad(at(d, -w, h - 0.07), at(d, w, h - 0.07), at(0, w, peak), at(0, -w, peak), roof, tint(roof, 1.17))
    b.box(at(d, 0, h - 0.15), 0.13, 0.18, w * 2, tint(roof, 0.49), angle)
    b.triangle(at(hd, hw * dir, h), at(-hd, hw * dir, h), at(0, hw * dir, peak), wall)
    b.box(at(0, hw * dir, h + 0.43), 0.58, 0.64, 0.1, 0x254058, angle)
    for (let floor = 0; floor < floors; floor++) {
      for (let i = -1; i <= 1; i += 2) {
        b.box(at(i * hd * 0.54, dir * hw, floor * 2.85 + 1.57), 0.83, 1.3, 0.079, 0x314453, angle)
      }
    }
  }
  b.box(at(-hd * 0.43, -hw * 0.54, peak - 0.22), 0.55, 1.85, 0.58, wall, angle)
  b.box(at(-hd * 0.43, -hw * 0.54, peak + 0.7), 0.68, 0.15, 0.72, roof, angle)
  for (let floor = 0; floor < floors; floor++) {
    for (let i = -1; i <= 1; i++) {
      const door = floor === 0 && i === 0
      const x = door ? 1.13 : 0.93
      const row = floor * 2.85 + (door ? 1.13 : 1.58)
      const z = i * width * 0.315
      b.box(at(hd, z, row), 0.11, door ? 2.27 : 1.42, x, door ? 0x59423d : 0x224055, angle)
      if (!door) {
        b.box(at(hd + 0.08, z, row - 0.76), 0.23, 0.13, 1.13, 0xefe4ca, angle)
        for (const dir of [-1, 1]) {
          b.box(at(hd + 0.043, z + dir * 0.745, row), 0.077, 1.44, 0.454, shutter, angle)
        }
      }
    }
    if (floor && (cabin || rand() < 0.4)) {
      b.box(at(hd + 0.63, 0, 3.02), 1.31, 0.17, width * 0.86, 0xcdb797, angle)
      b.box(at(hd + 1.21, 0, 3.94), 0.089, 0.092, width * 0.86, shutter, angle)
      for (let i = -8; i <= 8; i++) {
        b.box(at(hd + 1.21, width * 0.053 * i, 3.52), 0.064, 0.87, cabin ? 0.279 : 0.066, shutter, angle)
      }
    }
  }
}

export function sailboat(b, p, scale, angle) {
  const at = (x, y, z) => add(p, [scale * (x * Math.cos(angle) - z * Math.sin(angle)),
    y * scale, scale * (x * Math.sin(angle) + z * Math.cos(angle))])
  b.loft(at(-3.1, 0.32, 0), at(3.55, 0.44, 0), [
    [0, 0.31, 0.62], [0.41, 0.49, 1.09], [0.8, 0.38, 0.76], [1, 0.28, 0.01],
  ], 0xf9f8e9, 6)
  b.tube(at(0, 0.61, 0), at(0, 8.53, 0), scale * 0.037, 0x4f7080, 5)
  b.triangle(at(-2.87, 1.25, 0), at(-0.09, 1.27, 0), at(-0.09, 8.39, 0), 0xfffcf3)
  b.triangle(at(2.94, 0.94, 0), at(0.13, 1.27, 0), at(0.13, 7.07, 0), 0xe9eff5)
  b.triangle(at(0, 8.46, 0), at(-1.14, 8.24, 0), at(0, 8.03, 0), 0xff6a44)
}

export function lighthouse(b, p, scale = 1) {
  const v = h => up(p, h * scale)
  const red = 0xe15139, white = 0xfff6df
  b.tube(v(-2), v(0.8), 3.7 * scale, 0xb9a997, 12, 3.25 * scale)
  b.loft(v(0), v(12.1), [
    [0, 2.6 * scale], [0.29, 2.18 * scale], [0.291, 2.18 * scale, 2.18 * scale, red],
    [0.51, 1.93 * scale, 1.93 * scale, red], [0.511, 1.93 * scale],
    [0.78, 1.7 * scale], [0.781, 1.7 * scale, 1.7 * scale, red],
    [1, 1.43 * scale, 1.43 * scale, red],
  ], white, 16)
  b.tube(v(11.57), v(12.27), 1.58 * scale, white, 16, 2.16 * scale)
  b.tube(v(12.27), v(14.03), 1.14 * scale, 0x435768, 10)
  b.tube(v(14.03), v(15.7), 1.57 * scale, red, 12, 0.19 * scale)
  b.tube(v(15.66), v(16.41), 0.055 * scale, 0x516374, 5)
}

export function watchtower(b, p, scale = 1) {
  const v = h => up(p, h * scale)
  const stone = 0xcbb69b, trim = 0xa99276, roof = 0xb85838
  b.tube(v(-1.5), v(0.6), 3.1 * scale, 0x9e8b75, 10, 2.8 * scale)
  b.loft(v(0.4), v(9.2), [
    [0, 2.5 * scale], [0.75, 2.05 * scale], [0.76, 2.28 * scale, 2.28 * scale, trim], [1, 2.32 * scale, 2.32 * scale, trim],
  ], stone, 12)
  b.tube(v(9.2), v(10.1), 2.35 * scale, trim, 12, 2.2 * scale)
  b.tube(v(10.0), v(11.6), 2.4 * scale, roof, 12, 0.25 * scale)
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3
    b.box(add(p, [Math.cos(a) * 2.25 * scale, 9.7 * scale, Math.sin(a) * 2.25 * scale]),
      0.55 * scale, 0.75 * scale, 0.55 * scale, stone, a)
  }
}

export function belvedere(b, p, side, lateral, y) {
  const angle = yaw(p)
  const at = (across, h, along) => point(p, side * (lateral + across), y + h, along)
  const stone = 0xe7dac4, trim = 0xc9b698, dome = 0xc46440
  b.box(at(1.6, -1.6, 0), 4.6, 3.2, 6.2, trim, angle)
  b.box(at(1.6, 0.08, 0), 4.8, 0.22, 6.4, stone, angle)
  for (const z of [-2.4, 2.4]) {
    for (const x of [0.2, 2.8]) {
      b.tube(at(x, 0.15, z), at(x, 3.25, z), 0.14, stone, 6)
    }
  }
  b.box(at(1.5, 3.35, 0), 3.4, 0.2, 5.6, stone, angle)
  b.tube(at(1.5, 3.45, 0), at(1.5, 4.75, 0), 2.1, dome, 10, 0.25)
  for (let i = -2; i <= 2; i++) {
    b.box(at(3.75, 0.55, i * 1.15), 0.12, 0.9, 0.14, stone, angle)
  }
  b.box(at(3.75, 1.02, 0), 0.2, 0.12, 5.8, stone, angle)
}

export function romanArch(b, p, lateral, y) {
  const angle = yaw(p)
  const at = (across, h, along) => point(p, lateral + across, y + h, along)
  const stone = 0xd7c19e, dark = 0xa99276
  for (const z of [-3.2, 3.2]) {
    b.box(at(0, 3.2, z), 1.8, 6.4, 1.6, stone, angle)
    b.box(at(0, 6.3, z), 2.05, 0.35, 1.85, dark, angle)
  }
  b.box(at(0, 7.1, 0), 1.85, 1.4, 8.6, stone, angle)
  b.box(at(0, 7.95, 0), 2.1, 0.38, 9.0, dark, angle)
  b.box(at(0, 6.65, 0), 1.95, 0.9, 0.9, 0xe8d7b9, angle)
}

export function palmTree(b, rand, p, h = 7) {
  const trunk = 0x8e6b4d, leaf = pick([0x4c7c38, 0x5c8c41, 0x3e6b31], rand)
  const leanX = (rand() - 0.5) * 1.2, leanZ = (rand() - 0.5) * 1.2
  const top = [p[0] + leanX, p[1] + h, p[2] + leanZ]
  b.tube(p, [p[0] + leanX * 0.35, p[1] + h * 0.5, p[2] + leanZ * 0.35], 0.26, trunk, 6, 0.19)
  b.tube([p[0] + leanX * 0.35, p[1] + h * 0.5, p[2] + leanZ * 0.35], top, 0.19, trunk, 6, 0.13)
  const start = b.count
  const fronds = 7
  for (let i = 0; i < fronds; i++) {
    const a = (i / fronds) * Math.PI * 2 + rand() * 0.35
    const len = 1.9 + rand() * 0.7
    const tip = [top[0] + Math.cos(a) * len, top[1] - 0.35 - rand() * 0.45, top[2] + Math.sin(a) * len]
    const mid = [top[0] + Math.cos(a) * len * 0.52, top[1] + 0.45, top[2] + Math.sin(a) * len * 0.52]
    b.tube(top, mid, 0.08, leaf, 4, 0.18)
    b.tube(mid, tip, 0.16, leaf, 4, 0.03)
  }
  b.leaves(start, top[1] - 1, 1.6, 166)
}

// Dans les lots d'architecture, le signe du bleu indique la lumière
// précalculée des luminaires et des parois protégées du soleil.
export function paintedLight(hex, intensity) {
  const col = tint(hex, intensity)
  col.b = -col.b
  return col
}

export function lampPost(b, p, side, lateral, y, tall = false) {
  const angle = yaw(p)
  const at = (out, h) => point(p, side*(lateral+out), y+h)
  const iron = tall ? 0x445661 : 0x2d4342
  const brass = 0xc49b61, glow = paintedLight(0xffdf99,1.8)
  const h = tall ? 6.4 : 4.77
  b.tube(at(0,-.57),at(0,h),.092,iron,6,.053)
  b.tube(at(0,-.35),at(0,.61),.18,iron,6,.136)
  b.tube(at(0,.61),at(0,.71),.15,brass,6)
  if (tall) {
    b.tube(at(0,h-.68),at(-1.6,h+.08),.065,iron,5)
    b.tube(at(-1.6,h+.08),at(-2.28,h+.08),.06,iron,5)
    b.box(at(-2.48,h),.88,.18,.38,iron,angle)
    b.box(at(-2.48,h-.13),.79,.084,.33,glow,angle)
    return
  }
  b.tube(at(0,h-.78),at(-.59,h-.12),.046,iron,5)
  b.box(at(-.41,h-.07),1.2,.094,.1,iron,angle)
  b.tube(at(0,h),at(0,h+.19),.111,brass,5,.018)
  b.tube(at(-.84,h-.39),at(-.84,h-.1),.385,iron,6,.061)
  b.tube(at(-.84,h-.87),at(-.84,h-.39),.148,glow,6,.285)
  b.tube(at(-.84,h-1.08),at(-.84,h-.87),.049,iron,6,.213)
}

export function pier(b, p, side, lateral, y) {
  const angle = yaw(p)
  const at = (across, h, along) => point(p, side * (lateral + across), y + h, along)
  const wood = 0x8f6b47, post = 0x4c3b2c
  b.box(at(6, 0.6, 0), 12, 0.25, 3.2, wood, angle)
  for (const x of [2, 6, 10, 11.6]) {
    for (const z of [-1.35, 1.35]) {
      b.tube(at(x, -2.5, z), at(x, 1.05, z), 0.14, post, 5)
    }
  }
}
