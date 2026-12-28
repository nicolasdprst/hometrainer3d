export const TAU = 2 * Math.PI
export const clamp = (x, min, max) => Math.min(max, Math.max(min, x))
export const mod = (x, n) => ((x % n) + n) % n
export const mix = (a, b, t) => a + (b - a) * t
export const damp = (a, b, rate, dt) => mix(a, b, -Math.expm1(-rate * dt))

// Stable par secteur pour retrouver le même paysage au tour suivant.
export function randomSeed(seed) {
  let n = seed | 0
  return () => {
    n = (Math.imul(n, 1664525) + 1013904223) | 0
    return (n >>> 0) / 4294967296
  }
}
