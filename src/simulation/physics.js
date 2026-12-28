import { clamp } from '../math.js'

export const GRAVITY = 9.80665
export const ROLLING = 0.004
export const CDA = 0.32
const DRIVE_EFFICIENCY = 0.975
const WHEEL_INERTIA_KG = 1.45

// Tous les calculs sont en SI. grade est la pente en pourcentage.
// La limite de traction évite la singularité P/v au démarrage.
export function acceleration(speed, watts, mass, grade, altitude, draft = 0) {
  const angle = Math.atan(grade / 100)
  const airDensity = 1.225 * Math.exp(-altitude / 8500)
  const rolling = mass * GRAVITY * ROLLING * Math.cos(angle)
  const gravity = mass * GRAVITY * Math.sin(angle)
  const drag = 0.5 * airDensity * CDA * speed ** 2 * (1 - clamp(draft, 0, 0.45))
  const drive = Math.min(290, DRIVE_EFFICIENCY * Math.max(watts, 0) / Math.max(1.25, speed))
  return (drive - rolling - gravity - drag) / (mass + WHEEL_INERTIA_KG)
}

export function advance(rider, dt) {
  const { speed, watts, mass, road, draft } = rider
  const a = acceleration(speed, watts, mass, road.grade, road.y, draft)
  rider.speed = Math.max(0, speed + a * dt)
  rider.distance += 0.5 * (speed + rider.speed) * dt
}
