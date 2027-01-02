// Le format de session_data.data est lu directement par Hometraine.
// Les champs 3D supplémentaires restent dans le JSON, sans migration SQL.
const series = ['time', 'timestamps', 'watts', 'speed', 'cadence', 'heartRate',
  'distance', 'resistance', 'calories', 'altitude', 'grade']
const decimal = n => Math.round(n * 10) / 10

export function sessionId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 15) | 64
  bytes[8] = (bytes[8] & 63) | 128
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
  return [hex.slice(0,8), hex.slice(8,12), hex.slice(12,16), hex.slice(16,20), hex.slice(20)].join('-')
}

export class Recorder {
  constructor(profile = {}, demo = false) {
    this.profile = { ...profile }
    this.demo = demo
    this.id = sessionId()
    this.data = Object.fromEntries(series.map(name => [name, []]))
    this.active = this.reliable = this.maxSpeed = this.maxCadence = 0
    this.heart = this.heartTime = this.load = this.loadTime = 0
    this.maxHeart = this.maxLoad = this.energy = null
    this.ticks = 0
  }

  update(ride, dt) {
    this.start ??= Date.now()
    const { watts, speed } = ride.rider
    const { cadence, power, heartRate, resistance, calories } = ride.metrics
    if (watts > 0 || speed * 3.6 > .5) this.active += dt
    if (power != null || ride.metrics.speed != null) this.reliable += dt
    this.maxSpeed = Math.max(this.maxSpeed, speed * 3.6)
    this.maxCadence = Math.max(this.maxCadence, cadence ?? 0)
    if (heartRate > 0) {
      this.heart += heartRate * dt
      this.heartTime += dt
      this.maxHeart = Math.max(this.maxHeart ?? 0, heartRate)
    }
    if (Number.isFinite(resistance)) {
      this.load += resistance * dt
      this.loadTime += dt
      this.maxLoad = Math.max(this.maxLoad ?? -Infinity, resistance)
    }
    if (Number.isFinite(calories)) {
      // Un compteur FTMS peut déjà afficher des calories au départ ou
      // se remettre à zéro après reconnexion.
      this.energy = (this.energy ?? 0) + Math.max(0, calories - (this.lastEnergy ?? calories))
      this.lastEnergy = calories
    }
    if (++this.ticks % 60 === 0) this.sample(ride)
  }

  sample(ride) {
    const { data } = this
    const { rider, metrics } = ride
    const t = Math.round(ride.time * 1000) / 1000
    if (!t || data.time.at(-1) === t) return
    data.time.push(t)
    data.timestamps.push(new Date().toISOString())
    data.watts.push(metrics.power == null ? null : Math.round(metrics.power))
    data.speed.push(decimal(rider.speed * 3.6))
    data.cadence.push(metrics.cadence == null ? null : decimal(metrics.cadence))
    data.heartRate.push(metrics.heartRate == null ? null : Math.round(metrics.heartRate))
    data.distance.push(decimal(rider.distance))
    data.resistance.push(metrics.resistance ?? null)
    data.calories.push(metrics.calories == null ? null : this.energy)
    data.altitude.push(decimal(rider.road.altitude ?? rider.road.y))
    data.grade.push(decimal(rider.road.grade))
  }

  finish(ride) {
    this.sample(ride)
    const stats = ride.summary()
    const work = Math.round(ride.joules / 1000)
    const summary = {
      id: this.id, owner_id: this.profile.owner_id ?? null, profile_id: this.profile.id || 'guest',
      activity_type: 'cycling',
      started_at: new Date(this.start ?? Date.now()).toISOString(), ended_at: new Date().toISOString(),
      duration_seconds: Math.round(stats.time), active_duration_seconds: Math.round(this.active),
      reliable_data_seconds: Math.round(this.reliable), distance_meters: stats.distance,
      avg_power_watts: stats.power != null ? Math.round(stats.power) : null,
      max_power_watts: stats.maxPower != null ? Math.round(stats.maxPower) : null,
      avg_speed_kmh: stats.time > 0 ? decimal(3.6 * stats.distance / stats.time) : 0,
      max_speed_kmh: decimal(this.maxSpeed),
      avg_cadence_rpm: stats.cadence != null ? Math.round(stats.cadence) : null,
      max_cadence_rpm: this.maxCadence ? Math.round(this.maxCadence) : stats.cadence == null ? null : 0,
      total_work_kj: work, energy_kcal: this.energy ?? work,
      calories_source: this.energy == null ? 'estimated_from_work' : 'measured',
      avg_resistance_level: this.loadTime ? decimal(this.load / this.loadTime) : null,
      max_resistance_level: this.maxLoad,
      avg_heart_rate_bpm: this.heartTime ? Math.round(this.heart / this.heartTime) : null,
      max_heart_rate_bpm: this.maxHeart == null ? null : Math.round(this.maxHeart),
      workout_id: ride.workout?.id ?? null,
      workout_name: ride.workout ? 'COL. · ' + ride.workout.name : 'COL. · ' + ride.route.name,
      ftp_at_session_watts: this.profile.ftp_watts || null,
      feedback_rating: null, feedback_at: null,
    }
    this.data.velosim = { circuit: ride.route.id, completed: ride.finished, gain: stats.gain, demo: this.demo, estimated: stats.usedEstimation }
    if (ride.route.id === 'riviera') this.data.velosim.mask = ride.route.mask ?? 0
    return { summary, data: this.data, eligible: this.active + 1e-8 >= 10 }
  }
}
