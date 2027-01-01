import { clamp, TAU } from '../math.js'
import { decide, effort, profile } from './tactics.js'
import { gap, guidePlayer, minGap, safeGap, sense, steer } from './wheels.js'
export { gap, slipstream } from './wheels.js'
import { advance } from './physics.js'

export const levels = [
  { id: 'easy', name: 'Balade', power: 1.6 },
  { id: 'sport', name: 'Sportif', power: 2.5 },
  { id: 'race', name: 'Course', power: 3.6 },
]

export const profileTypes = [
  { id: 'beginner', power: .78, mass: 78, variation: .045, decision: 1.8 },
  { id: 'casual', power: .94, mass: 74, variation: .06, decision: 1.2 },
  { id: 'sporty', power: 1.08, mass: 72, variation: .09, decision: .8 },
  { id: 'experienced', power: 1.22, mass: 76, variation: .11, decision: .6 },
  { id: 'fast', power: 1.38, mass: 70, variation: .13, decision: .45 },
]

export const jerseys = [0xff5b41, 0x07c2f0, 0xf0f6ff, 0xac70ff, 0xff9f1e,
  0x16d89f, 0xf14b94, 0x4685ff, 0xf7cb49, 0x02afb5]
const names = ['Léa', 'Hugo', 'Nora', 'Malo', 'Inès', 'Adam', 'Zoé', 'Noé', 'Lou', 'Jules', 'Mia', 'Sacha']

// Repères latéraux en mètres. L'interpolation est continue entre deux files.
const lines = [-2.55, -1.4, -0.25, 0.9, 2.05]
const startLines = [2, 4, 3, 1, 4, 4, 2, 2, 3, 3]

