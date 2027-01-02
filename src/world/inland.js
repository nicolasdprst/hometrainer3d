import { country } from './palettes.js'
import { clamp, mix } from '../math.js'
import { nearSign } from '../simulation/segments.js'
import { house, romanArch, watchtower } from './architecture.js'
import { color, lerp, point, tint, up, yaw } from './geometry.js'
import { hillside, surface } from './riviera.js'
import { chevron, parapet, rail, reflector } from './road.js'
import { boulder, clump, cypress, grasses, pick, shrub, stonePine } from './vegetation.js'

const widths = [4.46, 5.65, 9.5, 15, 24, 39, 68, 116]
const { fields, rock, leaves, flowers } = country

// Les premiers et derniers mètres reprennent le profil de la côte, y compris
// les triangles immergés. Une interpolation cubique adoucit les deux raccords.
export function crossSection(route, branch, edge, s, side) {
  const p = route.at(s)
  const t = clamp(Math.min(s - branch.from, branch.to - s) / (2 * route.sectorSpan), 0, 1)
  const weight = t * t * (3 - 2 * t)
  const phase = s / 43 + side * 2.8
  const ridge = .5 + .32 * Math.sin(phase) + .18 * Math.sin(.47 * phase + 1)
  const gorge = branch.i === 3
  const slope = gorge ? .34 + .54 * ridge : .09 + .24 * ridge
  const row = widths.map((w, j) => {
    const rough = Math.sin(s / 11 + j * 2) + .4 * Math.cos(s / 4 + j)
    const rise = Math.max(0, w - (gorge ? 7 : 12))
    const y = j === 0 ? -.07 : .04 + .028 * (w - 5) + rise * slope +
      Math.min(1, (w - 5) / 18) * rough * (gorge ? 3.6 : 1.45)
    return point(p, w * side, y)
  })
  hillside(route,s,p,side,row)
  if (weight === 1) return row
  const { left, right } = edge(route, s)
  const shore = side > 0 ? right : [left[0], left[1], lerp(left[1], left[2], .5),
    left[2], lerp(left[2], left[3], .5), left[3], lerp(left[3], left[4], .5), left[4]]
  return row.map((v, j) => lerp(shore[j], v, weight))
}

function lavender({ nature, rand, high }, rows) {
  // Des sillons continus suivent les courbes de niveau, avec des brins au premier plan.
  for (let band = 1; band < 4; band++) {
    const n = [0, 3, 4, 6][band]
    for (let j = 0; j < n; j++) {
      const t = (j + .5) / n
      const shade = pick(flowers, rand)
      let last
      for (let k = 0; k <= 16; k++) {
        const base = lerp(rows[k][band], rows[k][band + 1], t)
        const top = up(base, .36 + rand() * .25)
        const cross = [lerp(rows[k][band], rows[k][band + 1], t - .38 / n),
          lerp(top, up(rows[k][band], .44), .18 / (j + .5)),
          lerp(top, up(rows[k][band + 1], .44), .18 / (n - j - .5)),
          lerp(rows[k][band], rows[k][band + 1], t + .38 / n)]
        if (last) {
          nature.quad(last[0], cross[0], cross[1], last[1], 0x4c653d, shade)
          nature.quad(last[1], cross[1], cross[2], last[2], shade, tint(shade, 1.28))
          nature.quad(last[3], cross[3], cross[2], last[2], 0x56693f, shade)
        }
        last = cross
        if (band < 3 && k < 16) {
          for (let l = 0; l < 5; l++) {
            // Au-delà du premier plan, le sillon décrit déjà la silhouette.
            // Garder les cinq bouquets près de la roue et fondre les autres
            // avec le LOD des brins sans changer les tirages de la parcelle.
            nature.tier = band === 1 && (high || l === 2) ? 1 : 2
            const root = surface(rows, k + (l + rand()) / 5, band, t + (rand() - .5) * .32 / n)
            const bloom = pick(flowers, rand)
            clump(nature, rand, up(root, .48), .35, .22 + rand() * .16, .37, bloom, 5)
            if (band === 1) grasses(nature, rand, up(root, .46), .44, tint(bloom, 1.48), 6)
          }
          nature.tier = 0
        }
      }
    }
  }
}

