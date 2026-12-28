import { clamp } from '../math.js'
import { CDA, GRAVITY, ROLLING } from '../simulation/physics.js'

// Estimation explicite pour un capteur CSC seul. La vitesse d'un rouleau
// n'est jamais utilisée comme vitesse virtuelle ni comme compteur de sortie.
export function estimatePower(speed, cadence, mass) {
  if (speed == null && cadence == null) return null
  const v = speed == null ? cadence * 5.7 / 60 : speed / 3.6
  return clamp(v * (mass * GRAVITY * ROLLING + 0.5 * 1.225 * CDA * v * v) / 0.975, 0, 1800)
}

export class SensorSource {
  constructor(hub, options) {
    this.hub = hub
    this.options = options
    this.measured = false
    this.current = {}
  }

  refresh() {
    const data = this.hub.read()
    if (data.power != null) this.measured = true
    // Après la première puissance réelle, ne pas inventer de watts pendant
    // une coupure, même si le capteur de cadence continue à transmettre.
    if (!this.measured) {
      data.power = estimatePower(data.speed, data.cadence, this.options.body + this.options.bike)
      data.estimated = data.power != null
    }
    this.current = data
    return data.power != null
  }

  read() { return this.current }

  grade(percent) {
    const controller = this.hub.control
    controller?.setGrade(percent, this.options.intensity)
  }

  pause() { this.hub.neutral() }
}
