import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RedFormat } from 'three'
import { coastShore } from './coast.js'
import { lakeShore } from './highlands.js'

// Approximation bathymétrique sur toute la boucle. Un canal, 4 m par texel.
// Le niveau de l'eau coupe les mêmes bandes que celles du générateur de sol.
export const shoreSpan = 4096
export const lakeLevel = 314.6

export function shoreTexture(route) {
  const size = 1024, scale = size / shoreSpan
  const pixels = new Uint8Array(size * size)
  const radius = 16
  const shoreline = route.id === 'forest' ? lakeShore : coastShore
  for (let s = 0; s < route.length; s += 3) {
    const point = shoreline(route, s, lakeLevel)
    if (!point) continue
    const u = size / 2 + scale * point[0] - .5
    const v = size / 2 + scale * point[2] - .5
    for (let y = Math.max(0, Math.ceil(v-radius)); y <= v+radius && y < size; y++) {
      const dy = (y-v)**2
      for (let x = Math.max(0, Math.ceil(u-radius)); x <= u+radius && x < size; x++) {
        const d2 = (x-u)**2 + dy
        if (d2 >= radius*radius) continue
        const i = y * size + x
        pixels[i] = Math.max(pixels[i], Math.round(255 * (1 - Math.sqrt(d2) / radius)))
      }
    }
  }
  const texture = new DataTexture(pixels, size, size, RedFormat)
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}
