import { requiredPower } from './physics.js'
import { clamp } from '../math.js'

export const clearance = .97
export const minGap = 2.32
export const safeGap = speed => 2.57 + .052 * speed
export const edge = 2.55

export function gap(from, to, length) {
  const delta = to - from
  if (length === Infinity) return delta
  return delta - length * Math.round(delta / length)
}

// Vent projeté sur la normale à la route. Le sillage dérive sous le vent.
export const drift = (meters, speed, cross) => meters * clamp(cross / Math.max(5, speed), -.28, .28)
export const radius = meters => .86 + meters * .043

export function slipstream(meters, lateral, speed, cross = 0) {
  if (meters <= 0 || meters >= 14) return 0
  const offset = (lateral - drift(meters, speed, cross)) / radius(meters)
  const alignment = Math.max(0, 1 - offset * offset)
  const falloff = Math.exp(-Math.max(0, meters - 2.2) / 5.5) * Math.min(1, (14 - meters) / 4, meters / 2)
  return .37 * falloff * alignment * alignment * clamp(speed / 5, 0, 1)
}

export function sense(r, length) {
  let exposure = 1
  r.obstacle = null
  r.headway = Infinity
  for (const other of r.neighbors) {
    const d = gap(r.distance, other.distance, length)
    if (d <= 0) continue
    const lateral = r.lane - other.lane
    if (d < 14) exposure *= 1 - slipstream(d, lateral, other.speed, other.cross) / .45
    if (Math.abs(lateral) < clearance && d < r.headway) {
      r.obstacle = other
      r.headway = d
    }
  }
  r.draft = .45 * (1 - exposure)
}

export function findWheel(r, length) {
  const old = r.target
  if (old && old.state !== 'ROTATE_BACK' && !old.passing) {
    const d = gap(r.distance, old.distance, length)
    if (d > 2 && d < 16 && old.speed - r.speed < 4 &&
        Math.abs(old.lane - r.lane) < 2.2 && r.headway >= d - .5) return old
  }
  let best = null, score = Infinity
  for (const other of r.neighbors) {
    const d = gap(r.distance, other.distance, length)
    const lateral = Math.abs(other.lane - r.lane)
    if (other.passing || other.state === 'ROTATE_BACK' || d < minGap - .01 || d > 11 || d > r.headway + .5 ||
        lateral > 1.65 || Math.abs(other.speed - r.speed) > 2.1) continue
    const cost = d + lateral * 3 + Math.abs(other.speed - r.speed)
    if (cost < score) { best = other; score = cost }
  }
  return best
}

export function align(r, length) {
  const t = r.target
  const d = gap(r.distance, t.distance, length)
  r.aim = clamp(t.lane + .35 * t.sideSpeed + drift(d, t.speed, t.cross), -edge, edge)
}

// Réserver le couloir balayé, y compris les intentions des voisins.
export function exitLane(r, length, obstacle) {
  if (Math.abs(r.road.curve) * r.speed ** 2 > 3) return null
  const center = obstacle?.lane ?? r.lane
  const first = r.lane > center || (r.lane === center && center < 0) ? 1 : -1
  for (let side = first, i = 0; i < 2; i++, side *= -1) {
    const aim = center + side * 1.16
    if (Math.abs(aim) > edge) continue
    let free = true
    for (const o of r.neighbors) {
      const d = gap(r.distance, o.distance, length)
      if (Math.abs(d) > 3 + Math.max(0, (r.speed - o.speed) * Math.sign(d)) * 2) continue
      if (Math.min(o.lane, o.aim) > aim + clearance || Math.max(o.lane, o.aim) < aim - clearance) continue
      free = false
      break
    }
    if (free) return aim
  }
  return null
}

export function steer(r, length, dt) {
  if (r.lane === r.aim && !r.sideSpeed) return
  // À l'arrêt un bot qui contourne un obstacle peut poser le pied.
  const walking = r.id && r.passing ? .45 : 0
  const limit = Math.min(.85, Math.max(walking, r.speed * .28)) / (1 + Math.abs(r.road.curve) * 12)
  const desired = clamp((r.aim - r.lane) * 2.6, -limit, limit)
  const speed = r.sideSpeed + clamp(desired - r.sideSpeed, -2 * dt, 2 * dt)
  const next = Math.abs(r.aim - r.lane) < .0001 && Math.abs(speed) < .001 ? r.aim : clamp(r.lane + speed * dt, -edge, edge)
  for (const o of r.neighbors) {
    const separation = Math.abs(next - o.lane)
    if (separation >= clearance || separation >= Math.abs(r.lane - o.lane)) continue
    if (Math.abs(gap(r.distance, o.distance, length)) < minGap + .45) {
      r.sideSpeed = 0
      return
    }
  }
  r.sideSpeed = (next - r.lane) / dt
  r.lane = next
}

export function guidePlayer(r, length, time) {
  if (Number.isFinite(r.manualLane)) {
    r.aim = clamp(r.manualLane, -edge, edge)
    r.target = r.passing = null
    r.state = 'MANUAL'
    return
  }
  if (r.passing) {
    const d = gap(r.distance, r.passing.distance, length)
    if (d > -3 && d < 12 && time < r.until) return
    r.passing = null
  }
  const o = r.obstacle
  const closing = o ? r.speed - o.speed : 0
  // Un pic isolé du capteur ou le seul bénéfice du sillage ne suffit pas.
  const strong = o && closing > -.4 && r.watts > Math.max(o.watts, requiredPower(r, Math.max(0, o.accel), 0)) + 45
  if (!strong || r.surgeTarget !== o) {
    r.surgeTarget = strong ? o : null
    r.surgeStart = time
  }
  const surge = strong && time - r.surgeStart >= .35
  if (o && r.headway < 5 + Math.max(0, closing) * 2.5 && (closing > 2.1 || surge)) {
    const lane = exitLane(r, length, o)
    r.reason = lane == null ? 'passage bloqué' : surge ? 'accélération' : 'vitesse relative'
    if (lane != null) {
      r.target = null
      r.passing = o
      r.aim = lane
      r.state = 'OVERTAKE'
      r.until = time + 12
      return
    }
  }
  r.target = findWheel(r, length)
  r.state = r.target ? 'FOLLOW_WHEEL' : 'LEAD'
  if (r.target) align(r, length)
  else r.aim = r.lane
}
