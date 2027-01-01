import { clamp, damp } from '../math.js'
import { requiredPower } from '../simulation/physics.js'
import { BIKE_LENGTH } from '../simulation/ride.js'
import { gap } from '../simulation/wheels.js'
import { number, setText } from './format.js'

// Profil de 48 unités, de pneu à pneu. La couleur identifie le coureur.
const bike = `
  <g fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round">
    <g stroke-width="1.8">
      <circle cx="10" cy="33" r="9"/><circle cx="38" cy="33" r="9"/>
      <path d="M10 33 18 20 22 34Z M18 20 33 19 22 34 M38 33 32 16H37q4 0 1 4M14 16h6m-3 0 1 4"/>
    </g>
    <path d="M18 15 16 24 21 29" stroke-width="3.7" opacity=".55"/>
    <path d="M18 15 27 23 23 36h3" stroke-width="3.7"/>
    <path d="M18 14Q23 6 30 8" stroke-width="6.5"/>
    <path d="M30 8 32 14 37 16" stroke-width="3"/>
    <circle cx="35" cy="5" r="3.6" fill="currentColor"/>
  </g>`

export const wheelGuide = `
  <div class="wheel-guide ride-panel" hidden role="group" aria-label="Suivi de roue">
    <div><span>Aspiration</span><strong data-value="shelter"></strong></div>
    <svg viewBox="0 0 190 64" aria-label="Distance entre votre roue avant et la roue arrière du cycliste devant vous" role="img">
      <path d="M1 43H189" stroke="currentColor" opacity=".22"/>
      <path d="M24 33H166" stroke="var(--sage)" stroke-dasharray="3 4" opacity=".6" data-gap-line/>
      <g class="my-bike">${bike}</g>
      <g class="lead-bike">${bike}</g>
      <text x="95" y="60" fill="currentColor" text-anchor="middle" data-value="wheelGap"></text>
    </svg>
    <div><span>À viser</span><strong data-value="holdWatts"></strong></div>
  </div>`

export function createWheelGuide(el, fields) {
  const playerBike = el.querySelector('.my-bike')
  const leadBike = el.querySelector('.lead-bike')
  const line = el.querySelector('[data-gap-line]')
  let last, lastTime, watts
  return ({ rider, route, time }) => {
    const leader = rider.target ?? rider.obstacle
    const meters = leader ? gap(rider.distance, leader.distance, route.isLoop ? route.length : Infinity) : Infinity
    el.hidden = !!rider.passing || meters < BIKE_LENGTH || meters > 16 || leader?.speed < .5
    if (el.hidden) {
      last = null
      return
    }

    // Échelle comprimée au loin pour mieux lire les derniers mètres.
    const space = meters - BIKE_LENGTH
    const offset = 45 * Math.sqrt(clamp(space / (16 - BIKE_LENGTH), 0, 1))
    playerBike.style.transform = `translateX(${47 - offset}px)`
    leadBike.style.transform = `translateX(${95 + offset}px)`
    line.setAttribute('d', `M${95 - offset} 33h${2 * offset}`)
    setText(fields.wheelGap, number(space, 1) + ' m')
    const percent = Math.round(rider.draft * 100)
    setText(fields.shelter, (percent ? '−' : '') + percent + ' %')

    // Tenir la vitesse du meneur avec l'abri actuel, sans imposer de rattrapage.
    const target = Math.max(0, requiredPower(rider, leader.accel, rider.draft, leader.speed))
    watts = leader === last ? damp(watts, target, 1.6, time - lastTime) : target
    setText(fields.holdWatts, Math.round(watts / 5) * 5 + ' W')
    lastTime = time
    last = leader
  }
}
