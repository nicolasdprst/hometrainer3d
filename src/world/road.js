import { DoubleSide, MeshLambertMaterial, RepeatWrapping } from 'three'
import { TAU, clamp, randomSeed } from '../math.js'
import { Batch, point, tint, up, yaw } from './geometry.js'
import { paintedTexture } from './sky.js'
import { shelter } from './landmarks.js'

export const HALF_WIDTH = 3.8
const SHOULDER = 4.52

function asphalt() {
  const rand = randomSeed(3286)
  return paintedTexture(768, 1536, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, 0)
    for (const [x, c] of [[0, '#9d9990'], [0.057, '#82818a'], [0.12, '#6d7481'],
      [0.245, '#787d87'], [0.375, '#707580'], [0.5, '#7f8088'], [0.625, '#717782'],
      [0.75, '#7a7d86'], [0.87, '#707580'], [0.963, '#88868b'], [1, '#a29987']]) grad.addColorStop(x, c)
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < 1800; i++) {
      const x = rand() * w
      ctx.fillStyle = rand() > 0.5 ? '#1e293607' : '#f5f2e907'
      ctx.fillRect(x, rand() * h, rand() * 5 + 0.5, 110 * rand())
    }
    for (let i = 0; i < 32; i++) {
      let x = rand() * w, y = rand() * h
      const angle = rand() * TAU
      ctx.strokeStyle = '#292a3c19'
      ctx.lineWidth = 0.5 + rand() * 0.8
      ctx.beginPath()
      ctx.moveTo(x, y)
      for (let j = 0; j < 15; j++) {
        x += 8 * Math.cos(angle) + 10 * (rand() - 0.5)
        y += 6 * Math.sin(angle) + 12 * (rand() - 0.5)
        ctx.lineTo(x, y)
      }
      ctx.stroke()
    }
    ctx.fillStyle = '#f9f6e8'
    ctx.fillRect(34, 0, 13, h)
    ctx.fillRect(w - 47, 0, 13, h)
    ctx.fillRect(w / 2 - 7, h * 0.14, 14, h * 0.285)
    ctx.fillRect(w / 2 - 7, h * 0.64, 14, h * 0.285)
    // Gravillons et usure des deux rives de la bande de roulement.
    for (let i = 0; i < 7200; i++) {
      const x = rand() ** 2 * 65
      ctx.fillStyle = i % 2 ? '#f5dab841' : '#37354252'
      ctx.fillRect(i % 3 ? x : w - x, rand() * h, 1 + 3 * rand(), 1 + 4 * rand())
    }
    grit(ctx, w, h, rand, 24)
  })
}

// Les grains et les petites cavités sont intégrés à la texture une fois.
// Les mipmaps du revêtement les filtrent ensuite à incidence rasante.
function grit(ctx, w, h, rand, strength, pits = .024, depth = 48) {
  const data = ctx.getImageData(0, 0, w, h)
  for (let i = 0; i < data.data.length; i += 4) {
    const diff = (rand() + rand() + rand() - 1.5) * strength - (rand() < pits ? depth : 0)
    for (let k = 0; k < 3; k++) data.data[i + k] += diff
  }
  ctx.putImageData(data, 0, 0)
}

function stone() {
  const rand = randomSeed(3487)
  return paintedTexture(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#9b8c7c'
    ctx.fillRect(0, 0, w, h)
    const shades = ['#d3c4b5', '#e3d6c6', '#d2bd9e', '#e7d6b3', '#ccbaa5', '#cab8a7']
    for (let i = 0; i < 4; i++) {
      let x = -rand() * 186
      while (x < w) {
        const d = 72 + rand() * 105
        ctx.fillStyle = shades[Math.floor(rand() * shades.length)]
        ctx.beginPath()
        ctx.roundRect(x, i * 64, d - 4, 60, rand() * 8 + 4)
        ctx.fill()
        ctx.fillStyle = '#f6f1e87c'
        ctx.fillRect(x + 6, i * 64 + 2, d - 17, 4)
        x += d
      }
    }
    grit(ctx, w, h, rand, 9, .012, 9)
  })
}