function hayBale(solid, base, p) {
  const across = d => [base[0] - p.dz * d, base[1] + .73, base[2] + p.dx * d]
  solid.tube(across(-.8), across(.8), .81, 0xf3cb72, 14)
  for (const dir of [-1, 1]) {
    solid.tube(across(dir * .5), across(dir * .55), .818, 0xb47c36, 14)
    solid.tube(across(dir * .8), across(dir * .82), .63, 0xd29941, 14)
    solid.tube(across(dir * .82), across(dir * .84), .51, 0xe8b857, 14)
  }
}

function countryside(ctx, rows, side, branch, plot) {
  const { route, from, to, nature, solid, rand, high, placements } = ctx
  const step = (to - from) / 16
  const mid = route.at(from + 8 * step)
  const base = (k, band, t) => surface(rows, k, band, t)
  const model = (id, k, band, t, height, range, sink) => placements.push({
    id, position: up(base(k, band, t), -sink), s: k * step, range, height,
    yaw: yaw(mid) + rand() * 6, phase: rand(),
  })
  const hamlet = plot % 7 === 0 && Math.abs(mid.curve) < .009
  if (hamlet) {
    nature.anchor(base(8, 2, .5), 6.6)
    house(solid, rand, mid, 12.25 * side, base(8, 2, .5)[1] - mid.y + .22, branch.i === 0 ? 'chalet' : 'villa')
    for (const k of [4, 12]) cypress(nature, rand, base(k, 1, .6), 7 + rand() * 4)
    if (branch.i !== 0) house(solid, rand, route.at(from + 3 * step), side * 19, base(3, 3, .45)[1] - mid.y)
  } else if (branch.i === 0) {
    for (let k = 0; k < 7; k++) {
      const row = 1 + k * 2 + rand()
      const root = base(row, 1, .32 + .6 * rand())
      if (k % 3 === 0) boulder(nature, rand, root, .65 + rand(), pick(rock, rand))
      else shrub(nature, rand, root, .64 + rand() * 1.3, false, high)
      for (let j = 0; j < 5; j++) {
        grasses(nature, rand, base(row + rand(), 1, rand()), .54 + rand() * .48, pick(leaves, rand))
      }
    }
    for (let k = 0; k < 9; k++) {
      const row = .25 + 1.74 * k + rand() * 1.5
      stonePine(nature, rand, base(row, 1 + k % 3, .16 + .8 * rand()), 8 + rand() * 11, high && k % 3 === 0)
    }
    if (plot % 4 === 1) model('animals_pack/Deer', 7, 1, .47, 1.53, 74, .035)
    for (let k = 1; k < 15; k += 2) model('nature_pack/Bush_2', k, 1, rand(), .8 + rand(), 74, .17)
  } else if (branch.i === 1) {
    if (plot % 5 === 1) {
      for (let k = 1; k < 16; k += 2) {
        model('crops_pack/Orange_4', k, 1, .7, 4.3, 130, .26)
        model('crops_pack/Orange_4', k, 2, .76, 4, 130, .26)
      }
    } else lavender(ctx, rows)
    for (let k = 2; k < 16; k += 4) cypress(nature, rand, base(k, 3, .9), 8 + rand() * 5)
  } else if (branch.i === 2) {
    if (plot % 3 === 0) {
      for (let k = 2; k < 16; k += 4) hayBale(solid, base(k, 1 + k % 3, .6), mid)
    } else {
      for (let k = 0; k < (high ? 92 : 46); k++) {
        model('crops_pack/Wheat_4', rand() * 16, 1, rand(), 1 + rand() * .32, 68, .065)
      }
    }
    for (let k = 0; k < 110; k++) {
      grasses(nature, rand, base(rand() * 16, 1 + k % 2, rand()), 1.04, pick([0xf4da83, 0xe6b84a, 0xe7cb70], rand))
    }
    if (plot % 3 !== 2) stonePine(nature, rand, base(11, 3, .4), 12, true)
  } else {
    for (let k = 0; k < 13; k++) {
      const root = base(k + rand(), 1, rand() * .6 + .25)
      if (rand() < .72) boulder(nature, rand, root, .35 + rand() * 1.1, pick(rock, rand))
      else shrub(nature, rand, root, .9 + rand() * .75, false, high)
    }
    if (plot % 6 === 1) {
      romanArch(solid, mid, 8.3 * side, .1)
      watchtower(solid, base(4, 4, .58), 1.36)
    } else {
      for (let k = 1; k < 16; k += 2) {
        const size = 1.6 + rand() * 2.1
        boulder(nature, rand, base(k, 2, .42), size, pick(rock, rand), 1.6 + rand() * 2)
      }
    }
    for (let k = 1; k < 16; k += 3) {
      boulder(nature, rand, base(k, 3, .7), 5 + rand() * 3, pick(rock, rand), 2 + rand() * 1.8)
      if (rand() < .45) {
        const tree = base(k + rand() * 1.8, 1, .45 + rand() * .5)
        if (rand() < .35) stonePine(nature, rand, tree, 6 + rand() * 5, false)
        else cypress(nature, rand, tree, 4 + rand() * 6)
      }
    }
  }
}

