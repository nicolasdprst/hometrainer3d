import { clamp, mix, TAU } from '../math.js'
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
const minGap = 2.32
const clearance = 0.97

export function botSpecs(options = {}, length) {
  const legacy = Number.isFinite(options.count) && options.populationSize == null && options.autoPopulation !== true
  const target = legacy && levels.find(level => level.id === options.level)
  const requested = Math.round(options.populationSize ?? (legacy ? options.count : length / 210))
  const total = clamp(requested, legacy ? 0 : 12, 96)
  const seed = options.seed ?? 0x5e1b51
  let state = seed >>> 0
  const random = () => ((state = Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296
  const spacing = length / total
  return Array.from({ length: total }, (_, index) => {
    // Regroupements réalistes en pelotons (6 coureurs) pour autoPopulation.
    const groupSize = 6
    const groupIndex = Math.floor(index / groupSize)
    const inGroup = index % groupSize
    const groupBase = groupIndex * spacing * groupSize
    const autoDistance = [28, 34, 40, length - 38][index] ?? (groupBase + inGroup * (3.6 + random() * 2.2) + (random() - 0.5) * 1.2) % length
    const distance = legacy ? 43 + spacing * index : autoDistance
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

function effort(bot, time, player, length, dt) {
  const { phase, personalPace, road, index, speed } = bot
  const tempo = 0.061 * Math.sin(time / 7.3 + phase) + 0.084 * Math.sin(time / 21.3 + 2.5 * phase)
  const attack = 0.18 * Math.max(0, Math.sin(time / 13.8 + phase * 2)) ** 6
  const relief = clamp(road.grade * 0.017, -0.26, 0.085)
  const coasting = speed > 15.1 && road.grade < -4.4

  if (coasting) {
    bot.watts = 0
    bot.cadence = 0
    bot.stamina = Math.min(1, bot.stamina + dt * 0.05)
    return
  }

  let watts = personalPace * (1 + tempo + attack + relief)
  let cadence = (78 + index % 4 * 3 + 35 * tempo - 1.24 * road.grade) * Math.min(1, speed / 3)

  if (bot.simulationLevel === 'near' && !bot.legacy && player) {
    if (time < bot.blownUntil) {
      bot.tactic = 'blown'
      watts = personalPace * 0.56
      cadence = 62 * Math.min(1, speed / 3)
    } else {
      const toPlayer = gap(bot.distance, player.distance, length)
      if (bot.tactic === 'blown') bot.tactic = 'cruise'

      // Attaque dans les côtes pour les profils grimpeurs / expérimentés
      if (road.grade > 3.2 && bot.stamina > 0.55 &&
          (bot.type === 'experienced' || bot.type === 'fast' || bot.type === 'sporty') &&
          time >= bot.tacticUntil && Math.sin(time / 10.5 + phase * 1.7) > 0.72) {
        bot.tactic = 'attack'
        bot.tacticUntil = time + 7 + (index % 4) * 1.5
      }

      if (bot.tactic === 'attack' && time < bot.tacticUntil) {
        watts = personalPace * (1.28 + 0.08 * Math.sin(time * 2 + phase))
        cadence = 88 * Math.min(1, speed / 3)
      } else if (bot.tactic === 'relay' && time < bot.tacticUntil) {
        watts = personalPace * (toPlayer > -4.5 ? 1.19 : 1.10)
        cadence = 85 * Math.min(1, speed / 3)
      } else if (bot.type !== 'beginner' && bot.stamina > 0.04 && player.speed > 5 &&
          toPlayer > 1.8 && toPlayer < 16 && player.watts > personalPace * 0.85) {
        bot.draftTime += dt
        if (bot.draftTime > 7 && bot.stamina > 0.62 && index % 3 !== 0 &&
            (bot.type === 'sporty' || bot.type === 'experienced' || bot.type === 'fast')) {
          bot.tactic = 'relay'
          bot.tacticUntil = time + 9
          bot.draftTime = 0
          watts = personalPace * 1.19
        } else {
          bot.tactic = 'wheel'
          const chase = player.watts * (0.94 - bot.draft * 0.25) + (toPlayer - 3.6) * 12
          watts = clamp(chase, personalPace * 0.75, personalPace * 1.38)
        }
      } else {
        bot.draftTime = Math.max(0, bot.draftTime - dt * 0.5)
        if (time >= bot.tacticUntil) bot.tactic = 'cruise'
      }
    }

    const ratio = watts / personalPace
    if (ratio > 1.1) {
      bot.stamina = Math.max(0, bot.stamina - ((ratio - 1.08) ** 2) * dt * 0.55)
    } else {
      bot.stamina = Math.min(1, bot.stamina + (1.05 - Math.min(1.05, ratio)) * dt * 0.045)
    }
    if (bot.stamina <= 0.04 && time >= bot.blownUntil) {
      bot.blownUntil = time + 14
      bot.tactic = 'blown'
      watts = personalPace * 0.56
    }
  }

  bot.watts = watts
  bot.cadence = cadence
}

// Écart signé par le trajet le plus court, y compris au passage de la ligne.
export function gap(from, to, length) {
  const delta = to - from
  return delta - length * Math.round(delta / length)
}

// Fraction de la traînée aérodynamique évitée, jamais de la puissance.
export function slipstream(meters, lateral, speed) {
  if (meters < 1.7 || meters >= 14) return 0
  const alignment = Math.max(0, 1 - (lateral / (0.77 + meters * 0.039)) ** 2)
  const falloff = Math.exp(-Math.max(0, meters - 2.2) / 5.5) * Math.min(1, (14 - meters) / 4)
  return 0.37 * falloff * alignment * Math.min(1, speed / 5)
}

function occupies(other, lane) {
  const lateral = lines[lane]
  const end = lines[other.line]
  return lateral >= Math.min(other.lane, end) - clearance && lateral <= Math.max(other.lane, end) + clearance
}

function freeLine(rider, lane, pack, length) {
  if (lane < 0 || lane >= lines.length) return false
  for (const other of pack) {
    if (rider === other || !occupies(other, lane)) continue
    const distance = gap(rider.distance, other.distance, length)
    const closing = (rider.speed - other.speed) * Math.sign(distance)
    if (Math.abs(distance) < 3.0 + Math.max(0, closing) * 2.1) return false
  }
  return true
}

function chooseLine(rider, pack, length, time, player) {
  if (rider.lane !== lines[rider.line] || time < rider.nextDecision) return
  rider.nextDecision = time + 0.24
  let pass = false
  for (const other of pack) {
    if (rider === other || !occupies(other, rider.line)) continue
    const distance = gap(rider.distance, other.distance, length)
    const closing = rider.speed - other.speed
    if (distance > 0 && distance < 4.4 + Math.max(0, closing) * 2.4 &&
        (closing > 0.2 || (distance < 3.6 && rider.watts > other.watts + 5))) {
      pass = true
      break
    }
  }
  let target = rider.line
  if (pass) {
    for (const side of [-1, 1]) {
      if (freeLine(rider, rider.line + side, pack, length)) { target += side; break }
    }
  } else if (rider !== player && !rider.legacy && rider.simulationLevel !== 'far') {
    let desired = null
    if (rider.tactic === 'blown') {
      desired = lines.length - 1
    } else if (rider.tactic === 'wheel' || rider.tactic === 'relay') {
      desired = player.line
    } else {
      // File indienne à haute vitesse, ou peloton compact à 2 de front (files 2 et 3).
      let closestAhead = null, bestGap = 15
      for (const other of pack) {
        if (other === rider) continue
        const d = gap(rider.distance, other.distance, length)
        if (d > 2.4 && d < bestGap) {
          bestGap = d
          closestAhead = other
        }
      }
      if (closestAhead && rider.speed > 10.2) desired = closestAhead.line
      else if (closestAhead && bestGap < 7) desired = rider.index % 2 === 0 ? 3 : 2
      else if (time > rider.hold) desired = rider.home
    }
    if (desired != null && desired !== rider.line) {
      const adjacent = rider.line + Math.sign(desired - rider.line)
      if (freeLine(rider, adjacent, pack, length)) target = adjacent
    }
  } else if (time > rider.hold && rider.line !== rider.home) {
    const adjacent = rider.line + Math.sign(rider.home - rider.line)
    if (freeLine(rider, adjacent, pack, length)) target = adjacent
  }
  if (target !== rider.line) {
    rider.from = rider.lane
    rider.fraction = 0
    rider.line = target
    rider.hold = time + 5.5
  }
}

function steer(rider, pack, length, dt) {
  rider.sideSpeed = 0
  if (rider.lane === lines[rider.line]) return
  const k = Math.min(1, rider.fraction + dt * 0.56)
  const next = k === 1 ? lines[rider.line] : mix(rider.from, lines[rider.line], k * k * (3 - 2 * k))
  for (const other of pack) {
    if (other === rider) continue
    const separation = Math.abs(next - other.lane)
    if (separation >= clearance || separation >= Math.abs(rider.lane - other.lane)) continue
    if (Math.abs(gap(rider.distance, other.distance, length)) < minGap + 0.6) return
  }
  rider.sideSpeed = (next - rider.lane) / dt
  rider.fraction = k
  rider.lane = next
}

export function preparePack(pack) {
  for (const rider of pack) {
    rider.home = rider.line = lines.indexOf(rider.lane)
    rider.nextDecision = 0
    rider.hold = 0
    rider.previous = rider.distance
    rider.neighbors = []
    rider.stamina = 1
    rider.blownUntil = 0
    rider.draftTime = 0
    rider.tactic = 'cruise'
    rider.tacticUntil = 0
  }
}

function levelFor(rider, player, length) {
  if (rider.legacy) return rider.simulationLevel = 'near'
  const distance = Math.abs(gap(rider.distance, player.distance, length))
  const old = rider.simulationLevel
  // Hysteresis prevents visible quality changes at a boundary.
  rider.simulationLevel = distance < (old === 'near' ? 42 : 34) ? 'near'
    : distance < (old === 'mid' ? 145 : 130) ? 'mid' : 'far'
  return rider.simulationLevel
}

// Même physique pour tout le monde. Les décisions de dépassement anticipent
// les vitesses relatives. Le dernier garde-fou borne le déplacement de ce
// pas, même en cas d'arrêt brutal ou d'arrivée d'un autre tour.
export function advancePack(pack, route, time, dt) {
  const player = pack[0]
  const ordered = pack.ordered ??= pack.slice()
  for (const rider of pack) {
    rider.previous = rider.distance
    rider.position = rider.distance - route.length * Math.floor(rider.distance / route.length)
    rider.neighbors.length = 0
    if (rider !== player) {
      levelFor(rider, player, route.length)
      if (time >= (rider.nextEffort ?? 0) || rider.simulationLevel === 'near') {
        const stepDt = rider.simulationLevel === 'near' ? dt : (rider.simulationLevel === 'mid' ? 0.1 : 0.5)
        effort(rider, time, player, route.length, stepDt)
        rider.nextEffort = time + (rider.simulationLevel === 'far' ? .5 : .1)
      }
    }
  }
  ordered.sort((a, b) => a.position - b.position)
  // Fenêtre circulaire, joueur compris. Conserver les positions du début du pas.
  for (let i = 0; i < ordered.length; i++) {
    const rider = ordered[i]
    for (let j = i + 1; j < i + ordered.length; j++) {
      const other = ordered[j % ordered.length]
      const ahead = other.position - rider.position + (j >= ordered.length ? route.length : 0)
      if (ahead > 80) break
      rider.neighbors.push(other)
      other.neighbors.push(rider)
    }
  }
  for (const rider of pack) {
    const neighbors = rider.neighbors
    chooseLine(rider, neighbors, route.length, time, player)
    steer(rider, neighbors, route.length, dt)
  }
  for (const rider of pack) {
    rider.draft = 0
    let leader = null, headway = Infinity
    const neighbors = rider.neighbors
    for (const other of neighbors) {
      if (rider === other) continue
      const meters = gap(rider.previous, other.previous, route.length)
      if (meters <= 0) continue
      const lateral = Math.abs(other.lane - rider.lane)
      if (meters < 14) rider.draft = Math.max(rider.draft, slipstream(meters, lateral, other.speed))
      if (lateral < clearance && meters < headway) {
        leader = other
        headway = meters
      }
    }
    const before = rider.speed
    advance(rider, dt)
    if (!leader) continue
    const safe = minGap + 0.25 + 0.052 * rider.speed
    const maxSpeed = Math.max(0, leader.speed + 1.28 * (headway - safe))
    if (rider.speed > maxSpeed) {
      rider.speed = Math.max(maxSpeed, before - dt * 4.3)
      rider.distance = rider.previous + (before + rider.speed) * 0.5 * dt
    }
    const limit = rider.previous + Math.max(0, headway - minGap)
    if (rider.distance > limit) {
      rider.distance = limit
      rider.speed = Math.min(leader.speed, rider.speed)
    }
  }
}