export function roadMaterials(anisotropy, branches) {
  const road = asphalt(), masonry = stone()
  const extra = {}
  for (const { surface } of branches ?? []) extra[surface] ??= countryRoad(surface === 'cobbles')
  for (const tex of [road, masonry, ...Object.values(extra)]) {
    tex.wrapT = RepeatWrapping
    tex.anisotropy = anisotropy
  }
  const opts = { side: DoubleSide, vertexColors: true }
  return {
    ...Object.fromEntries(Object.entries(extra).map(([key, map]) => {
      const material = new MeshLambertMaterial({ ...opts, map })
      material.userData.asphalt = road
      return [key, material]
    })),
    asphalt: new MeshLambertMaterial({ ...opts, map: road }),
    stone: new MeshLambertMaterial({ ...opts, map: masonry }),
    solid: new MeshLambertMaterial(opts),
    crowd: new MeshLambertMaterial(opts),
    nature: new MeshLambertMaterial({ ...opts, flatShading: true }),
  }
}

export function buildAsphalt(route, from, to) {
  const b = new Batch({ uv: true })
  const n = Math.ceil((to - from) / 1.9)
  const repeats = Math.round(route.length / 16)
  const sector = route.sectorAt?.((from + to) / 2)
  for (let i = 0; i <= n; i++) {
    const s = from + (to - from) * i / n
    const p = route.at(s)
    const v = s * repeats / route.length
    // Dans le matériau mixte, le rouge indique la progression du raccord.
    const blend = sector ? clamp(Math.min(s - sector.entry, sector.exit - s) / 6, 0, 1) : 1
    const j = b.vertex(point(p, -HALF_WIDTH), 0xffffff, 0, v)
    b.vertex(point(p, HALF_WIDTH), 0xffffff, 1, v)
    if (sector) b.colors[3 * j] = b.colors[3 * j + 3] = blend
    if (i) b.indices.push(j - 2, j - 1, j + 1, j - 2, j + 1, j)
  }
  return b
}

// Le rouge reste réservé au raccord de surface. Le vert exprime l'accès
// au ciel, le bleu la tache du luminaire le plus proche et son côté.
export function roadLighting(b, start, count, s, work, lights) {
  let pool = 0
  for (const [station,side] of lights) {
    const falloff = Math.max(0, 1-((station-s)/(side ? 8.6 : 5.2))**2)
    if (falloff*falloff > Math.abs(pool)) pool = falloff*falloff*(side||1)
  }
  const cover = shelter(work,s)
  for (let j=start;j<start+count;j++) {
    b.colors[j*3+1] = 1-cover
    b.colors[j*3+2] = 1+pool
  }
}

export function shoulder(terrain, a, b, side, color) {
  const v = (p, width, offset) => point(p, width * side, offset)
  terrain.ground(v(a, HALF_WIDTH - 0.2, -0.027), v(b, HALF_WIDTH - 0.2, -0.027),
    v(b, SHOULDER, -0.061), v(a, SHOULDER, -0.061), tint(color, 0.73), color)
}

export function parapet(stone, solid, a, b, side, length, height = 0.58) {
  const pt = (p, w, h) => point(p, side * w, h)
  const start = 4.027, end = 4.398
  for (const x of [start, end]) {
    stone.quad(pt(a, x, -0.15), pt(b, x, -0.15), pt(b, x, height), pt(a, x, height),
      0xbeb9be, 0xffffff, length * 0.64, height + 0.15)
    const lip = x === start ? start - 0.025 : end + 0.025
    solid.quad(pt(a, lip, height - 0.053), pt(b, lip, height - 0.053),
      pt(b, lip, height + 0.026), pt(a, lip, height + 0.026), 0xb8ab96, 0xe7d5bc)
  }
  const top = height + 0.026
  solid.quad(pt(a, start - 0.025, top), pt(b, start - 0.025, top),
    pt(b, end + 0.025, top), pt(a, end + 0.025, top), 0xe0d4c3)
  for (const p of [a, b]) {
    solid.quad(pt(p, start, -0.16), pt(p, end, -0.16), pt(p, end, height + 0.023),
      pt(p, start, height + 0.023), 0xb8ab96)
  }
}

export function rail(b, a, z, side, wood = false) {
  const surface = wood ? 0x976541 : 0xbfc6c9
  const lower = wood ? 0x593f34 : 0x636e7b
  b.box(point(a, 4.2 * side, 0.334), 0.145, 0.923, 0.136, lower, yaw(a))
  const v = (p, d, h) => point(p, side * d, h)
  for (const h of (wood ? [0.39, 0.76] : [0.56])) {
    const tall = wood ? 0.14 : 0.22
    const start = v(a, 4.13, h), end = v(z, 4.13, h)
    b.quad(start, end, up(end, tall), up(start, tall), lower, surface)
    b.quad(up(start, tall), up(end, tall), v(z, 4.26, h + tall), v(a, 4.26, h + tall), surface)
  }
}

