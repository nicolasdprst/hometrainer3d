import { clamp } from '../math.js'
import { acceleration, requiredPower } from './physics.js'
import { align, exitLane, findWheel, gap, safeGap } from './wheels.js'

export function profile(r) {
  const skill = clamp(1 - r.decisionInterval / 2, 0, 1)
  r.ftp = r.personalPace * 1.08
  r.maxPower = r.ftp * (2 + skill)
  r.capacity = 11000 + 9000 * skill
  r.endurance = .75 + skill * .4
  r.recovery = .5 + (r.index % 7) * .09
  r.aggression = skill * (.65 + .35 * Math.sin(r.phase))
  r.cooperation = .35 + .6 * Math.abs(Math.cos(r.phase))
  r.reaction = .2 + r.decisionInterval * .32
  r.fatigue = 0
  r.stamina = 1
  r.nextAttack = 32 + r.index % 11 * 7
  r.nextRelay = 0
}

const labels = { FOLLOW_WHEEL: 'wheel', TAKE_RELAY: 'relay', ATTACK: 'attack', DROPPED: 'blown' }

function enter(r, state, time, duration) {
  if (state === r.state) return
  r.state = state
  r.tactic = labels[state] ?? state.toLowerCase()
  r.since = time
  r.until = time + duration
  if (state === 'LEAD') {
    r.pull = (12 + 25 * r.cooperation) * r.stamina * clamp(r.ftp / 230, .7, 1.4)
  }
}

function pass(r, o, length, time, state, reason) {
  const lane = exitLane(r, length, o)
  if (lane == null) { r.reason = 'passage bloqué'; return false }
  r.aim = lane
  r.target = null
  r.reason = reason
  r.passing = o
  enter(r, state, time, state === 'ATTACK' ? 9 : 14)
  return true
}

export function decide(r, length, time) {
  if (r.stamina <= .09 || r.fatigue > .92) {
    enter(r, 'DROPPED', time, 14)
    r.watts = Math.min(r.watts, r.ftp * .54)
    r.target = r.passing = null
    return
  }
  if (r.state === 'DROPPED' && time < r.until) return
  const o = r.obstacle
  const elapsed = time - r.since
  if (r.passing) {
    const d = gap(r.distance, r.passing.distance, length)
    if (time < r.until && (d > -3.4 || r.state === 'ATTACK')) return
    if (d <= -3.4 && r.state === 'TAKE_RELAY') r.aim = r.passing.lane
    r.passing = null
    enter(r, 'LEAD', time, 3)
    return
  }
  if (r.state === 'ATTACK' && time < r.until) return
  if (r.state === 'FOLLOW_WHEEL' && time < r.until && r.target &&
      gap(r.distance, r.target.distance, length) > 2 && r.target.state === 'FOLLOW_WHEEL') {
    align(r, length)
    return
  }
  if (r.state === 'ROTATE_BACK') {
    const tail = gap(r.distance, r.tail?.distance ?? r.distance + 12, length)
    if (tail < 3 && time < r.until) return
    enter(r, 'RECOVER', time, 8)
    r.nextRelay = time + 19
    r.aim = r.lane
  }
  if (r.state === 'TAKE_RELAY' && time < r.until) return
  if (r.state === 'LEAD' && time < r.until && !o) return

  let behind = null, rear = 0, attack = null
  for (const n of r.neighbors) {
    const d = gap(r.distance, n.distance, length)
    if (d > 0 && d < 24 && (n.state === 'ATTACK' || n.speed > r.speed + 1.6)) attack = n
    if (d < rear && d > -26 && n.group === r.group && n.state !== 'ROTATE_BACK') {
      behind = n
      rear = d
    }
  }
  if (o && r.headway < 5 + 2.4 * (r.speed - o.speed) && r.speed > o.speed + 1.8 &&
      pass(r, o, length, time, 'OVERTAKE', 'vitesse relative')) return

  const wheel = findWheel(r, length)
  if (wheel?.state === 'ATTACK') attack = wheel
  if (r.state === 'RECOVER' && time < r.until) {
    r.target = wheel
    if (wheel) align(r, length)
    return
  }
  if (attack && r.stamina > .4 && r.aggression > .24) {
    r.target = wheel ?? attack
    align(r, length)
    enter(r, 'CHASE', time, 4)
    return
  }
  if (r.state === 'CHASE' && time < r.until && r.target &&
      gap(r.distance, r.target.distance, length) > 2) return
  if (time >= r.nextAttack && r.aggression > .48 && r.stamina > .65 &&
      (r.road.grade > 3 || (behind && r.aggression > .66))) {
    r.nextAttack = time + 105
    if (!wheel && !o) {
      r.target = null
      enter(r, 'ATTACK', time, 9)
      return
    }
    if (wheel && pass(r, wheel, length, time, 'ATTACK', 'attaque')) return
  }
  const old = r.target
  r.target = wheel
  if (wheel) {
    if (old !== wheel || r.wheelSince == null) r.wheelSince = time
    const relay = wheel.id === 0 && time >= r.nextRelay && r.cooperation > .55 &&
      time - r.wheelSince > 13 + 13 * r.cooperation && r.stamina > .6 && r.watts < r.ftp
    const faster = time - r.wheelSince > 7 && r.road.grade > -2 &&
      acceleration(r.speed, r.personalPace, r.mass, r.road.grade, r.road.altitude ?? r.road.y, 0, r.road.rolling) > .085
    if ((relay || faster) && pass(r, wheel, length, time, relay ? 'TAKE_RELAY' : 'OVERTAKE',
      relay ? 'relais joueur' : 'rythme faible')) return
    align(r, length)
    enter(r, 'FOLLOW_WHEEL', time, 2)
    return
  }
  if (old?.state === 'ROTATE_BACK' && old.successor === r) {
    r.aim = old.pullLane
    enter(r, 'TAKE_RELAY', time, 5)
    return
  }
  if (r.state === 'LEAD' && elapsed > r.pull && behind && r.speed > 4) {
    const next = r.neighbors.find(n => n.target === r && n.state === 'FOLLOW_WHEEL')
    const lane = next && (next.id !== 0 || behind !== next) ? exitLane(r, length) : null
    if (lane != null) {
      r.pullLane = r.lane
      r.aim = lane
      r.tail = behind
      r.successor = next
      r.reason = 'fin de relais'
      enter(r, 'ROTATE_BACK', time, 24)
      return
    }
  }
  if (old && gap(r.distance, old.distance, length) > 11 && r.watts > r.ftp) {
    enter(r, 'DROPPED', time, 10)
    return
  }
  enter(r, 'LEAD', time, 3)
  r.wait = !!behind && rear < -6 && rear > -11 && r.cooperation > .72 && behind.speed < r.speed
}