export function inlandSector(ctx, branch, edge) {
  const { route, from, to, nature, solid, stone, rand, high } = ctx
  const step = (to - from) / 16
  const mid = (from + to) / 2
  const depth = Math.min(mid - branch.from, branch.to - mid)
  const approach = depth < 2 * route.sectorSpan
  const plot = Math.round((from - branch.from) / route.sectorSpan)
  for (const side of [-1, 1]) {
    const rows = Array.from({ length: 17 }, (_, k) => crossSection(route, branch, edge, from + k * step, side))
    const parcel = plot + (side < 0 ? 3 : 0)
    const field = tint(fields[branch.i], .92 + .16 * rand())
    for (let k = 0; k < 16; k++) {
      const a = rows[k], b = rows[k + 1]
      for (let j = 0; j < a.length - 1; j++) {
        const terrain = j === 0 ? 0x929657 : j < 4 ? field : branch.i === 3 ? 0xae8970 : 0x789354
        const shade = color(approach && side < 0 && j > 1 ? 0xbcb09c : 0x879259).clone()
          .lerp(color(terrain), clamp(depth / 115, 0, 1))
        nature.ground(a[j], b[j], b[j + 1], a[j + 1], tint(shade, .94 + rand() * .09), shade)
      }
      const s = from + step * k
      const p = route.at(s), q = route.at(s + step)
      const clearSign = Math.abs(s-branch.entry) < 27 || Math.abs(s-branch.exit) < 27 || (side > 0 && nearSign(route,s))
      if (side < 0 && (approach || branch.i === 3 || (branch.i === 1 && plot % 3))) {
        parapet(stone, solid, p, q, side, step, .48)
      } else if (!approach && branch.i === 2 && parcel % 3 !== 1) rail(solid, p, q, side, true)
      else if (k === 8 && !clearSign) reflector(solid, p, side)
      if (k % 5 === 1 && p.curve * side < -.012 && !clearSign) chevron(solid, p, side)
      if (!clearSign && rand() < .61) {
        shrub(nature, rand, surface(rows, k + .4, 0, .74), .39 + rand() * .7, rand() < .4, high)
      }
      for (let j = 0; j < (high ? 7 : 4); j++) {
        const root = point(route.at(s + rand() * step), side * (3.99 + rand() * .49), -.052)
        if (j % 3) grasses(nature, rand, root, .18 + rand() * .38, pick([0xa3a553, 0x899045, 0xd7b569], rand))
        else boulder(nature, rand, root, .04 + rand() * .12, pick(rock, rand))
      }
    }
    if (!approach) countryside(ctx, rows, side, branch, parcel)
    // Quelques massifs et silhouettes sur les crêtes relient les parcelles.
    for (let k = 0; k < 12; k++) {
      const row = (k + rand()) * 16 / 12
      const root = surface(rows, row, 4 + k % 2, rand())
      if (root[1] < 1 || (side < 0 && depth < 36)) continue
      if (rand() < .33) stonePine(nature, rand, root, 9 + rand() * 10, false)
      else clump(nature, rand, up(root, 2), 5 + rand() * 4, 5 + rand() * 3, 6, pick(leaves, rand))
    }
    if (approach) {
      for (let k = 1; k < 16; k += 2) {
        const root = surface(rows, k, 2, .15 + rand() * .65)
        if (root[1] < 2) continue
        if (k % 4 === 1) stonePine(nature, rand, root, 7 + rand() * 8, high)
        else boulder(nature, rand, root, 2 + rand() * 2, pick(rock, rand))
      }
    }
  }
}
