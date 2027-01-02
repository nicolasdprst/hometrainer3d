import { coast } from './palettes.js'
import { nearGate } from '../simulation/segments.js'
import { clamp, mix, TAU, randomSeed } from '../math.js'
import { crossSection, inlandSector } from './inland.js'
import { lerp, point, tint } from './geometry.js'
import { chevron, parapet, rail, reflector } from './road.js'
import { biome, pennants, terrace, promenade } from './biome.js'
import { farmPlot, hillside, plantRiviera, surface } from './riviera.js'
import { keepClear } from './crowd.js'
import { boulder, clump, cypress, grasses, pick, shrub, stonePine } from './vegetation.js'
import { belvedere, house, lampPost, lighthouse, palmTree, pier, romanArch, sailboat, watchtower } from './architecture.js'

const { limestone, meadow, rock, fields, olive, ridge } = coast

function relief(route, s) {
  const phase = TAU * s / route.length
  const cliff = clamp(0.54 + 0.41 * Math.cos(phase * 11) + 0.32 * Math.sin(phase * 19), 0.12, 1)
  const inlet = Math.sin(phase * 12 - 1.45)
  return { cliff, inlet }
}

function edge(route, s) {
  const p = route.at(s)
  const { cliff, inlet } = relief(route, s)
  const phase = TAU * s / route.length
  const spread = Math.max(0, inlet)
  const rough = Math.sin(phase * 233) + 0.55 * Math.cos(phase * 516)
  const left = [
    point(p, -4.46, -0.07), point(p, -5.52 - 6.4 * spread, -0.27 - 0.14 * rough),
    point(p, -6.8 - 13 * spread, -0.68 * p.y + rough), point(p, -10.2 - 17 * spread, -p.y + 0.53),
    point(p, -12.4 - 20 * spread, -p.y - 0.54),
  ]
  // Raccorder les terrasses basses sans former de bourrelet entre les
  // maisons. Cette enveloppe est aussi utilisée par coastGround.
  const rockFace = clamp((cliff - .45) / .31, 0, 1)
  const ridge = Math.sin(phase * 108) * 2.4 + Math.sin(phase * 239) * 1.1
  const right = [
    point(p, 4.46, -0.07), point(p, 5.78, cliff * (0.28 + 0.17 * rough)),
    point(p, 9.5, mix(.31, 3.65 * cliff + rough * .45, rockFace)),
    point(p, 15, mix(.58, 8.07 * cliff + rough * .86, rockFace)),
    point(p, 27, 12.7 * cliff + Math.sin(phase * 67) * 2.67),
    point(p, 52, cliff * 20.6 + Math.cos(phase * 44) * 5.9 + ridge * .44),
    point(p, 97, 11 + 29 * cliff + Math.sin(phase * 31) * 9.1 + ridge),
    point(p, 179, 28 + Math.sin(phase * 47) * 12),
  ]
  return { left, right: hillside(route,s,p,1,right), cliff }
}

export function coastBanks(route, branch, s) {
  if (branch) return { [-1]: crossSection(route,branch,edge,s,-1), 1: crossSection(route,branch,edge,s,1) }
  const {left,right} = edge(route,s)
  return { [-1]: left, 1: right }
}

export function coastShore(route, s) {
  if (route.branchAt?.(s)) return null
  const { left } = edge(route, s)
  return lerp(left[3], left[4], left[3][1] / (left[3][1] - left[4][1]))
}

export function coastGround(route, s, side, w) {
  const branch = route.branchAt?.(s)
  const points = branch ? crossSection(route,branch,edge,s,side) : edge(route, s)[side < 0 ? 'left' : 'right']
  const p = route.at(s)
  const lateral = v => Math.abs((v[2] - p.z) * p.dx - (v[0] - p.x) * p.dz)
  let i = 0
  while (i < points.length - 2 && lateral(points[i + 1]) < w) i++
  const a = lateral(points[i]), b = lateral(points[i + 1])
  return mix(points[i][1], points[i + 1][1], clamp((w - a) / (b - a), 0, 1)) - p.y
}

