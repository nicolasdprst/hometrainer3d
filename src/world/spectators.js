import { TAU } from '../math.js'

// ── Palette per circuit ──────────────────────────────────────────────
const palettes = {
  riviera: [
    [0xe74c3c, 0xf39c12, 0x2ecc71, 0x3498db, 0x9b59b6], // shirts
    [0x2c3e50, 0x34495e, 0x7f8c8d, 0x95a5a6],          // shorts/pants
    [0xf1c40f, 0xe67e22, 0xd35400, 0xc0392b],            // hats/flags
  ],
  forest: [
    [0x27ae60, 0x2ecc71, 0x8e44ad, 0xf39c12, 0xe74c3c],
    [0x2c3e50, 0x34495e, 0x5d6d7e, 0x1a5276],
    [0xf1c40f, 0xe67e22, 0xc0392b, 0xd5dbdb],
  ],
  alpine: [
    [0x2874a6, 0x1a5276, 0xa04000, 0xd4ac0d, 0xffffff],
    [0x2c3e50, 0x34495e, 0x5d6d7e, 0x1b4f72],
    [0xf1c40f, 0xe67e22, 0xc0392b, 0xd5dbdb],
  ],
}

// ── Silhouette variants (deterministic by index) ────────────────────
// Each variant: [height, width, colorShift, posePhase]
const variants = [
  [1.0, 0.32, 0.0,   0.0],    // standard standing
  [1.08, 0.35, 0.05,  1.4],   // tall + slight lean
  [0.92, 0.28, -0.03, 2.7],   // shorter stocky
  [1.05, 0.30, 0.02,  4.1],   // waving pose offset
  [0.96, 0.33, -0.01, 5.3],   // clapping phase
]

// ── Per-route placement config ──────────────────────────────────────
function routeConfigs(route) {
  const len = route.length
  const density = route.id === 'riviera' ? 0.42 : (route.id === 'forest' ? 0.31 : 0.25)
  return {
    // [startDist, endDist, sideBias, gapMin, gapMax, countScale]
    near:   [8,   35,  0.3,  4,  7,  density],
    mid:    [35,  80, -0.1,  5,  9,  density * 0.7],
    far:    [80,  180, 0.0,  6,  12, density * 0.35],
    totalScale: density,
  }
}

export { palettes, variants, routeConfigs }