import { add, lerp, tint, up } from './geometry.js'
import { cockpit } from './cockpit.js'
import { TAU } from '../math.js'
import { FRONT_AXLE, REAR_AXLE, WHEEL_RADIUS } from '../simulation/ride.js'

export const BB = [0, 0.286, 0.073]
export const CRANK = 0.171
export const REAR = [0, WHEEL_RADIUS, REAR_AXLE]
export const FRONT = [0, WHEEL_RADIUS, -FRONT_AXLE]
export { GRIP } from './cockpit.js'
export const SIGNS = [-1, 1]

const carbon = 0x18202d, black = 0x0d111c, alloy = 0xbfc6ce
const fork = [0, 0.712, -0.427]
const headset = [0, 0.87, -0.38]
const topSeat = [0, 0.834, 0.213]
const saddle = [0, 0.967, 0.247]
const junction = lerp(fork, headset, .34)
export const CAGE_ANGLE = Math.atan2(junction[2] - BB[2], junction[1] - BB[1])
const cagePoint = (along, out, x = 0) => add(lerp(BB, junction, .52), [x,
  along * Math.cos(CAGE_ANGLE) - out * Math.sin(CAGE_ANGLE),
  along * Math.sin(CAGE_ANGLE) + out * Math.cos(CAGE_ANGLE)])
// Le bord côté pneu reste fixe. Le supplément de matière est dirigé
// vers l'intérieur du triangle, et le porte-bidon se déplace avec lui.
const tubeShift = depth => Math.max(0, depth - .034)
const cageOffset = depth => .04 + depth + tubeShift(depth)
export const bottlePosition = depth => cagePoint(0, cageOffset(depth))
export const CAGE = bottlePosition(.034)

function ring(batch, center, r, w, h, shade, steps) {
  for (let i = 0; i < steps; i++) {
    const t = TAU * i / steps
    const c = Math.cos(t), s = Math.sin(t)
    for (let j = 0; j < 6; j++) {
      const a = TAU * (j + 0.5) / 6
      const length = r + h * Math.sin(a)
      const n = batch.vertex(add(center, [w * Math.cos(a), c * length, s * length]), shade)
      const m = (j === 5 ? n - 5 : n + 1)
      const row = i < steps - 1 ? 6 : -6 * (steps - 1)
      batch.indices.push(n, n + row, m + row, n, m + row, m)
    }
  }
}

// Deux flasques légèrement bombés, solidaires du moyeu et de la jante.
function discWheel(b, trim, segments) {
  for (const sign of SIGNS) {
    const at = (t, r, lift = 0) => [sign * (.021 - .034*r + lift), r*Math.cos(t), r*Math.sin(t)]
    for (let i = 0; i < segments; i++) {
      const t = TAU*i/segments, next = TAU*(i+1)/segments
      b.triangle(at(t,0), at(t,.301), at(next,.301), i%2 ? 0x202c3b : 0x1d2836)
    }
    for (let i = 0; i < 3; i++) {
      const a = i * TAU / 3
      for (let j = 0; j < 2; j++) {
        const q = a + j*.18
        const stripe = (t,r) => at(q+t,r,.0015)
        b.quad(stripe(0,.27), stripe(.135,.27), stripe(.48,.115), stripe(.405,.115),
          j ? 0x425369 : trim, 0x243144)
      }
    }
  }
}