export function coastSector(context) {
  const { route, from, to, index, rand, nature, solid, stone, high, placements } = context
  const branch = route.branchAt?.((from + to) / 2)
  if (branch) return inlandSector(context, branch, edge)
  const count = 16
  const step = (to - from) / count
  const mid = (from + to) / 2
  const { cliff, inlet } = relief(route, mid)
  const farm = farmPlot(route, from, to, cliff)
  const zone = biome(route, mid, cliff, inlet)
  const village = !farm && zone.village > .35 && zone.sport < .5
  const grove = randomSeed(index * 24317 + 435)
  if (zone.sport > .8 && index % 2 === 0) pennants(solid, route, index === 0 ? to-2 : mid, index)
  const density = Math.sin(mid / 91) + Math.cos(mid / 37)
  const clearing = !village && !farm && density < -.85 && cliff < .72 && index % 2 === 0 &&
    !keepClear(route, mid) && Math.abs(route.at(mid).curve) <= .01 && index % 23 !== 9
  const railing = index % 11 > 7
  let previous = edge(route, from)
  const rows = [previous.right]
  for (let i = 1; i <= count; i++) {
    const s = from + step * i
    const next = edge(route, s)
    // Terrasses intérieures seulement. Conserver les raccords du secteur,
    // les accotements et le profil de la route.
    if (i < count && (farm || (clearing && i >= 7 && i <= 9))) {
      const y = route.at(s).y
      next.right[1][1] = y + .09
      next.right[2][1] = y + .22
      if (farm) next.right[3][1] = y + .58
    }
    if (i < count && village) {
      const y = route.at(s).y
      next.right[1][1] = y + .08
      next.right[2][1] = y + .32
      next.right[3][1] = y + .44
    }
    rows.push(next.right)
    for (let j = 0; j < next.left.length - 1; j++) {
      const col = pick(j === 0 ? meadow : j === 3 ? limestone : [0xbbada2, 0xbfb1a5, 0xc0ad98], rand)
      nature.ground(previous.left[j], next.left[j], next.left[j + 1], previous.left[j + 1], col)
    }
    for (let j = 0; j < next.right.length - 1; j++) {
      const field = farm && i > 1 && i < count && (j === 1 || j === 2)
      const palette = j === 0 ? meadow : j >= 4 ? ridge : cliff > .54 ? limestone : olive
      const col = field ? fields[index % 3] : village && j < 3 ? 0xcab28e
        : clearing && j < 3 ? 0x889356 : pick(palette, rand)
      nature.ground(previous.right[j], next.right[j], next.right[j + 1], previous.right[j + 1],
        tint(col, 0.91), tint(col, 1.11))
    }
    previous = next
    const a = route.at(s - step), b = route.at(s)
    if (railing) rail(solid, a, b, -1)
    else parapet(stone, solid, a, b, -1, step, index % 4 === 3 ? 0.36 : 0.544)
    if (i % 6 === 0 && !nearGate(route,s-step,25)) reflector(solid, a, 1)
    if (i % 4 === 0 && Math.abs(a.curve) > 0.0105) {
      chevron(solid, a, -Math.sign(a.curve))
    }
    if (rand() > 0.42) {
      const y = -a.y + rand() * 1.0
      boulder(nature, rand, point(a, -10 - 13 * Math.max(0, inlet) - rand() * 5, y),
        0.6 + 2.9 * rand(), pick(rock, rand))
    }
    const roadside = i % 4 === 1 || rand() < 0.42
    const busy = keepClear(route, s)
    if (roadside && !busy) {
      shrub(nature, rand, point(b, -4.99 - rand(), -0.27), 0.46 + rand() * 0.73,
        i % 4 === 1 || rand() < 0.43, high)
    }
    const open = clearing && i >= 6 && i <= 11
    if (rand() > 0.44 && !busy && !farm && !village && !open) {
      const width = 0.68 + rand() * 1.65
      boulder(nature, rand, point(a, 5.03 + width * 1.58, 0.17), width, pick(limestone, rand), cliff + 0.33)
    }
    if (cliff > 0.43 && !village && !busy && !open) {
      const size = 2.2 + 3.42 * rand()
      boulder(nature, rand, point(a, 8.1 + size, 1.81 * cliff), size,
        pick(limestone, rand), 0.72 + 1.07 * rand())
    }
    const distance = 4.93 + 1.5 * rand()
    if (!busy && !open && !farm && !village && grove() < .72) {
      shrub(nature, rand, point(a, distance, (distance - 4.83) * 0.24),
        0.37 + rand() * 0.82, rand() > 0.64, high)
    }
    for (let k = 0; k < (high ? 6 : 3); k++) {
      const v = route.at(s - rand() * step)
      grasses(nature, rand, point(v, 4.19 + rand() * 0.81, -0.028), 0.13 + rand() * 0.34,
        pick(meadow, rand))
      if (rand() > 0.67) {
        boulder(nature, rand, point(v, 3.87 + rand() * 0.73, -0.068),
          0.055 + rand() * 0.15, pick(rock, rand))
      }
    }
  }

  if (farm) terrace({ route, from, step, rows, index, stone, solid, nature, high })
  plantRiviera({ zone, route, from, to, index, high, placements, rows, farm, village, cliff, solid, density, clearing })
  // Lisières en bouquets. Les pieds suivent les mêmes triangles que le terrain.
  const groups = 2 + Math.round(3 * zone.forest)
  for (let i = 0; i < groups; i++) {
    const center = 1.8 + grove() * 12.4
    const width = .18 + .62 * grove()
    const pine = grove() < .38 + .4 * zone.forest
    for (let j = 0; j < (high ? 3 : 2); j++) {
      const row = center + (j - 1) * 1.46
      const root = surface(rows, row, 4, width + .28 * (grove() - .5))
      const size = 6 + grove() * 8
      if (pine && j !== 1) stonePine(nature, grove, root, size, false)
      else cypress(nature, grove, root, size)
    }
  }
  // Canopée éloignée, sans détail de tronc ni mise à jour par arbre.
  const horizon = randomSeed(index * 139 + 757)
  for (let i = 0; i < 2; i++) {
    const start = 2 + i * 7 + horizon()
    for (let j = 0; j < (high ? 7 : 4); j++) {
      const row = start + j * .88
      const root = surface(rows, row, 5, .15 + .72 * horizon())
      const radius = 3 + horizon() * 5
      clump(nature, horizon, root, radius, radius * .84, radius,
        pick([0x405e4e, 0x546f50, 0x607a55, 0x3f644a], horizon), 5)
    }
  }
  if (clearing) {
    for (const row of [6.8, 9.4]) shrub(nature, grove, surface(rows, row, 1, .83), 1.07, true, high)
  }
  if (village) {
    for (let i = 0; i < 3; i++) {
      const p = route.at(mix(from, to, (i + .5) / 3))
      const offset = i === 1 ? 13.7 : 11.6
      nature.anchor(point(p, offset, .55), 6.8)
      house(solid, rand, p, offset, .55)
      if (i !== 1) promenade(solid, nature, grove, p, offset, .55)
      for (const side of [-1, 1]) {
        shrub(nature, grove, point(p, 7.55, .17, side * 4.1), .87, true, high)
      }
      cypress(nature, rand, point(p, 8.15, .16, 6), 6.7 + rand() * 3.64)
      if (i !== 1) {
        lampPost(solid, p, -1, 4.7, -.05)
        context.lights.push([mix(from,to,(i+.5)/3),-1])
      }
      if (high && i === 1 && inlet > .3) palmTree(nature, rand, point(p, -5.3, -.25, 3), 6.4 + rand() * 2.2)
    }
    pennants(solid, route, mid, index)
  }
  const n = farm || village || clearing ? 0 : 1 + Math.round(3 * zone.forest)
  for (let i = 0; i < n; i++) {
    const row = (i + .14 + grove() * .72) * 16 / n
    if (keepClear(route, from + row * step)) continue
    const foot = surface(rows, row, 1, .16 + .6 * grove())
    if (grove() > .36) stonePine(nature, grove, foot, 6.21 + grove() * 5.81, high)
    else cypress(nature, grove, foot, 5.39 + grove() * 5.24)
  }

  if ((index % 13 === 0 || index % 13 === 8) && !nearGate(route,from+7.63,48)) {
    const p = route.at(from + 7.63)
    stonePine(nature, rand, point(p, -5.08, -0.56), 9.91, high)
    shrub(nature, rand, point(p, -4.98, -0.37), 1.27, true, high)
  }
  if (zone.shore > .75 && !keepClear(route, mid)) {
    for (let i = 0; i < 2; i++) {
      const p = route.at(mix(from, to, rand()))
      const place = point(p, -5.9 - 3.6 * rand(), -0.6)
      stonePine(nature, rand, place, 5.3 + rand() * 4.9, high)
    }
  }
  if (index % 17 === 2) {
    const p = route.at(mid)
    const offset = -52 - 8 * Math.max(0, inlet)
    const island = point(p, offset, -p.y)
    for (let i = 0; i < 18; i++) {
      boulder(nature, rand, point(p, offset + 13 * (rand() - 0.5), 1.8 * rand() - p.y, (rand() - 0.5) * 19),
        1.93 + 3.84 * rand(), pick(rock, rand))
    }
    lighthouse(solid, [island[0], 4.08, island[2]], 1.24)
  }
  if (index % 19 === 5 && !keepClear(route, mid)) {
    belvedere(solid, route.at(mid), -1, 4.85, -0.05)
  }
  if (index % 23 === 9 && cliff > 0.45) {
    const p = route.at(mid)
    romanArch(solid, p, 9.5, 1.8 * cliff)
  }
  if (index % 21 === 12) {
    const p = route.at(mid)
    const offset = -18 - 10 * Math.max(0, inlet)
    watchtower(solid, point(p, offset, 2.2 - p.y), 1.05)
  }
  if (inlet > 0.6 && index % 11 === 4) {
    const p = route.at(mid)
    pier(solid, p, -1, 10 + 11 * inlet, -p.y)
  }
  if (index % 5 === 1) {
    const p = route.at(mid)
    sailboat(solid, point(p, -52 - rand() * 68, -p.y), 1.06 + rand() * 1.2, rand() * 6)
  }
}