export function effort(r, time, dt, length) {
  const { speed, road, ftp, state, target } = r
  let watts = r.personalPace * (1 + clamp(road.grade * .012, -.24, .08) + .025 * Math.sin(time / 15 + r.phase))
  if (state === 'DROPPED') watts = ftp * .54
  else if (state === 'ATTACK') watts = ftp * 1.7
  else if (state === 'OVERTAKE' || state === 'TAKE_RELAY') watts = ftp * 1.26
  else if (state === 'ROTATE_BACK') {
    if (Math.abs(r.lane - r.pullLane) >= .98) watts *= .66
  } else if (target) {
    // Puissance requise pour suivre la vitesse du groupe, limitée par les réserves.
    const delta = gap(r.distance, target.distance, length) - safeGap(speed) - .22
    const desired = .16 * delta + .78 * (target.speed - speed) + target.accel * .65
    const cap = state === 'CHASE' ? 1.55 : state === 'RECOVER' ? .92 : 1.26
    watts = clamp(requiredPower(r, desired), 0, ftp * cap)
  } else if (state === 'RECOVER') watts *= .8
  else if (r.wait) watts *= .89
  if (speed > 15.1 && road.grade < -4.4) watts = 0
  r.watts += (clamp(watts, 0, r.maxPower * (1 - .5 * r.fatigue)) - r.watts) * Math.min(1, dt / r.reaction)
  r.cadence = r.watts < 8 ? 0 : (78 + r.index % 4 * 3 - road.grade + 9 * (r.watts / ftp - 1)) * Math.min(1, speed / 3)
  const excess = r.watts - ftp * (1 - .24 * r.fatigue)
  r.stamina = clamp(r.stamina - dt * excess * (excess > 0 ? 1 : r.recovery) / r.capacity, 0, 1)
  r.fatigue = clamp(r.fatigue + dt * ((r.watts / ftp) ** 2 - .52) / (1800 * r.endurance), 0, 1)
}