export function buildWheel(b, detail, trim, depth, spokeCount) {
  const center = [0, 0, 0]
  const segments = detail ? 52 : 28
  ring(b, center, WHEEL_RADIUS - 0.014, 0.016, 0.014, black, segments)
  const outer = WHEEL_RADIUS - .023
  const height = (depth ?? 36) / 1000
  const inner = outer - height
  ring(b, center, outer - height/2, .015, height/2, 0x273342, segments)
  if (detail) {
    ring(b, center, WHEEL_RADIUS - 0.021, 0.0165, 0.0065, 0xc28b52, segments)
    ring(b, center, inner + .002, .009, .004, 0x101722, segments)
  }
  b.tube([-0.052, 0, 0], [0.052, 0, 0], 0.023, carbon)
  if (detail) {
    // Le disque et son étoile tournent avec le moyeu.
    ring(b, [-.037, 0, 0], .071, .002, .008, alloy, 32)
    for (let i = 0; i < 6; i++) {
      const t = TAU * i / 6
      const at = (a, r) => [-.037, r * Math.cos(t + a), r * Math.sin(t + a)]
      b.quad(at(0,.018), at(.63,.018), at(.43,.069), at(.25,.069), 0x647181, alloy)
    }
    for (const sign of SIGNS) {
      b.tube([sign*.026,0,0], [sign*.032,0,0], .028, trim, 12)
    }
  }
  if (depth === null) discWheel(b, trim, segments)
  const spokes = depth === null ? 0 : detail ? spokeCount : 10
  for (let i = 0; i < spokes; i++) {
    const t = i * TAU / spokes
    b.tube([i % 2 ? 0.036 : -0.036, 0, 0], [0, (inner+.004)*Math.cos(t), (inner+.004)*Math.sin(t)],
      0.00135, 0x455164, 3)
  }
  for (const sign of SIGNS) {
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        const a = i * TAU / 3 + j * 0.078
        const at = (da, r) => [sign * 0.0136, r * Math.cos(a + da), r * Math.sin(a + da)]
        const low = inner + height*.25, high = outer - height*.25
        b.quad(at(0, low), at(.053, low), at(.114, high), at(.061, high),
          j === 0 ? trim : alloy)
      }
    }
  }
}

export function buildPedals(b, detail) {
  if (detail) {
    ring(b, [.053, 0, 0], .094, .005, .012, carbon, 36)
    ring(b, [.053, 0, 0], .105, .004, .003, alloy, 36)
    ring(b, [.048, 0, 0], .072, .004, .004, 0x566474, 32)
  }
  for (const sign of SIGNS) {
    const q = [sign * 0.065, sign * CRANK, 0]
    b.tube([sign * 0.065, 0, 0], q, 0.021, 0x344256, 7, 0.015)
    b.tube(q, add(q, [sign * 0.04, 0, 0]), 0.009, alloy)
    if (detail) {
      b.tube([sign*.06,0,0], [sign*.081,0,0], .017, alloy, 10)
      for (let i = 0; i < 3; i++) {
        const t = Math.PI * i / 3
        b.tube([0.053, 0, 0], [0.053, sign * 0.104 * Math.cos(t), sign * 0.104 * Math.sin(t)], 0.011, carbon, 6)
      }
    }
  }
}

// Marquage COL. sur les deux pans plats du tube diagonal.
function frameLogo(b, trim, depth, width) {
  const dy = junction[1] - BB[1], dz = junction[2] - BB[2]
  const length = Math.hypot(dy, dz)
  for (const side of SIGNS) {
    const point = (x, y) => {
      const scale = depth / .034
      const out = tubeShift(depth) + y*scale
      return add(lerp(BB, junction, .52 + side * (x + .16*y) * scale / length),
        [side * (width*Math.cos(Math.PI/8)+.001), -dz*out/length, dy*out/length])
    }
    const bar = (x, y, w, h) => b.quad(point(x,y), point(x+w,y), point(x+w,y+h), point(x,y+h), trim)
    for (const x of [-.079,-.032,.015]) {
      bar(x,-.012,.01,.024)
      bar(x+.01,-.012,.028,.006)
      if (x < 0) bar(x+.01,.006,.028,.006)
    }
    bar(-.004,-.006,.01,.012)
    bar(.061,-.012,.011,.007)
  }
}

