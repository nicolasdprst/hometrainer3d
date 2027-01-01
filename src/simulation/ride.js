import { Recorder } from '../sessions/recorder.js'
import { climateAt } from './climate.js'
import { advancePack, botSpecs, prepareRider } from './peloton.js'
import { damp, mod, TAU } from '../math.js'

export const TICK = 1 / 60
export const WHEEL_RADIUS = 0.342
export const FRONT_AXLE = .535
export const REAR_AXLE = .49
export const BIKE_LENGTH = FRONT_AXLE + REAR_AXLE + 2 * WHEEL_RADIUS

export function riderAt(route, mass, distance, lane) {
  return {
    mass, distance, lane, speed: 0, watts: 0, cadence: 0, draft: 0,
    crank: 0, wheel: 0, road: route.at(distance, lane),
  }
}

export function updatePose(route, rider, previousDistance, dt) {
  route.at(rider.distance, rider.lane, rider.road)
  rider.crank = mod(rider.crank + dt * rider.cadence * TAU / 60, TAU)
  rider.wheel = mod(rider.wheel + (rider.distance - previousDistance) / WHEEL_RADIUS, TAU)
}

// Contrat d'entrée commun quel que soit le fournisseur des mesures.
export class DemoSource {
  constructor(watts = 200, readHeartRate = null) {
    this.watts = watts
    this.cadence = 0
    this.heartRate = 94
    this.readHeartRate = readHeartRate
  }

  read(dt) {
    const power = this.watts
    const target = power > 0 ? 53 + 0.16 * Math.min(power, 340) + 0.03 * Math.max(0, power - 340) : 0
    this.cadence = damp(this.cadence, target, 2.4, dt)
    this.heartRate = damp(this.heartRate, 78 + 115 * (1 - Math.exp(-power / 275)), 0.06, dt)
    const measuredHr = this.readHeartRate?.()
    return { power, cadence: this.cadence, heartRate: measuredHr ?? this.heartRate }
  }
}

export class Ride {
  constructor(route, options, source) {
    this.route = route
    this.workout = options.workout ?? null
    this.source = source
    this.recorder = new Recorder(options.profile, source instanceof DemoSource)
    this.rider = prepareRider(riderAt(route, options.body + options.bike, 0, 0.9), 0)
    this.rider.body = options.body
    this.bots = botSpecs(options, route.length).map(spec => prepareRider({
      ...riderAt(route, spec.mass, spec.distance, spec.lane), ...spec,
    }, spec.index + 1))
    if (route.isLoop === false) {
      for (const bot of this.bots) {
        bot.distance = Math.min(route.length, bot.index < 6 ? 4 + bot.index * 4 : (bot.index - 4) * route.length / this.bots.length)
        route.at(bot.distance, bot.lane, bot.road)
      }
    }
    this.pack = [this.rider, ...this.bots]
    for (const bot of this.bots) {
      // Les autres coureurs sont déjà en mouvement à notre départ.
      bot.speed = 9.1 * (bot.personalPace / 190) ** .34 / (1 + Math.max(-.37, bot.road.grade * .145))
    }
    this.pack.ordered = this.pack.slice()
    this.pack.wind = options.wind ?? route.wind
    this.started = false
    this.time = 0
    this.workoutTime = 0
    this.gain = 0
    this.joules = 0
    this.powerTime = 0
    this.maxPower = 0
    this.cadenceSum = 0
    this.cadenceTime = 0
    this.metrics = {}
    this.paused = false
    this.finished = false
    this.remainder = 0
  }

  get climate() {
    if (this.climateTime !== this.time) {
      this.climateTime = this.time
      this.sky = climateAt(this.route.id, this.time, this.rider.road.y)
    }
    return this.sky
  }

  advance(seconds) {
    if (this.finished || this.paused || !Number.isFinite(seconds) || seconds <= 0) return
    // Compter les pas entiers une fois. La marge de 10⁻⁹ pas absorbe
    // les erreurs d'arrondi des fréquences non multiples de 60 Hz.
    const accumulated = this.remainder + seconds
    const steps = Math.floor(accumulated / TICK + 1e-9)
    this.remainder = Math.max(0, accumulated - steps * TICK)
    for (let i = 0; i < steps && !this.finished; i++) this.step(TICK)
  }

  step(dt) {
    if (this.finished) return
    const debug = this.pack.debug
    const begin = debug ? performance.now() : 0
    const rider = this.rider
    if (!this.started && this.route.isLoop === false) {
      this.started = true
      this.onLandmark?.(this.route.landmarks?.[0])
    }
    const height = rider.road.y
    this.metrics = this.source.read(dt, this)
    const { power, cadence } = this.metrics
    rider.watts = Math.max(0, power ?? 0)
    rider.cadence = cadence ?? (rider.watts > 0 ? Math.min(97, 52 + rider.watts * 0.145) : 0)
    advancePack(this.pack, this.route, this.time, dt)
    if (this.route.isLoop === false) {
      const end = this.route.length
      for (let i = this.pack.length - 1; i >= 0; i--) {
        const r = this.pack[i]
        if (r.distance < end) continue
        if (r === rider) {
          dt *= (end - r.previous) / (r.distance - r.previous || 1)
          this.finished = true
        } else {
          this.pack.splice(i, 1)
          this.pack.ordered.splice(this.pack.ordered.indexOf(r), 1)
          for (const other of this.pack) {
            for (const key of ['target','passing','tail']) if (other[key] === r) other[key] = null
          }
        }
        r.distance = end
        r.speed = 0
        r.finished = true
        this.route.at(end, r.lane, r.road)
      }
    }
    for (const cyclist of this.pack) updatePose(this.route, cyclist, cyclist.previous, dt)

    this.time += dt
    if (this.onLandmark && this.route.isLoop === false) {
      for (const mark of this.route.landmarks ?? [])
        if (rider.previous < mark.distanceM && rider.distance >= mark.distanceM) this.onLandmark(mark)
    }
    if (this.workout) this.workoutTime += dt
    this.gain += Math.max(0, rider.road.y - height)
    if (power != null) {
      if (this.metrics.estimated) this.usedEstimation = true
      this.joules += rider.watts * dt
      this.powerTime += dt
      this.maxPower = Math.max(this.maxPower, rider.watts)
    }
    if (cadence > 0) {
      this.cadenceSum += cadence * dt
      this.cadenceTime += dt
    }
    this.recorder.update(this, dt)
    if (debug) { debug.ms += performance.now() - begin; debug.steps++ }
  }

  summary() {
    return {
      usedEstimation: Boolean(this.usedEstimation),
      time: this.time, distance: this.rider.distance, gain: this.gain,
      power: this.powerTime ? this.joules / this.powerTime : null,
      maxPower: this.powerTime ? this.maxPower : null,
      cadence: this.cadenceTime ? this.cadenceSum / this.cadenceTime : null,
    }
  }
}
