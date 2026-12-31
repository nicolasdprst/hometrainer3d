import { clamp, randomSeed, TAU } from '../math.js'
import { point, up, yaw } from './geometry.js'
import { crowdDensity } from './crowd.js'
import { grasses, shrub, cypress } from './vegetation.js'

// Pondérations continues, périodiques au raccord de la boucle.
export function biome(route, s, cliff, inlet) {
  const phase = TAU * s / route.length
  const sport = crowdDensity(route, s)
  const farm = clamp((.39 - cliff) * 6, 0, 1)
  const village = clamp((.57 - cliff) * 5, 0, 1) * (1 - farm)
  const forest = clamp(.48 + .36 * Math.sin(phase * 9) + .3 * Math.cos(phase * 23) - inlet * .32, 0, 1)
  const shore = clamp(.5 + .5 * inlet, 0, 1)
  return { sport, farm, village, forest, shore }
}

// Murs en pierre sèche, cyprès et lavandes. Laisser une entrée aux fermes.
export function terrace({ route, from, step, rows, index, stone, solid, nature, high }) {
  const rand = randomSeed(5303 * index + 423)
  const wheat = index % 3 === 2
  for (let i = 1; i < 15; i++) {
    const a = rows[i], b = rows[i + 1]
    const wall = (band, height) => {
      const start = a[band], end = b[band]
      stone.quad(up(start, -.32), up(end, -.32), up(end, height), up(start, height),
        0x817568, 0xfff0ce, step * .69, height + .32)
      solid.tube(up(start, height), up(end, height), .127, 0xcbb696, 5)
    }
    wall(3, .64)
    if (index % 3 !== 1) wall(1, .24)
    if (i === 2 || i === 14 || (i === 4 && index % 3 !== 1)) {
      cypress(nature, rand, a[3], 6 + rand() * 4)
    }
    if (wheat) {
      // Second plan des épis, dans le lot du terrain.
      for (let k = 0; k < (high ? 22 : 12); k++) {
        const p = route.at(from + (i + rand()) * step)
        const offset = 6.2 + rand() * 8.4
        grasses(nature, rand, point(p, offset, .09 + (offset - 6) * .045), .63 + rand() * .35,
          k % 2 ? 0xdaa955 : 0xe9c87a, 6)
      }
    }
    if (i === 10 && index % 3 === 1) {
      // Marches en pierre, du chemin à la porte de la ferme.
      const p = route.at(from + 11 * step)
      for (let j = 0; j < 4; j++) {
        solid.box(point(p, 8.45 - j * .43, .36 - j * .103), .56, .35, 2.4, 0xc5b29a, yaw(p))
      }
    }
    if (i % 5 < 3 && !(index % 3 === 1 && i >= 10 && i <= 11)) {
      for (let j = 0; j < 5; j++) {
        const p = route.at(from + (i + rand()) * step)
        const base = point(p, 5.14 + rand() * .38, .01)
        grasses(nature, rand, base, .5, 0x819271)
        for (let k = 0; k < 4; k++) {
          const tip = up(base, .28 + rand() * .26)
          tip[0] += rand() * .35 - .175
          tip[2] += rand() * .35 - .175
          nature.tube(base, tip, .013, 0x617556, 3)
          nature.tube(tip, up(tip, .14), .036, k % 2 ? 0x9176ac : 0xb29bcb, 4, .02)
        }
      }
    }
  }
}

export function promenade(solid, nature, rand, p, offset, level) {
  const angle = yaw(p)
  const at = (out, h, along) => point(p, offset - out, level + h, along)
  // Perron et store rayé tourné vers la chaussée.
  for (let i = 0; i < 3; i++) solid.box(at(4.05 + i * .29, -.17 - i * .14, 0), 1.35, .28, 2.45, 0xccb59b, angle)
  for (let i = 0; i < 11; i++) {
    const front = 5.2, z = (i - 5.5) * .39
    const shade = i % 2 ? 0xffebc3 : 0x337974
    solid.quad(at(2.4, 2.84, z), at(2.4, 2.84, z + .39), at(front, 2.38, z + .39), at(front, 2.38, z), shade)
    solid.quad(at(front, 2.38, z), at(front, 2.38, z + .39), at(front, 2.17, z + .39), at(front, 2.17, z), shade)
  }
  for (const sign of [-1, 1]) {
    const pot = at(4.8, -.32, 2.65 * sign)
    solid.tube(pot, up(pot, .58), .28, 0xae5736, 9, .43)
    shrub(nature, rand, up(pot, .57), .68, true, true)
  }
}

export function pennants(b, route, s, index) {
  const p = route.at(s)
  const at = (x, y) => point(p, x, y)
  for (const side of [-1, 1]) {
    b.tube(at(side * 4.65, -.3), at(side * 4.65, 6.15), .058, 0x53463c, 7)
  }
  const cord = x => at(x, 5.2 + x * x * .037)
  for (let i = 0; i < 20; i++) {
    const x = (i - 10) * .465
    const a = cord(x), z = cord(x + .465)
    b.tube(a, z, .013, 0x504539, 3)
    b.triangle(a, z, up(cord(x + .23), -.62), [0xd95338, 0xffe6bb, 0x178189, 0xe8a739][(index+i)%4])
  }
}