export function reflector(b, p, side, height = 0.88) {
  const at = (w, y, d = 0) => point(p, side * w, y * height, d)
  const r = yaw(p)
  b.box(at(4.09, 0.41), 0.118, height + 0.16, 0.123, 0xf6f5e9, r)
  b.box(at(4.09, 0.78), 0.12, 0.18 * height, 0.128, 0x2a313c, r)
  b.box(at(4.09, 0.8, -0.065), 0.07, 0.065, 0.009, side > 0 ? 0xf25832 : 0xfffaeb, r)
}

export function chevron(b, p, side) {
  const offset = side * 4.52
  const at = (x, y, d = 0) => point(p, offset + x, y, d)
  b.tube(at(0, -0.2), at(0, 1.56), 0.039, 0xa2adb7, 5)
  b.box(at(0, 1.48), 0.82, 0.77, 0.055, 0xfffdf3, yaw(p))
  b.box(at(0, 1.48, -0.03), 0.752, 0.7, 0.006, 0x1265b8, yaw(p))
  const v = (x, y) => at(-side * x, y + 1.48, -0.038)
  for (const dir of [-1, 1]) {
    b.quad(v(0.01, 0), v(0.256, 0), v(-0.027, dir * 0.344), v(-0.266, dir * 0.344), 0xffffff)
  }
}

function countryRoad(paved) {
  const rand = randomSeed(paved ? 8402 : 1809)
  return paintedTexture(768, 1536, (ctx, w, h) => {
    ctx.fillStyle = paved ? '#554f46' : '#e3d2b1'
    ctx.fillRect(0, 0, w, h)
    if (paved) {
      // Rangées légèrement cintrées, joints en quinconce et arêtes émoussées.
      const shades = ['#9e998f', '#aaa59e', '#828083', '#ada090', '#928c82', '#aaa9a1', '#969799']
      for (let y = -16; y <= h; y += 16) {
        for (let x = -rand() * 23; x < w;) {
          const size = 17 + rand() * 12
          const row = y + Math.sin(x / w * Math.PI) * 5 + rand() * 1.6
          const depth = 13.5 + rand() * 2
          ctx.beginPath()
          ctx.roundRect(x, row, size - 1.5, depth, [2 + rand(), 4, 2, 1 + 3 * rand()])
          ctx.fillStyle = shades[Math.floor(rand() * shades.length)]
          ctx.fill()
          const bevel = ctx.createLinearGradient(x, row, x + 3, row + depth)
          bevel.addColorStop(0, '#fff8dcb0')
          bevel.addColorStop(.24, '#fffaf31c')
          bevel.addColorStop(.72, '#35313506')
          bevel.addColorStop(1, '#312723ac')
          ctx.fillStyle = bevel
          ctx.fill()
          x += size
        }
      }
    } else {
      // Les traces plus compactes serpentent dans la poussière de calcaire.
      for (const track of [.14, .36, .64, .86]) {
        for (let y = 0; y < h; y += 4) {
          const x = track * w + 9 * Math.sin(TAU * y / h + track * 9) + 2 * rand()
          const dust = ctx.createLinearGradient(x - 76, 0, x + 76, 0)
          dust.addColorStop(0, '#ad895000')
          dust.addColorStop(.37, '#ad8d6130')
          dust.addColorStop(.55, '#977b5290')
          dust.addColorStop(1, '#c7a37500')
          ctx.fillStyle = dust
          ctx.fillRect(x - 76, y, 152, 4)
        }
      }
    }
    // Les gravillons s'accumulent au centre et sur les bas-côtés.
    for (let i = 0; i < (paved ? 9000 : 47000); i++) {
      const x = rand() * w, y = rand() * h
      const margin = Math.min(x, w - x, Math.abs(x - .5 * w))
      const size = .6 + rand() ** 3 * (margin < 70 ? 5 : 2)
      if (paved && margin > 54) continue
      ctx.fillStyle = '#533b2859'
      ctx.fillRect(x, y, size, size * .82)
      ctx.fillStyle = rand() > .33 ? '#fffcecce' : '#b59570ad'
      ctx.fillRect(x, y, size * .86, size * .55)
    }
    grit(ctx, w, h, rand, paved ? 32 : 46)
  })
}