export function botSpecs(options = {}, length) {
  const legacy = Number.isFinite(options.count) && options.populationSize == null && options.autoPopulation !== true
  const target = legacy && levels.find(level => level.id === options.level)
  const requested = Math.round(options.populationSize ?? (legacy ? options.count : length / 120))
  const total = clamp(requested, legacy ? 0 : 12, 150)
  const seed = options.seed ?? 0x5e1b51
  let state = seed >>> 0
  const random = () => ((state = Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296
  const spacing = length / total
  // Un groupe principal remonte depuis l'arrière. Les autres départs
  // alternent échappées, isolés et petits groupes sur le reste de la boucle.
  const sizes = [3, Math.min(18, Math.ceil(total * .23)), 1, 6, 2, 8, 1, 4]
  let group = 0, start = 0
  return Array.from({ length: total }, (_, index) => {
    if (index - start === sizes[group]) {
      start = index
      group = group === sizes.length - 1 ? 2 : group + 1
    }
    const inGroup = index - start
    const base = group === 0 ? 28 : group === 1 ? length - 26 - sizes[1] * 2.1
      : (start - sizes[1]) * length / (total - sizes[1])
    const distance = legacy ? 43 + spacing * index : base + inGroup * 2.1 + random() * .45
    const type = profileTypes[Math.min(profileTypes.length - 1, Math.floor(random() ** 1.7 * profileTypes.length))]
    const body = type.mass + (random() - .5) * 14
    const profile = type.power * (0.94 + random() * .12)
    const line = legacy ? startLines[index % startLines.length] : (inGroup % 2 === 0 ? 3 : 2)
    return {
      index, type: type.id, mass: body + 8.5, distance, lane: lines[line], line, body,
      personalPace: target ? target.power * body : 205 * profile, phase: (1.43 * index + 0.82) % TAU,
      jersey: jerseys[index % jerseys.length], crank: 2.8 * (index + 1),
      name: names[index % names.length] + (index < names.length ? '' : ' ' + String.fromCharCode(64 + Math.floor(index / names.length)) + '.'),
      decisionInterval: type.decision, simulationLevel: 'near', legacy, seed: state,
    }
  })
}

function levelFor(rider, player, length) {
  const distance = Math.abs(gap(rider.distance, player.distance, length))
  const old = rider.simulationLevel
  // Hysteresis prevents visible quality changes at a boundary.
  rider.simulationLevel = distance < (old === 'near' ? 42 : 34) ? 'near'
    : distance < (old === 'mid' ? 145 : 130) ? 'mid' : 'far'
  return rider.simulationLevel
}

export function prepareRider(r, id) {
  if (id) profile(r)
  return {
    ...r, id, previous: r.distance, previousLane: r.lane, aim: r.lane, sideSpeed: 0,
    before: 0, accel: 0, cross: 0, position: 0, obstacle: null, headway: Infinity,
    nextDecision: 0, nextEffort: 0, lastEffort: 0, target: null, passing: null,
    state: 'START', since: 0, until: 0, neighbors: [], simulationLevel: 'near',
    group: id, wait: false, wheelSince: null, pull: 0, reason: '', tactic: 'cruise',
    tail: null, successor: null, pullLane: r.lane,
  }
}

const byPosition = (a, b) => a.position - b.position

function indexPack(pack, length) {
  const ordered = pack.ordered
  ordered.sort(byPosition)
  let start = 0
  for (let i = 0; i < ordered.length; i++) {
    const r = ordered[i]
    for (let j = i + 1; j < i + ordered.length; j++) {
      const o = ordered[j % ordered.length]
      const d = o.position - r.position + (j >= ordered.length ? length : 0)
      if (j === i + 1 && (d > 11 || Math.abs(o.speed - r.speed) > 3)) start = j % ordered.length
      if (d > 26) break
      r.neighbors.push(o)
      o.neighbors.push(r)
    }
  }
  let last, group
  for (let i = 0; i < ordered.length; i++) {
    const r = ordered[(i + start) % ordered.length]
    if (!last || gap(last.distance, r.distance, length) > 11 || Math.abs(last.speed - r.speed) > 3) group = r.id
    r.group = group
    last = r
  }
}

export function advancePack(pack, route, time, dt) {
  const length = route.isLoop === false ? Infinity : route.length
  const start = pack.debug ? performance.now() : 0
  const player = pack[0]
  for (const r of pack) {
    r.previousLane = r.lane
    r.previous = r.distance
    r.before = r.speed
    r.position = length === Infinity ? r.distance : r.distance - length * Math.floor(r.distance / length)
    r.neighbors.length = 0
    r.cross = pack.wind ? (pack.wind.z ?? 0) * r.road.dx - (pack.wind.x ?? 0) * r.road.dz : 0
    if (r !== player) levelFor(r, player, length)
  }
  indexPack(pack, length)
  for (const r of pack) sense(r, length)
  for (const r of pack) {
    if (r === player) {
      guidePlayer(r, length, time)
      continue
    }
    const interval = r.simulationLevel === 'near' ? 0 : r.simulationLevel === 'mid' ? .1 : .25
    if (time >= r.nextDecision) {
      decide(r, length, time)
      r.nextDecision = time + r.reaction * .45 + interval
    }
    if (time >= r.nextEffort) {
      effort(r, time, Math.max(dt, time - r.lastEffort), length)
      r.lastEffort = time
      r.nextEffort = time + interval
    }
  }
  if (pack.debug) pack.debug.ai += performance.now() - start
  for (const r of pack) steer(r, length, dt)
  for (const r of pack) {
    const before = r.speed
    advance(r, dt)
    if (r.obstacle) {
      const safe = safeGap(before)
      const cap = Math.max(0, r.obstacle.before + 1.28 * (r.headway - safe))
      if (r.speed > cap) {
        r.speed = Math.min(r.speed, Math.max(cap, before - dt * 4.3))
        r.distance = r.previous + (before + r.speed) * .5 * dt
      }
      const limit = r.previous + Math.max(0, r.headway - minGap)
      if (r.distance > limit) {
        r.distance = limit
        r.speed = Math.min(r.obstacle.before, r.speed)
      }
    }
    r.accel += ((r.speed - before) / dt - r.accel) * dt * 3
  }
}
