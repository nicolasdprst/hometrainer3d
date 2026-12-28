import { add, tint, up, yaw, point } from './geometry.js'
import { pick } from './vegetation.js'

// Repère local d'une façade, avec l'axe X tourné vers la chaussée.
export function house(b, rand, p, lateral, y, style = 'villa') {
  const cabin = style === 'chalet'
  const angle = yaw(p)
  const side = Math.sign(lateral)
  const at = (out, along, h) => point(p, lateral - side * out, y + h, along)
  const wall = pick(cabin ? [0xc6a37b, 0x805034, 0xa6643f] : [0xffe1b4, 0xfff0cc, 0xffca94, 0xfcedd2, 0xf3bd93], rand)
  const roof = pick(cabin ? [0x303743, 0x46525b, 0x63433c] : [0xc46440, 0xb54b31, 0xc85937], rand)
  const shutter = pick([0x387a78, 0x385571, 0x255547, 0x7d4533], rand)
  const width = 6 + rand() * 3.8, depth = 5 + rand() * 3
  const floors = 1 + Math.round(rand() * 1.4)
  const h = 2.85 * floors + 0.39
  const hw = width / 2, hd = depth / 2
  b.box(at(0, 0, -2.96), depth + 1.65, 6, width + 1.12, cabin ? 0x9a8f84 : 0xc1ac92, angle, 0x897464)
  b.box(at(0, 0, h / 2), depth, h, width, wall, angle, tint(wall, 0.81))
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
