import { mix, mod } from '../math.js'

// Spline cubique fermée, points de contrôle [est, sud, altitude] en mètres.
// Les tangentes sont pondérées par la longueur des cordes pour éviter les
// rebroussements aux raccords entre les virages et les longues lignes droites.
function sampleSpline(points, scale, knots) {
  const count = points.length
  const samples = []
  const at = i => points[mod(i, count)]
  const chord = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
  for (let i = 0; i < count; i++) {
    knots.push(samples.length)
    const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2)
    const length = chord(b, c)
    const k0 = length / (chord(a, b) + length)
    const k1 = length / (chord(c, d) + length)
    const n = Math.ceil(1.5 * length * scale)
    for (let j = 0; j < n; j++) {
      const t = j / n, t2 = t * t, t3 = t2 * t
      const coord = k => b[k] + (3 * t2 - 2 * t3) * (c[k] - b[k]) +
        (t3 - 2 * t2 + t) * (c[k] - a[k]) * k0 + (t3 - t2) * (d[k] - b[k]) * k1
      samples.push({ x: scale * coord(0), y: coord(2), z: scale * coord(1) })
    }
  }
  samples.push({ ...samples[0] })
  samples[0].s = 0
  for (let i = 1; i < samples.length; i++) {
    const p = samples[i], q = samples[i - 1]
    p.s = q.s + Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z)
  }
  return samples
}

export function createRoute({ anchors, scale = 1, ...info }) {
  const knots = []
  const raw = sampleSpline(anchors, scale, knots)
  const length = raw.at(-1).s
  const count = Math.ceil(length)
  const step = length / count
  const path = []
  let j = 1
  for (let i = 0; i < count; i++) {
    const s = i * step
    while (raw[j].s < s) j++
    const a = raw[j - 1], b = raw[j]
    const t = (s - a.s) / (b.s - a.s)
    path.push({ x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), z: mix(a.z, b.z, t) })
  }
  let gain = 0, highest = -Infinity, lowest = Infinity
  const sample = i => path[mod(i, count)]
  path.forEach((p, i) => {
    const a = sample(i - 1), b = sample(i + 1)
    const horizontal = Math.hypot(b.x - a.x, b.z - a.z)
    p.dx = (b.x - a.x) / horizontal
    p.dz = (b.z - a.z) / horizontal
    p.grade = 100 * (b.y - a.y) / horizontal
    gain += Math.max(b.y - p.y, 0)
    highest = Math.max(highest, p.y)
    lowest = Math.min(lowest, p.y)
  })
  path.forEach((p, i) => {
    const a = sample(i - 4), b = sample(i + 4)
    p.curve = (a.dx * b.dz - a.dz * b.dx) / (8 * step)
  })

  // Distance curviligne en 3D. La normale vers la droite est (-dz, 0, dx).
  function at(distance, lateral = 0, out = {}) {
    const u = mod(distance, length) / step
    const index = Math.floor(u)
    // u est déjà dans la boucle, sauf arrondi éventuel au dernier point.
    const i = index === count ? 0 : index
    const a = path[i], b = path[i + 1 === count ? 0 : i + 1]
    const t = u - index
    out.dx = mix(a.dx, b.dx, t)
    out.dz = mix(a.dz, b.dz, t)
    out.x = mix(a.x, b.x, t) - lateral * out.dz
    out.z = mix(a.z, b.z, t) + lateral * out.dx
    out.y = mix(a.y, b.y, t)
    out.grade = mix(a.grade, b.grade, t)
    out.curve = mix(a.curve, b.curve, t)
    return out
  }

  return { category: 'fictional', isLoop: true, ...info, anchorDistances: knots.map(i => raw[i].s), length, gain, highest, lowest, path, at }
}
