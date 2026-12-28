import { mod } from '../math.js'

const WIDTH = 300
const HEIGHT = 62

function elevationY(route, value) {
  return HEIGHT - 7 - (HEIGHT - 14) * (value - route.lowest) / Math.max(34, route.highest - route.lowest)
}

export function profile(route, live = false) {
  const id = 'gradient-' + route.id + (live ? '-ride' : '')
  let points = ''
  for (let x = 0; x <= WIDTH; x += 2) {
    const p = route.at(route.length * x / WIDTH)
    points += (x === 0 ? 'M' : 'L') + x + ' ' + elevationY(route, p.y).toFixed(1)
  }
  return `<svg class="profile" viewBox="0 0 300 62" preserveAspectRatio="none" role="img" aria-label="Profil d’altitude">
    <defs>
      <linearGradient id="${id}" x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" stop-color="currentColor" stop-opacity=".5"/>
        <stop offset="1" stop-color="currentColor" stop-opacity=".055"/>
      </linearGradient>
    </defs>
    <path d="M0 16H300 M0 33H300 M0 50H300" stroke="white" opacity=".1" stroke-dasharray="3,4"/>
    <path d="${points} L300 62H0Z" fill="url(#${id})"/>
    <path d="${points}" stroke="currentColor" stroke-width="2.1" fill="none" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
    ${live ? '<path class="profile-marker" d="M0 0V62" stroke="white" stroke-width="2"/><circle class="profile-dot" r="4.4" fill="var(--volt)" stroke="white" stroke-width="2"/>' : ''}
  </svg>`
}

const SIZE = 158
function mapBounds(route) {
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity
  for (const p of route.path) {
    left = Math.min(left, p.x)
    right = Math.max(right, p.x)
    top = Math.min(top, p.z)
    bottom = Math.max(bottom, p.z)
  }
  const scale = (SIZE - 29) / Math.max(right - left, bottom - top)
  return p => [SIZE / 2 + (p.x - (right + left) / 2) * scale, SIZE / 2 + (p.z - (bottom + top) / 2) * scale]
}

export function createMap(route, element, bots) {
  const project = mapBounds(route)
  const points = route.path.filter((_, i) => i % 17 === 0)
    .map(p => project(p).map(n => n.toFixed(1)).join(' ')).join('L')
  const path = 'M' + points + 'Z'
  element.innerHTML = `<svg viewBox="0 0 158 158" class="mini-map" role="img" aria-label="Position sur le circuit">
    <path d="${path}" fill="rgba(13, 31, 44, .36)" stroke="#d7e5ef" stroke-width="4" stroke-linejoin="round"/>
    <path d="${path}" fill="none" stroke="var(--volt)" pathLength="1" stroke-width="4.2" stroke-linecap="round" class="track-done"/>
    <g class="map-riders">${bots.map(bot =>
      `<circle r="3.85" fill="#${bot.jersey.toString(16).padStart(6, '0')}" stroke="#0a1525" stroke-width="1.5"/>`).join('')}</g>
    <g class="map-marker"><circle r="11" fill="var(--volt)" opacity=".24"/>
    <circle r="6.3" stroke="#101c29" stroke-width="2.5" fill="var(--volt)"/></g>
  </svg>`
  const dots = element.querySelectorAll('.map-riders circle')
  const marker = element.querySelector('.map-marker')
  const done = element.querySelector('.track-done')
  const line = element.parentElement.querySelector('.profile-marker')
  const dot = element.parentElement.querySelector('.profile-dot')
  return rider => {
    const ratio = mod(rider.distance, route.length) / route.length
    const [x, y] = project(rider.road)
    dots.forEach((el, i) => {
      const [x, y] = project(bots[i].road)
      el.setAttribute('cx', x)
      el.setAttribute('cy', y)
    })
    marker.setAttribute('transform', 'translate(' + x + ',' + y + ')')
    done.setAttribute('stroke-dasharray', ratio + ' 1')
    line.setAttribute('transform', 'translate(' + WIDTH * ratio + ',0)')
    dot.setAttribute('cx', Math.min(WIDTH - 3, Math.max(3, WIDTH * ratio)))
    dot.setAttribute('cy', elevationY(route, rider.road.y))
  }
}
