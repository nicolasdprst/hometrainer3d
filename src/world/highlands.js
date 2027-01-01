import { country, mountain } from './palettes.js'
import { nearGate } from '../simulation/segments.js'
import { TAU, clamp, mix } from '../math.js'
import { point, up, tint } from './geometry.js'
import { rail, reflector, chevron } from './road.js'
import { around, pick, clump, grasses, boulder, shrub, mound } from './vegetation.js'
import { keepClear } from './crowd.js'
import { house } from './architecture.js'

const BANDS = { alpine: [4.46, 5.86, 8, 13, 21, 28, 35, 42], forest: [4.46, 6.5, 11, 19, 31, 43, 53] }
const { autumn } = country
const { green, rock } = mountain

function fir(b, rand, p, h, snow) {
  b.anchor(p, h * .38)
  const trunk = b.count
  const shade = pick(green, rand)
  b.tube(up(p, -h * 0.39), up(p, h * 0.73), h * 0.023, 0x543b32, 6, h * 0.008)
  b.mark(trunk, 3)
  const start = b.count
  for (let i = 0; i < 4; i++) {
    b.tier = i === 1 ? 1 : 0
    const y = h * (0.13 + i * 0.16)
    const w = h * (0.193 - 0.026 * i)
    b.loft(up(p, y), up(p, y + h * 0.39), [
      [0, w * 0.64, w * 0.64, tint(shade, 0.44)], [0.09, w, w, shade],
      [0.31, w * 0.81, w * 0.81, snow ? 0xbed0db : tint(shade, 1.17)],
      [1, 0.012, 0.012, snow ? 0xffffff : tint(shade, 1.5)],
    ], shade, 7, { noise: () => 0.77 + rand() * 0.44, twist: i })
  }
  b.tier = 0
  b.leaves(start, p[1], h, snow ? 66 : 151)
}

function maple(b, rand, p, h, detailed) {
  b.anchor(p, h * .34)
  const crown = up(p, h * 0.76)
  const tone = pick(autumn, rand)
  const trunk = pick([0x523b2e, 0x654332, 0x654334, 0x978779], rand)
  const start = b.count
  b.tube(up(p, -h * 0.31), crown, h * 0.025, trunk, 7, h * 0.009)
  b.mark(start, 3)
  const n = detailed ? 6 : 3
  for (let i = 0; i < n; i++) {
    b.tier = i === 0 ? 0 : (i % 2 ? 1 : 2)
    const tip = around(crown, TAU * i / n, h * (0.11 + 0.12 * rand()), h * (rand() * 0.26 - 0.18))
    const lobe = b.tier
    b.tier = 2
    b.tube(up(p, h * (0.32 + rand() * 0.16)), tip, h * 0.014, trunk, 5, h * 0.004)
    b.tier = lobe
    const size = h * (0.135 + rand() * 0.112)
    clump(b, rand, tip, size, size * 1.17, size, tint(tone, 0.7 + 0.42 * rand()), 6, 0.57)
  }
  b.tier = 0
  clump(b, rand, up(crown, h * 0.103), h * 0.23, h * 0.26, h * 0.22, tint(tone, 1.22), 7, 0.57)
}

function slope(route, s, p, side, w, alpine) {
  const u = s * TAU / route.length
  const d = w - 4.46
  const ripple = Math.sin(329 * u) * 0.47 + Math.cos(115 * u) * 0.64 + Math.sin(36 * u)
  const rough = ripple * Math.min(1, d * 0.14)
  if (alpine) {
    const inside = side === 1
    const steep = 0.62 + 0.32 * Math.cos(u * 13) + 0.28 * Math.sin(u * 8)
    return -0.07 + rough + d * (inside ? steep : -0.82)
  }
  const shore = side < 0 ? clamp((330 - p.y) / 9, 0, 1) : 0
  const hill = 0.195 + 0.137 * Math.sin(u * 22 + side)
  // Rabattre le bord éloigné de la berge sous le plan du lac. Sans ce
  // raccord on voit le bord vertical du terrain en arrivant de l'autre rive.
  const taper = side < 0 ? clamp((w - 31) / 22, 0, 1) : 0
  const height = -0.07 + rough * 0.52 + d * mix(hill, -0.53, shore * shore * (3 - 2 * shore))
  return mix(height, Math.min(height, 313 - p.y), taper * taper)
}

export function lakeShore(route, s, level) {
  const p = route.at(s)
  let a = BANDS.forest[0], y = p.y + slope(route, s, p, -1, a, false)
  for (let i = 1; i < BANDS.forest.length; i++) {
    const b = BANDS.forest[i]
    const next = p.y + slope(route, s, p, -1, b, false)
    if (next <= level) return point(p, -mix(a, b, (y-level)/(y-next)), level - p.y)
    a = b
    y = next
  }
  return null
}

