import { tint } from './geometry.js'

const liner = 0x20232b
const graphite = 0x141923
const mm = (x, y, z) => [x * .001, y * .001, z * .001]

// Coque ovoïde. Le bord remonte au-dessus des lunettes, puis enveloppe la nuque.
// a mesure l'angle depuis le front, t va du bord à la calotte.
function shell(side, degrees, t, inset = 0) {
  const a = degrees * Math.PI / 180
  const phi = t * Math.PI / 2
  const c = Math.cos(a), s = Math.sin(a)
  const base = 24 + 21 * c - 7 * c * c
  const radius = Math.cos(phi) * (1 + .035 * Math.sin(2 * phi))
  const width = 96 - 3 * c
  const length = 111 - 2 * c
  // Avant fuyant et lèvre arrière relevée, sans rallonger la nuque.
  const sweep = (8 + 4 * c) * Math.sin(2 * phi)
  const tail = Math.max(0, -c) ** 3 * Math.max(0, 1 - Math.abs(t - .23) / .23)
  return mm(side * s * (width * radius - inset * Math.cos(phi)),
    base + (111 - base - inset) * Math.sin(phi),
    3 - c * (length * radius - inset * Math.cos(phi)) + 9 * t + sweep + 6 * tail)
}

const angles = [0, 7, 16, 25, 30, 40, 49, 55, 66, 79, 94, 109, 123, 129, 139, 149, 155, 166, 173, 180]
const levels = [0, .075, .205, .335, .44, .57, .72, .86, 1]
// Les ouvertures partagent leur pourtour avec la coque. Deux biseaux
// rejoignent le fond sombre, sans décalque posé sur la surface.
const vents = [
  [1, 3, 1, 6], [4, 6, 1, 5], [7, 12, 2, 3], [7, 12, 4, 5],
  [13, 15, 2, 5], [16, 18, 2, 6],
]

function vent(b, side, [left, right, bottom, top], shade) {
  const center = (left + right) / 2
  const middle = (bottom + top) / 2
  const ring = []
  function add(i, j) {
    const x = (i - center) / (right - left)
    const y = (j - middle) / (top - bottom)
    const corner = Math.abs(x * y) === .25
    const a = angles[i], t = levels[j]
    const da = (angles[right] - angles[left]) * x * (corner ? .26 : .1)
      - (left === 7 ? 8 * y : left === 4 ? 4 * y : 0)
    const dt = (levels[top] - levels[bottom]) * y * (corner ? .23 : .085)
    const sweep = left === 7 ? .018 * x : 0
    ring.push([shell(side, a, t), shell(side, a - da, t - dt + sweep),
      shell(side, a - da * 1.24, t - dt * 1.24 + sweep, 2.4),
      shell(side, a - da * 1.4, t - dt * 1.4 + sweep, 8)])
  }
  for (let i = left; i < right; i++) add(i, bottom)
  for (let j = bottom; j < top; j++) add(right, j)
  for (let i = right; i > left; i--) add(i, top)
  for (let j = top; j > bottom; j--) add(left, j)
  const floor = shell(side, angles[center] ?? (angles[left] + angles[right]) / 2,
    (levels[top] + levels[bottom]) / 2, 10)
  for (let k = 0; k < ring.length; k++) {
    const a = ring[k], c = ring[(k + 1) % ring.length]
    b.quad(a[0], c[0], c[1], a[1], shade)
    b.quad(a[1], c[1], c[2], a[2], tint(shade, .66), tint(shade, .33))
    b.quad(a[2], c[2], c[3], a[3], liner, 0x090d14)
    b.triangle(a[3], c[3], floor, 0x080c12)
  }
}

function dome(b, side, kit, detail) {
  const shade = kit.helmet
  const azimuth = detail ? angles : [0, 15, 30, 45, 65, 92, 116, 135, 150, 165, 180]
  const heights = detail ? levels : [0, .17, .42, .65, .85, 1]
  const rim = a => {
    const lip = shell(side, a, 0)
    const foam = shell(side, a, 0, 4)
    foam[1] -= .004
    const pad = shell(side, a, 0, 9)
    pad[1] -= .009
    return [lip, foam, pad, [0, .016, 0]]
  }
  for (let i = 0; i < azimuth.length - 1; i++) {
    const a = azimuth[i], c = azimuth[i + 1]
    const left = rim(a), right = rim(c)
    for (let j = 0; j < 3; j++) {
      b.quad(left[j], right[j], right[j + 1], left[j + 1], j === 0 ? tint(shade, .65) : liner)
    }
    for (let j = 0; j < heights.length - 1; j++) {
      if (detail && vents.some(([l, r, lo, hi]) => i >= l && i < r && j >= lo && j < hi)) continue
      const t = heights[j], next = heights[j + 1]
      const exhaust = j === 0 && a >= 118
      const opening = !detail && (i === 1 || i === 3 || i === 8) && j === 1
      const base = exhaust ? graphite : j === 0 ? tint(kit.shell, .8) : shade
      b.quad(shell(side, a, t), shell(side, c, t), shell(side, c, next), shell(side, a, next),
        opening ? graphite : base, opening ? graphite : exhaust ? liner : shade)
    }
  }
  if (detail) {
    for (const aperture of vents) vent(b, side, aperture, shade)
    // Double repère réfléchissant au-dessus des tempes.
    for (const a of [75, 80]) {
      b.quad(shell(side, a, .015, -.7), shell(side, a + 3, .015, -.7),
        shell(side, a + 7, .122, -.7), shell(side, a + 4, .122, -.7), 0xc3ced0)
    }
    // Bandeau arrière effilé autour de la molette.
    for (let k = 12; k < angles.length - 1; k++) {
      const a = angles[k], c = angles[k + 1]
      const rise = v => .08 + .114 * (v - 123) / 57
      b.quad(shell(side, a, .065, -1), shell(side, c, .065, -1),
        shell(side, c, rise(c), -1), shell(side, a, rise(a), -1), graphite, liner)
    }
  }
}

export function helmet(b, kit, detail) {
  for (const side of [-1, 1]) {
    dome(b, side, kit, detail)
    const p = (x, y, z) => mm(side * x, y, z)
    const buckle = p(72, -43, 3)
    const strap = (start, end) => b.tube(start, end, .0036, graphite, 5)
    strap(p(86, 29, -26), buckle)
    strap(p(82, 12, 51), buckle)
    strap(buckle, p(54, -60, -21))
    strap(p(54, -60, -21), p(29, -76, -39))
    strap(p(29, -76, -39), p(0, -82, -46))
    if (detail) b.oval(buckle, mm(5, 8, 7), liner, 6, 4)
  }
  if (!detail) return
  b.loft(mm(0, 1, 107), mm(0, 1, 125), [
    [0, .022, .014], [.55, .019, .013], [.83, .016, .011, graphite], [1, .014, .009, graphite],
  ], liner, 12)
  b.tube(mm(-8, 1, 125), mm(8, 1, 125), .002, 0xf04938, 6)
}
