import { clamp, mix, mod } from '../math.js'

// Une journée virtuelle toutes les 30 minutes de pédalage. L'horloge de
// la sortie se fige en pause et continue indépendamment du nombre de tours.
export const DAY_SECONDS = 1800
const departure = { riviera: 16.95, forest: 6.45, alpine: 10.25 }

// Heures locales et couleurs repères. L'éclairage se déplace également
// entre deux repères de même couleur.
const daylight = [
  [0, 'night'], [4.85, 'night'], [6.25, 'dawn'], [8.6, 'day'],
  [16.4, 'day'], [18.5, 'dusk'], [20.2, 'night'], [24, 'night'],
]

// Repères en secondes actives par région. Des périodes différentes évitent
// de reproduire la même météo à chaque passage à la même heure.
const fronts = {
  riviera: [
    [0, 'clear'], [72, 'clear'], [173, 'clouds'], [226, 'rain'], [274, 'rain'],
    [335, 'clouds'], [429, 'clear'], [525, 'clear'], [652, 'mist'],
    [737, 'clouds'], [832, 'clear'], [980, 'clear'],
  ],
  forest: [
    [0, 'mist'], [85, 'clear'], [149, 'clear'], [223, 'clouds'],
    [312, 'rain'], [367, 'rain'], [421, 'mist'], [523, 'clear'],
    [606, 'clouds'], [720, 'clear'], [842, 'mist'],
  ],
  alpine: [
    [0, 'clear'], [85, 'clouds'], [153, 'snow'], [206, 'snow'],
    [275, 'mist'], [368, 'clear'], [503, 'clear'], [574, 'clouds'],
    [644, 'rain'], [733, 'clouds'], [843, 'clear'], [928, 'clear'],
  ],
}

// Couverture nuageuse, lumière directe, diffusion, brouillard, brume, pluie, neige.
const skies = {
  clear: [0, 1, 1, 0, 0, 0, 0],
  clouds: [.69, .53, 1.28, .0058, .37, 0, 0],
  mist: [.46, .61, 1.25, .018, .87, 0, 0],
  rain: [.94, .28, 1.21, .012, .5, 1, 0],
  snow: [.79, .39, 1.47, .014, .42, 0, 1],
}

export const smooth = t => t * t * (3 - 2 * t)

function span(keys, value) {
  let i = 1
  while (value > keys[i][0]) i++
  const [a, from] = keys[i - 1], [b, to] = keys[i]
  return { from, to, t: smooth((value - a) / (b - a)) }
}

export function climateAt(id, seconds, altitude) {
  const hour = mod((departure[id] ?? 8) + seconds * 24 / DAY_SECONDS, 24)
  const light = span(daylight, hour)
  const cycle = fronts[id] ?? fronts.riviera
  const weather = span(cycle, mod(seconds, cycle.at(-1)[0]))
  const a = skies[weather.from], b = skies[weather.to]
  const interpolate = i => mix(a[i], b[i], weather.t)
  const weight = target => mix(Number(light.from === target), Number(light.to === target), light.t)
  const snowline = id === 'alpine' ? smooth(clamp((altitude - 1570) / 155, 0, 1)) : 0
  const rain = interpolate(5) * (1 - snowline)
  const snow = interpolate(6) + interpolate(5) * snowline
  const haze = interpolate(4)
  const cover = interpolate(0)
  const night = weight('night')
  const description = snow > .2 && snow >= rain ? 'snow' : rain > .2 ? 'rain'
    : haze > .54 ? 'mist' : cover > .35 ? 'clouds' : 'clear'
  return {
    hour, light, night, day: weight('day'), cover, haze, rain, snow, description,
    direct: interpolate(1), bounce: interpolate(2), density: interpolate(3),
  }
}
