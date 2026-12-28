import { BufferGeometry, Color, Float32BufferAttribute, Uint16BufferAttribute } from 'three'
import { TAU, mix } from '../math.js'

export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k]
export const lerp = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
export const normalize = v => mul(v, 1 / (Math.hypot(...v) || 1))
export const cross = ([x, y, z], [i, j, k]) => [y * k - z * j, z * i - x * k, x * j - y * i]
export const up = (v, y) => [v[0], v[1] + y, v[2]]
export const point = (road, lateral = 0, height = 0, forward = 0) => [
  road.x - road.dz * lateral + road.dx * forward,
  road.y + height, road.z + road.dx * lateral + road.dz * forward,
]
export const yaw = p => Math.atan2(-p.dx, -p.dz)

const palette = new Map()
export function color(c) {
  if (c.isColor) return c
  if (!palette.has(c)) palette.set(c, new Color(c))
  return palette.get(c)
}
export const tint = (c, k) => color(c).clone().multiplyScalar(k)

// Un lot par matériau et par secteur. Un index d'os optionnel permet de
// regrouper vélo et coureur dans un seul maillage articulé.
export class Batch {
  constructor({ uv = false, skin = false } = {}) {
    this.vertices = []
    this.colors = []
    // Les triangles sont rangés par portée visuelle. Un seul drawRange
    // raccourcit le lot à distance, sans reconstruire ni déplacer les objets.
    this.groups = [[], [], []]
    this.tier = 0
    this.uv = uv ? [] : null
    this.bones = skin ? [] : null
    this.joint = 0
  }

  get indices() { return this.groups[this.tier] }

  vertex(pos, c, u = 0, v = 0) {
    const index = this.vertices.length / 3
    const rgb = color(c)
    this.vertices.push(pos[0], pos[1], pos[2])
    this.colors.push(rgb.r, rgb.g, rgb.b)
    if (this.uv) this.uv.push(u, v)
    if (this.bones) this.bones.push(this.joint, 0, 0, 0)
    return index
  }

  quad(a, b, c, d, shade, shadeTop = shade, width = 1, height = 1) {
    const n = this.vertex(a, shade)
    this.vertex(b, shade, width)
    this.vertex(c, shadeTop, width, height)
    this.vertex(d, shadeTop, 0, height)
    this.indices.push(n, n + 1, n + 2, n, n + 2, n + 3)
  }

  triangle(a, b, c, shade) {
    this.indices.push(this.vertex(a, shade), this.vertex(b, shade), this.vertex(c, shade))
  }

  // Axe vertical, dimensions complètes, rotation autour de Y.
  box([x, y, z], w, h, depth, shade, rotation = 0, bottomShade = shade) {
    const rx = Math.cos(rotation), rz = -Math.sin(rotation)
    const p = (i, j) => [x + w * i * rx - depth * j * rz, y - h / 2, z + w * i * rz + depth * j * rx]
    const base = [p(-0.5, 0.5), p(0.5, 0.5), p(0.5, -0.5), p(-0.5, -0.5)]
    const top = base.map(v => up(v, h))
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      this.quad(base[i], base[j], top[j], top[i], bottomShade, shade, i % 2 ? depth : w, h)
    }
    this.quad(...top, shade, shade, w, depth)
    this.quad(...base.reverse(), bottomShade)
  }

  // Couronnes inscrites dans le plan orthogonal à l'axe de a vers b.
  // Une section vaut [position relative, rayon transversal, rayon de
  // profondeur, teinte, décalage transversal, décalage de profondeur].
  loft(a, b, sections, shade, sides = 10, { caps = true, noise, twist = 0 } = {}) {
    const axis = normalize(sub(b, a))
    const ref = Math.abs(axis[0]) > 0.95 ? [0, 1, 0] : [1, 0, 0]
    const depth = normalize(cross(axis, ref))
    const right = cross(depth, axis)
    const start = this.vertices.length / 3
    const cos = [], sin = []
    for (let i = 0; i < sides; i++) {
      cos.push(Math.cos(i * TAU / sides + twist))
      sin.push(Math.sin(i * TAU / sides + twist))
    }
    for (let k = 0; k < sections.length; k++) {
      const [t, r, d = r, c = shade, tx = 0, tz = 0] = sections[k]
      const center = lerp(a, b, t)
      for (let i = 0; i < sides; i++) {
        const f = noise ? noise() : 1
        const u = tx + r * cos[i] * f, v = tz + d * sin[i] * f
        const p = this.vertex([
          center[0] + right[0] * u + depth[0] * v,
          center[1] + right[1] * u + depth[1] * v,
          center[2] + right[2] * u + depth[2] * v,
        ], c)
        if (k) {
          const q = i === sides - 1 ? p - i : p + 1
          this.indices.push(p - sides, q - sides, q, p - sides, q, p)
        }
      }
    }
    if (!caps) return
    const end = start + sides * (sections.length - 1)
    for (let i = 1; i < sides - 1; i++) {
      this.indices.push(start, start + i + 1, start + i, end, end + i, end + i + 1)
    }
  }

  tube(a, b, radius, shade, sides = 8, tip = radius) {
    this.loft(a, b, [[0, radius], [1, tip]], shade, sides)
  }

  oval(p, radii, shade, sides = 10, stacks = 6) {
    const [w, h, d] = radii
    const rings = []
    for (let j = 0; j <= stacks; j++) {
      const theta = j * Math.PI / stacks
      const r = Math.max(0.007, Math.sin(theta))
      rings.push([0.5 - Math.cos(theta) * 0.5, w * r, d * r])
    }
    this.loft(up(p, -h), up(p, h), rings, shade, sides)
  }

  geometry({ smooth = true } = {}) {
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(this.vertices, 3))
    g.setAttribute('color', new Float32BufferAttribute(this.colors, 3))
    if (this.uv) g.setAttribute('uv', new Float32BufferAttribute(this.uv, 2))
    if (this.bones) {
      const weights = new Float32Array(this.bones.length)
      for (let i = 0; i < weights.length; i += 4) weights[i] = 1
      g.setAttribute('skinIndex', new Uint16BufferAttribute(this.bones, 4))
      g.setAttribute('skinWeight', new Float32BufferAttribute(weights, 4))
    }
    const [far, mid, close] = this.groups
    const indices = mid.length || close.length ? far.concat(mid, close) : far
    g.setIndex(indices)
    g.userData.ranges = [far.length, far.length + mid.length, indices.length]
    if (smooth) g.computeVertexNormals()
    return g
  }
}
