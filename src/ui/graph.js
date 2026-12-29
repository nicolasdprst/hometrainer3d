import { clamp } from '../math.js'
import { duration, number } from './format.js'

const charts = {
  watts: ['Puissance', 'W', '#20574c', 50],
  cadence: ['Cadence', 'tr/min', '#275886', 30],
  speed: ['Vitesse', 'km/h', '#246258', 10],
  heartRate: ['Cardio', 'bpm', '#a63937', 50],
  altitude: ['Altitude', 'm', '#634e77', 10],
  resistance: ['Résistance', '', '#84471f', 5],
}
const format = (key, n) => number(n, key === 'speed' || key === 'resistance' ? 1 : 0)
const WIDTH = 880, HEIGHT = 202
const fixed = x => Math.round(x * 10) / 10

// Conserver les deux extrêmes de chaque tranche dans leur ordre d'arrivée,
// même pour un sprint très bref au milieu d'une sortie de plusieurs heures.
function paths(points, key, x, y) {
  const segments = []
  let current = [], low, high, bucket
  function commit() {
    if (!low) return
    const a = low.t < high.t ? low : high, b = a === low ? high : low
    current.push(a)
    if (b.t !== a.t) current.push(b)
    low = high = null
  }
  function finish() {
    commit()
    if (current.length) segments.push(current)
    current = []
  }
  for (let i = 0; i < points.length; i++) {
    const p = points[i]
    if (p[key] == null || (i && p.t - points[i-1].t > 10)) finish()
    if (p[key] == null) continue
    const col = Math.floor(x(p.t) / 2)
    if (col !== bucket) { commit(); bucket = col }
    if (!low || p[key] < low[key]) low = p
    if (!high || p[key] >= high[key]) high = p
  }
  finish()
  return segments.map(segment => {
    const start = fixed(x(segment[0].t)), end = fixed(x(segment.at(-1).t))
    const path = segment.map(p => fixed(x(p.t)) + ' ' + fixed(y(p[key]))).join('L')
    return { start, end, path: 'M' + path + (start === end ? 'h1' : '') }
  })
}

function nearest(points, t) {
  let lo = 0, hi = points.length - 1
  while (lo < hi) {
    const mid = Math.floor((hi + lo) / 2)
    if (points[mid].t < t) lo = mid + 1
    else hi = mid
  }
  return lo && t - points[lo - 1].t < points[lo].t - t ? lo - 1 : lo
}