export function buildBike(b, detail, trim, frame = carbon, model) {
  // Les tubes partagent des points de jonction fixes dans le repère du vélo.
  const highlight = tint(frame, 1.28)
  const depth = model.tube
  const scale = depth / .034
  const width = .028 + (depth - .034)*.36
  const shift = -tubeShift(depth)
  const seat = .027 * scale
  const seatShift = Math.max(0, seat - .037)
  const top = .016 * scale
  b.loft(BB, junction, [
    [0,width+.005,depth+.005,frame,0,shift], [.15,width,depth,frame,0,shift],
    [.83,width,depth,frame,0,shift], [1,width+.001,depth+.005,frame,0,shift],
  ], frame, 8, { twist: Math.PI / 8 })
  if (detail) frameLogo(b, trim, depth, width)
  b.loft(BB, topSeat, [
    [0,.023,seat+.005,frame,0,seatShift], [.42,.019,seat,frame,0,seatShift],
    [.43,.019,seat,trim,0,seatShift], [.54,.019,seat,trim,0,seatShift],
    [.55,.019,seat,frame,0,seatShift], [1,.017,seat*.9],
  ], frame, 8)
  b.loft(topSeat, saddle, [[-.07,.014,.021*scale],[1,.014,.019*scale]], black, 8)
  b.loft(topSeat, headset, [
    [0,.017,top], [.65,.018,top,highlight], [.93,.021,top+.004], [1,.024,top+.008],
  ], frame, 8)
  b.loft(fork, headset, [[-.04,.028,.018+top],[1.06,.025,.015+top]], frame, 10)
  cockpit(b, model, trim, detail)
  b.tier = 1 // Seule la selle vient du GLB.
  b.loft([0,.98,.337], [0,.975,.085], [
    [0,.055,.012], [.18,.077,.019], [.39,.064,.017], [.68,.024,.013], [1,.016,.009],
  ], black, 10)
  for (const s of SIGNS) {
    b.tier = 0
    const rear = add(REAR, [.061*s,0,0])
    b.loft(rear, add(BB, [.031*s,0,0]), [
      [0,.011,.014], [.38,.009,.017,highlight], [1,.014,.026],
    ], frame, 6)
    b.loft(rear, add(lerp(BB, topSeat,model.stay), [.014*s,0,0]), [
      [0,.009,.014], [.63,.007,.012*scale], [.64,.007,.012*scale,trim], [.8,.007,.013*scale,trim],
      [.81,.007,.013*scale], [1,.01,.018*scale],
    ], frame, 6)
    b.loft(add(FRONT, [.049*s,0,0]), add(fork, [.015*s,0,0]), [
      [0,.01,.015], [.18,.01,.02], [.19,.01,.02,trim], [.68,.011,.026*scale,trim],
      [.69,.011,.026*scale], [.9,.012,.029*scale,highlight,s*.014], [1,.015,.029*scale],
    ], frame, 8)
    b.tier = 1
    b.tube([s*.023,.969,.299], [s*.016,.946,.216], .004, alloy, 5)
    b.tube([s*.016,.946,.216], [s*.015,.967,.144], .004, alloy, 5)
  }
  b.tier = 0
  b.tube([-0.061, ...BB.slice(1)], [0.061, ...BB.slice(1)], 0.039, black)
  b.box([0, 0.915, 0.254], 0.036, 0.046, 0.025, carbon)
  b.box([0, 0.916, 0.268], 0.027, 0.033, 0.006, 0xff3322)
  if (!detail) return

  b.tube(add(REAR, [0.066, -0.02, 0]), [0.064, 0.216, 0.462], 0.013, alloy, 6, 0.008)

  const offset = cageOffset(depth)
  for (const side of SIGNS) {
    const foot = cagePoint(-.12, offset, side*.036)
    const rim = cagePoint(.026, offset, side*.039)
    b.tube(cagePoint(-.12, offset-.05, side*.012), foot, .005, carbon)
    b.tube(foot, rim, .005, carbon)
    b.tube(rim, cagePoint(.046, offset+.036, side*.012), .004, trim)
  }

  // Étriers, cassette, chaîne et galets.
  for (const hub of [REAR, FRONT]) {
    b.tube(add(hub, [-0.042, 0.049, 0.04]), add(hub, [-0.042, 0.073, 0.017]), 0.015, carbon)
  }
  for (let i = 0; i < 8; i++) {
    b.tube(add(REAR, [0.023 + i * 0.004, 0, 0]), add(REAR, [0.025 + i * 0.004, 0, 0]),
      0.067 - 0.005 * i, i % 2 ? 0x475465 : alloy, 18)
  }
  const pulley = [0.062, 0.216, 0.462]
  b.tube(up(pulley, 0.004), add(REAR, [0.068, 0, 0]), 0.012, black)
  b.tube(pulley, add(pulley, [0.011, 0, 0]), 0.022, carbon)
  const chain = [[0.052, 0.19, 0.073], [0.056, 0.195, 0.461], [0.052, 0.326, 0.535],
    [0.052, 0.385, 0.49], [0.052, 0.391, 0.073]]
  for (let i = 1; i < chain.length; i++) b.tube(chain[i - 1], chain[i], 0.004, 0x687078, 4)
}
