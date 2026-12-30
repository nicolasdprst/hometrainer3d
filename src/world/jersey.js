import { DataTexture, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace } from 'three'
import { add, color, cross, lerp, normalize, sub } from './geometry.js'
import { TAU } from '../math.js'

// Dépliage cylindrique, couture au niveau de la fermeture éclair.
// Le reste du modèle utilise le coin blanc de la texture.
export function jerseySurface(b, torso, neck, sections, sides) {
  const back = normalize(cross([1, 0, 0], sub(neck, torso)))
  for (const [t, width, depth] of sections) {
    const center = lerp(torso, neck, t)
    for (let i = 0; i <= sides; i++) {
      const angle = TAU * (i / sides - .5)
      const z = depth * Math.cos(angle)
      const p = b.vertex(add(center, [width * Math.sin(angle), back[1] * z, back[2] * z]),
        0xffffff, (16 + 480 * i / sides) / 512, (8 + 240 * t) / 256)
      if (i && t !== sections[0][0]) {
        const q = p - sides - 1
        b.indices.push(q - 1, q, p, q - 1, p, p - 1)
      }
    }
  }
}

export function jerseyTexture(kit, map = new DataTexture(new Uint8Array(512 * 256 * 4), 512, 256)) {
  const pixels = map.image.data.fill(255)
  const rgb = c => color(c).clone().convertLinearToSRGB().toArray()
  const base = rgb(kit.jersey), accent = rgb(kit.stripe), shorts = rgb(kit.bib)
  const paper = rgb(0xfafaf5), ink = rgb(0x101829)
  for (let y = 0; y < 256; y++) {
    for (let x = -248; x < 248; x++) {
      const d = Math.abs(x), height = y - 8
      let dye = base
      let light = 1 - .04 * ((x + y) & 1)
      // Panneaux latéraux, chevrons et zip.
      const band = height - d * .48
      if (d > 86 && d < 145 && height < 184) light *= .76
      if ((band > 134 && band < 158) || (band > 125 && band < 130)) dye = accent
      if (d > 238) dye = accent
      if (height < 25) dye = shorts
      else if (height < 30) dye = accent
      // Trois poches dorsales et dossard 13.
      if (d <= 63 && height >= 32 && height < 82) {
        light *= height > 77 || d % 42 === 21 ? .6 : .88
      }
      if (d < 40 && height >= 86 && height < 122) {
        const h = height - 90
        dye = paper
        if (h >= 0 && h < 28 && ((x >= -19 && x < -12) ||
          (x >= 4 && x < 25 && (h < 5 || h >= 23 || Math.abs(h - 14) < 3 || x >= 19)))) dye = ink
      }
      const offset = (y * 512 + x + 256) * 4
      for (let c = 0; c < 3; c++) pixels[offset + c] = Math.round(dye[c] * light * 255)
    }
  }
  map.colorSpace = SRGBColorSpace
  map.generateMipmaps = true
  map.minFilter = LinearMipmapLinearFilter
  map.magFilter = LinearFilter
  map.needsUpdate = true
  return map
}
