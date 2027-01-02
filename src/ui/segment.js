import { clamp, mod } from '../math.js'
import { segmentProfile } from '../simulation/segments.js'
import { setText, slope } from './format.js'

const labels = { climb: 'Montée', gravel: 'Terre blanche', cobbles: 'Pavés' }
const width = 300, height = 88
const shade = grade => grade < -.5 ? '#77c9e6' : grade < 2 ? '#83d7ae'
  : grade < 5 ? '#f2d077' : grade < 8 ? '#ffa268' : grade < 10 ? '#ff7968' : '#f281af'
const digits = new Intl.NumberFormat('fr-FR')
const metres = m => digits.format(Math.ceil(m)) + ' m'
const yAt = (p, m) => height - 7 - (height - 15) * (p.height(m) - p.low) / Math.max(1, p.high - p.low)

export const segmentPanel = `
  <section class="ride-panel segment-panel" aria-label="Profil du secteur" hidden>
    <div class="segment-head"><span class="segment-kind"></span><span class="segment-distance"></span></div>
    <strong class="segment-name"></strong>
    <div class="segment-plot"></div>
    <div class="segment-info">
      <span>Moy. <b class="segment-average"></b></span>
      <span title="Pente moyenne des 100 prochains mètres du secteur ou jusqu’à sa fin"><span class="segment-ahead"></span> <b class="segment-grade"></b></span>
    </div>
  </section>`

// Un seul profil par passage. Chaque quart indique sa pente moyenne.
// La couleur de la courbe suit les variations à l'intérieur des quarts.
function chart(p) {
  let line = '', stops = '', labels = ''
  for (let x = 0; x <= width; x += 2) {
    const m = p.length * x / width
    line += (x ? 'L' : 'M') + x + ' ' + yAt(p, m).toFixed(2)
    if (x % 6 === 0) {
      stops += `<stop offset="${x / width}" stop-color="${shade(p.grade(m - 25, m + 25))}"/>`
    }
  }
  for (let i = 0; i < 4; i++) {
    const mean = p.grade(i * p.length / 4, (i + 1) * p.length / 4)
    labels += `<span style="color:${shade(mean)}">${slope(mean)} %</span>`
  }
  return `<svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" role="img"
      aria-label="Altitude sur ${metres(p.length)} et pentes moyennes par quart">
    <defs><linearGradient id="segment-scale">${stops}</linearGradient></defs>
    <path d="${line}V${height}H0Z" fill="url(#segment-scale)" opacity=".34"/>
    <path d="M75 0V88 M150 0V88 M225 0V88" stroke="#fff" opacity=".34" stroke-dasharray="3,4"/>
    <path d="${line}" stroke="url(#segment-scale)" stroke-width="3.3" stroke-linejoin="round" fill="none"/>
    <rect class="segment-done" height="${height}" fill="#101e1c" opacity=".55"/>
    <g class="segment-cursor">
      <path d="M0 0V88" stroke="#fff" stroke-width="2"/>
      <circle r="5.6" fill="#172b29" stroke="#fff" stroke-width="3"/>
    </g>
  </svg><div class="segment-quarters">${labels}</div>`
}

export function createSegmentPanel(panel, route) {
  const part = name => panel.querySelector('.segment-' + name)
  const kind = part('kind'), distance = part('distance'), title = part('name')
  const plot = part('plot'), average = part('average'), ahead = part('ahead'), grade = part('grade')
  let current, profile, done, cursor, dot, last
  return (rider, section) => {
    let s = route.isLoop ? mod(rider.distance, route.length) : rider.distance
    if (section && s > section.exit) s -= route.length
    if (section !== current) {
      current = section
      last = null
      panel.hidden = !section
      if (section) {
        profile = segmentProfile(route, section)
        kind.textContent = labels[section.kind]
        title.textContent = section.name
        average.textContent = slope(profile.mean, 2) + ' %'
        plot.innerHTML = chart(profile)
        done = part('done')
        cursor = part('cursor')
        dot = cursor.querySelector('circle')
      }
    }
    if (!section) return false
    const approaching = s < section.entry - 1e-7
    if (s === last) return !approaching
    last = s
    const m = clamp(s - section.entry, 0, profile.length)
    const x = width * m / profile.length
    const next = Math.min(100, profile.length - m)
    setText(distance, approaching ? 'Dans ' + metres(section.entry - s) : 'Reste ' + metres(section.exit - s))
    setText(ahead, approaching ? 'Début' : next < 100 ? 'Fin' : '100 m')
    setText(grade, slope(profile.grade(m, m + next), 2) + ' %')
    done.setAttribute('width', x.toFixed(2))
    cursor.setAttribute('transform', 'translate(' + x.toFixed(2) + ',0)')
    dot.setAttribute('cy', yAt(profile, m).toFixed(2))
    return !approaching
  }
}
