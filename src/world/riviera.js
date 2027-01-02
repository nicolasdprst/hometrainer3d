import { randomSeed, TAU } from '../math.js'
import { lerp, up, yaw } from './geometry.js'
import { keepClear } from './crowd.js'

// À l'intérieur d'un lacet, les bandes lointaines se croiseraient au-delà
// du centre du virage. Mesurer aussi les deux branches de la courbe pour
// resserrer progressivement la crête avant d'aborder le virage.
export function hillside(route, s, p, side, row) {
  let curvature = side * p.curve
  const q = {}
  for (const offset of [-150, -65, 65, 150]) {
    route.at(s + offset, 0, q)
    const x = q.x - p.x, z = q.z - p.z
    curvature = Math.max(curvature, 2 * side * (p.dx * z - p.dz * x) / (x*x + z*z))
  }
  if (curvature <= .003) return row
  const radius = Math.max(36, .94 / curvature)
  const start = .6 * radius, margin = radius - start
  for (let i = 4; i < row.length; i++) {
    const v = row[i]
    const width = side * (p.dx * (v[2] - p.z) - p.dz * (v[0] - p.x))
    if (width <= start) continue
    const delta = width - start
    const scale = (start + delta * margin / (margin + delta)) / width
    v[0] = p.x + (v[0] - p.x) * scale
    v[1] = p.y + (v[1] - p.y) * scale
    v[2] = p.z + (v[2] - p.z) * scale
  }
  return row
}

// Les rangs suivent les triangles effectivement dessinés par coastSector,
// y compris la diagonale de chaque bande du talus.
export function surface(rows, row, band, t) {
  const i = Math.floor(row), u = row - i
  const a = rows[i], b = rows[i + 1]
  return u > t
    ? lerp(a[band], lerp(b[band], b[band + 1], t / u), u)
    : t ? lerp(a[band], lerp(a[band + 1], b[band + 1], u / t), t) : a[band]
}

export function farmPlot(route, from, to, cliff) {
  if (cliff > .24) return false
  for (let s = from; s < to; s += 4) {
    if (keepClear(route, s) || Math.abs(route.at(s).curve) > .009) return false
  }
  return true
}

export function plantRiviera({ zone, route, from, to, index, high, placements, rows, farm, village, cliff, solid, density, clearing }) {
  const step = (to - from) / (rows.length - 1)
  const rand = randomSeed(0x524956 + index * 19001)
  function put(id, row, band, t, height, range, sink) {
    const position = up(surface(rows, row, band, t), -sink)
    const spread = id.includes('CommonTree') ? 1.24 + rand() * .24 : undefined
    placements.push({ id, position, spread, s: row * step, yaw: TAU * rand(), height, range })
  }
  if (farm) {
    // Verger, pré et blé alternent au pied des falaises.
    if (index % 3 === 0) {
      const fruit = index % 2 ? 'crops_pack/Orange_4' : 'crops_pack/Apple_4'
      for (let i = 2; i < 15; i += 2) {
        put(fruit, i + .22 * rand(), 1, .73, 3.6 + rand() * .8, 130, .24)
        if (high) put(fruit, i + .6, 2, .8, 3.8 + rand(), 130, .28)
      }
    } else if (index % 3 === 1) {
      farmstead({ route, from, step, rows, solid, placements, index, high })
    } else {
      for (let i = 0; i < 44; i++) {
        const row = 1.5 + i * .29
        for (let j = 0; j < (high ? 4 : 2); j++) {
          put('crops_pack/Wheat_4', row + rand() * .08, 1, .14 + j * .23, .95 + rand() * .32, 68, .055)
        }
      }
    }
    return
  }
  const mid = (from + to) / 2
  if (keepClear(route, mid) || Math.abs(route.at(mid).curve) > .01) return
  if (village) {
    // Dans le village, garder les façades et leurs accès libres.
    if (zone.shore > .38) put('nature_pack/PalmTree_3', 8, 3, .6, 10 + rand() * 3, 150, .48)
    return
  }
  if (index % 23 === 9) return // arcade romaine
  if (density < -.85) {
    if (clearing) {
      const deer = index % 4 === 0
      placements.push({
        id: deer ? 'animals_pack/Deer' : 'animals_pack/Fox', phase: rand(),
        position: up(surface(rows, 8, 1, .53), -.035), s: 8 * step,
        yaw: yaw(route.at(mid)) + 2.8, height: deer ? 1.53 : .72, range: 74,
      })
    }
    return
  }
  const start = 3 + rand() * 4
  for (let i = 0; i < (density > .3 ? 3 : 2); i++) {
    put('nature_pack/CommonTree_4', start + 2.4 * i, 3, .24 + rand() * .25, 4.5 + rand() * 3, 142, .57)
  }
  if (cliff < .83) {
    for (let i = 0; i < (high ? 6 : 3); i++) {
      put(zone.shore > .55 ? 'nature_pack/Plant_1' : 'nature_pack/Bush_2', start + .54 * i + .22 * rand(), 1, .24 + rand() * .52, .66 + rand() * .6, 74, .22)
    }
  }
}

// Les clôtures restent dans le lot du secteur, même hors connexion.
function farmstead({ route, from, step, rows, solid, placements, index, high }) {
  const facing = row => yaw(route.at(from + row * step)) - Math.PI / 2
  const stable = index % 2 === 1
  const house = stable ? 'Stable' : 'House_1'
  const center = surface(rows, 11, 2, .5)
  const base = Math.max(...[10, 11, 12].map(i => surface(rows, i, 2, .94)[1]))
  center[1] = Math.max(center[1], base) + .08
  solid.box(up(center, -.99), stable ? 9.6 : 6, 2, 7.25, 0xc3ac91, facing(11), 0x78614e)
  placements.push({
    id: 'medieval_village_pack/' + house, farmhouse: true, s: 11 * step, position: center,
    yaw: facing(11), height: stable ? 5 : 8.6, range: 310,
  })
  if (high) placements.push({
    id: 'medieval_village_pack/Well', s: 8 * step, position: up(surface(rows, 8, 1, .7), -.38),
    yaw: facing(8) + .4, height: 2.8, range: 92,
  })
  const rand = randomSeed(0x434f57 + index * 7109)
  for (const row of high ? [2.7, 5.3] : [2.7]) {
    placements.push({
      id: 'animals_pack/Cow', phase: rand(), s: row * step, range: 85,
      position: up(surface(rows, row, 1, .77), -.035),
      yaw: facing(row) + (row < 4 ? 1.38 : -1.32), height: 1.58 + rand() * .19,
    })
  }
  let last
  for (let i = 1; i <= 7; i++) {
    const post = surface(rows, i, 1, .12)
    solid.box(up(post, .41), .14, 1.24, .14, 0x785337, facing(i))
    if (last) for (const y of [.37, .82]) solid.tube(up(last, y), up(post, y), .065, 0x966948, 4)
    last = post
  }
}