export function drawGraph(element, points, summary, ftp, selected) {
  const available = Object.keys(charts).filter(key => points.some(p => p[key] != null))
  if (!available.length) {
    element.innerHTML = '<div class="empty-state">Aucune série disponible pour cette séance.</div>'
    return
  }
  const modes = available.includes('watts') && available.includes('cadence') ? ['duo', ...available] : available
  const mode = modes.includes(selected) ? selected : modes[0]
  const keys = mode === 'duo' ? ['watts', 'cadence'] : [mode]
  const maxTime = Math.max(points.at(-1).t, 1)
  const x = t => t * WIDTH / maxTime
  const labels = keys.map(key => {
    const [label, unit, color, minimum] = charts[key]
    let low = key === 'altitude' ? Infinity : 0, high = key === 'altitude' ? -Infinity : minimum
    for (const point of points) {
      if (point[key] == null) continue
      low = Math.min(low, point[key])
      high = Math.max(high, point[key])
    }
    if (key === 'watts' && ftp) high = Math.max(high, ftp)
    low = Math.floor(low)
    const range = Math.max(2, high - low) * 1.08
    const unitStep = Math.max(1, 10 ** Math.floor(Math.log10(range / 4)))
    const step = Math.ceil(range / (4 * unitStep)) * unitStep
    const y = v => HEIGHT * (1 - (v - low) / (4 * step))
    return { key, label, unit, color, low, step, y }
  })
  const refs = { watts: summary.avg_power_watts, cadence: summary.avg_cadence_rpm,
    speed: summary.avg_speed_kmh, heartRate: summary.avg_heart_rate_bpm, resistance: summary.avg_resistance_level }
  const lines = labels.map(({ key, color, y }, i) => {
    const areas = paths(points, key, x, y)
    const ref = (v, shade, style) => v == null ? '' :
      `<path d="M0 ${y(v)}h${WIDTH}" stroke="${shade}" stroke-opacity=".67" stroke-dasharray="${style}"/>`
    return `
      ${i === 0 ? `<defs><linearGradient id="chartFill" x1="0" x2="0" y1="0" y2="1">
        <stop stop-color="${color}" stop-opacity=".28"/><stop offset="1" stop-color="${color}" stop-opacity=".018"/>
      </linearGradient></defs>
      ${areas.map(s => `<path d="${s.path}L${s.end} ${HEIGHT}H${s.start}Z" fill="url(#chartFill)"/>`).join('')}` : ''}
      ${areas.map(s => `<path d="${s.path}" stroke="${color}" fill="none" stroke-width="2.1" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`).join('')}
      ${keys.length === 1 ? ref(refs[key], '#48615b', '5 7') : ''}
      ${key === 'watts' && ftp ? ref(ftp, '#954325', '9 5') : ''}`
  }).join('')
  element.innerHTML = `
    <div class="chart-modes" role="group" aria-label="Courbes">
      ${modes.map(key => `<button data-graph="${key}" aria-pressed="${mode === key}">${key === 'duo' ? 'Duo' : charts[key][0]}</button>`).join('')}
    </div>
    <div class="legend">${labels.map(l => `<span style="--key:${l.color}">${l.label} <small>${l.unit}</small></span>`).join('')}
      ${keys.length === 1 && refs[mode] != null ? `<span class="reference">Moy. ${format(mode,refs[mode])}</span>` : ''}
      ${keys.includes('watts') && ftp ? `<span class="reference" style="--key:#954325">FTP ${Number(ftp)} W</span>` : ''}
    </div>
    <div class="plot ${mode === 'duo' ? 'dual' : ''}" tabindex="0" role="slider" aria-label="Parcourir les mesures" aria-valuemin="0" aria-valuemax="${points.length-1}" aria-valuenow="0">
      ${labels.map(({ low, step, color }, side) => `<div class="y-ticks ${side ? 'axis-right' : ''}" style="color:${color}">${[4,3,2,1,0].map(i => '<small>' + (low+i*step) + '</small>').join('')}</div>`).join('')}
      <svg viewBox="0 0 ${WIDTH} ${HEIGHT}" preserveAspectRatio="none" aria-hidden="true">
        ${[0,1,2,3,4].map(i => `<path d="M0 ${i*HEIGHT/4}h${WIDTH}" stroke="#29423d40" stroke-dasharray="4 4"/>`).join('')}
        ${lines}
      </svg>
      <div class="x-ticks">${[0,1,2,3,4].map(i => '<small>' + duration(i*maxTime/4) + '</small>').join('')}</div>
      <div class="cursor" hidden><output></output></div>
    </div>`
  for (const button of element.querySelectorAll('[data-graph]')) {
    button.onclick = () => drawGraph(element, points, summary, ftp, button.dataset.graph)
  }
  const plot = element.querySelector('.plot')
  const cursor = element.querySelector('.cursor')
  let index = 0
  function show(i) {
    index = clamp(i, 0, points.length - 1)
    const p = points[index]
    const fraction = p.t / maxTime
    cursor.hidden = false
    cursor.style.left = 100 * fraction + '%'
    cursor.classList.toggle('flip', fraction > .55)
    const values = labels.map(l => `<b style="color:${l.color}">${format(l.key,p[l.key])} ${l.unit}</b>`).join('')
    const output = cursor.querySelector('output')
    output.innerHTML = `<span>${duration(p.t)}</span>${values}`
    plot.setAttribute('aria-valuenow', index)
    plot.setAttribute('aria-valuetext', output.innerText)
  }
  function move(event) {
    const bounds = plot.getBoundingClientRect()
    show(nearest(points, (event.clientX - bounds.left) / bounds.width * maxTime))
  }
  plot.onpointerdown = event => { plot.setPointerCapture(event.pointerId); move(event) }
  plot.onpointermove = move
  plot.onpointerleave = e => { if (e.pointerType === 'mouse') cursor.hidden = true }
  plot.onblur = () => { cursor.hidden = true }
  plot.onkeydown = e => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      show(index + (e.key === 'ArrowRight' ? 1 : -1))
    }
  }
}