export function highlandBanks(route, s) {
  const p = route.at(s)
  const row = side => BANDS[route.id].map(w => point(p,side*w,slope(route,s,p,side,w,route.id==='alpine')))
  return { [-1]: row(-1), 1: row(1) }
}

export function highlandGround(route, s, side, w) {
  const p = route.at(s), alpine = route.id === 'alpine'
  const bands = BANDS[alpine ? 'alpine' : 'forest']
  let i = 0
  while (i < bands.length - 2 && bands[i + 1] < w) i++
  return mix(slope(route, s, p, side, bands[i], alpine), slope(route, s, p, side, bands[i + 1], alpine),
    (w - bands[i]) / (bands[i + 1] - bands[i]))
}

export function highlandSector({ route, from, to, index, rand, nature, solid, high }) {
  const alpine = route.id === 'alpine'
  const step = (to - from) / 18
  const bands = BANDS[alpine ? 'alpine' : 'forest']
  const at = (p, s, side, w, lift = 0) => point(p, w * side, slope(route, s, p, side, w, alpine) + lift)
  const snow = route.at(from).y > 1790
  for (const side of [-1, 1]) {
    const cabin = index % 12 === 3 && side === 1 && !snow
    for (let i = 0; i < 18; i++) {
      const s = from + step * i
      const p = route.at(s), q = route.at(s + step)
      const lakeside = !alpine && side < 0 && p.y < 327
      for (let j = 0; j < bands.length - 1; j++) {
        const w = bands[j], z = bands[j + 1]
        const base = alpine ? (snow ? (j > 1 ? 0xe7f0f9 : 0xb9c2c7) : j > 1 && side > 0 ? 0x9593a0 : 0x93af56)
          : j < 1 ? 0xb38a51 : 0x7d9046
        nature.ground(at(p, s, side, w), at(q, s + step, side, w),
          at(q, s + step, side, z), at(p, s, side, z), tint(base, 0.82 + rand() * 0.26), base)
      }
      if ((alpine && side < 0) || lakeside) rail(solid, p, q, side, !alpine)
      const race = nearGate(route,s,26)
      if (!race && i % 6 === 0 && (side === 1 || !alpine)) reflector(solid, p, side, snow ? 1.34 : 0.91)
      if (!race && i % 4 === 1 && Math.abs(p.curve) > 0.009 && side === -Math.sign(p.curve)) chevron(solid, p, side)
      const radius = alpine && side > 0 ? 0.89 + rand() * 3.65 : 0.24 + rand() * 1.03
      const w = 5.18 + radius * 1.67
      const busy = race || keepClear(route, s)
      if (!busy) boulder(nature, rand, at(p, s, side, w), radius, pick(rock, rand), alpine ? 1.1 + rand() : 0.62)
      if (snow && !busy) {
        const size = 0.63 + 1.19 * rand()
        mound(nature, rand, at(p, s, side, 5.73, -0.32), size, size * 0.63, size * 1.38, 0xe6f1ff)
      } else if (!snow) {
        for (let k = 0; k < (high ? 5 : 2); k++) {
          const dist = s + rand() * step
          const row = route.at(dist)
          const base = at(row, dist, side, 4.51 + rand() * 0.9)
          grasses(nature, rand, base, 0.16 + rand() * 0.44, pick([0x98ad53, 0xc3b14b, 0xb9c578], rand))
          if (!alpine) {
            const leaf = point(row, side * (2.66 + rand() * 1.17), 0.019)
            const a = rand() * 6
            nature.tier = 2
            nature.triangle(leaf, around(leaf, a, 0.13, 0.007), around(leaf, a + 1, 0.11, 0.011), pick(autumn, rand))
            nature.tier = 0
          }
        }
        if (!alpine && !lakeside && !busy && rand() < 0.68) shrub(nature, rand, at(p, s, side, 5.4), rand() + 0.42, false, false)
      }
    }
    const trees = alpine ? (snow ? 4 : 15) : (high ? 54 : 31)
    for (let i = 0; i < trees; i++) {
      const s = mix(from, to, rand())
      const p = route.at(s)
      if ((!alpine && side < 0 && p.y < 327) || (cabin && Math.abs(s - (from + to) / 2) < 6.1)) continue
      const w = 5.83 + rand() ** 1.64 * (alpine ? 31 : side > 0 ? 42 : 27)
      if (w < 10 && (keepClear(route, s) || nearGate(route,s,26))) continue
      const foot = at(p, s, side, w, -0.36)
      const h = alpine ? (snow ? 3.1 : 7.6) + rand() * 5 : 8.45 + rand() * 8.63
      if (alpine || rand() < 0.31) fir(nature, rand, foot, h, snow)
      else maple(nature, rand, foot, h, w < 13 && high)
    }
    if (cabin) {
      const mid = (from + to) / 2, p = route.at(mid)
      nature.anchor(at(p, mid, 1, 11), 7)
      house(solid, rand, p, 11, slope(route, mid, p, 1, 11, alpine) + 0.17, 'chalet')
    }
  }
}
