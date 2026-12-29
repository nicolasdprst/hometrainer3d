import { zoneIndex, ZONES } from '../sessions/analytics.js'
import { clamp } from '../math.js'
import { gap } from '../simulation/peloton.js'
import { icon } from './icons.js'
import { duration, number, rangeFill, setText, slope } from './format.js'
import { createMap, profile } from './charts.js'

const weather = {
  clear: ['Sun', 'Soleil'], clouds: ['Cloud', 'Nuages'], mist: ['CloudFog', 'Brume'],
  rain: ['CloudRain', 'Pluie'], snow: ['Snowflake', 'Neige'], night: ['MoonStar', 'Nuit'],
  dawn: ['Sunrise', 'Aurore'], dusk: ['Sunset', 'Couchant'],
}
const pad = n => String(n).padStart(2, '0')

function instrument(key, symbol, label, unit) {
  return `<div class="instrument ${key}" aria-label="${label}">
    ${key === 'heartRate' ? icon(symbol) : ''}<strong data-value="${key}">—</strong><span>${unit}</span>
  </div>`
}
function control(action, symbol, title) {
  return `<button data-action="${action}" aria-label="${title}" title="${title}">${icon(symbol)}</button>`
}

export class Hud {
  constructor(el, ride, demo, onAction) {
    this.el = el
    this.ride = ride
    el.innerHTML = `
      <div class="ride-stack">
      <div class="telemetry ride-panel">
        <div class="watts">
          <div class="power-label">Puissance <small data-value="origin"></small></div>
          <strong data-value="power">—</strong><span>W</span>
          <div class="power-extras">
            <span>Moy. <b data-value="average">—</b></span>
            <span>Max. <b data-value="peak">—</b></span>
          </div>
          <div class="power-zone" data-value="zone" hidden></div>
        </div>
        <div class="secondary">
          ${instrument('speed', 'Gauge', 'Vitesse simulée', 'km/h')}
          ${instrument('cadence', 'Activity', 'Cadence', 'tr/min')}
          ${instrument('heartRate', 'Heart', 'Fréquence cardiaque', 'bpm')}
        </div>
        <div class="ftms-extras" hidden>
          <span>Résist. <b data-value="resistance"></b></span>
          <span><b data-value="calories"></b> kcal</span>
        </div>
        <div class="draft" hidden>${icon('Wind')} Aspiration <span data-value="draft"></span></div>
      </div>
      <div ${ride.bots.length ? "" : "hidden"} class="leaderboard ride-panel" aria-label="Classement autour de vous">
        <div class="rank-row leaderboard-title"><span>Cyclistes</span><span>W/kg</span><span>Écart</span></div>
        <div data-ranking="ahead"></div>
        <div class="rank-row leaderboard-player"><span>Vous</span><b data-ranking="player">—</b><span>—</span></div>
        <div data-ranking="behind"></div>
      </div>
      </div>
      <div class="trip ride-panel">
        ${instrument('time', 'Timer', 'Durée', '')}
        ${instrument('distance', 'Route', 'Distance', 'km')}
        ${instrument('gain', 'Mountain', 'Dénivelé positif', 'm D+')}
      </div>
      <div class="navigation ride-panel">
        <div class="map-title">${ride.route.name}</div>
        <div class="conditions-line"><span data-value="weather"></span><span data-value="clock" aria-label="Heure sur le circuit"></span></div>
        <div class="map-wrap"></div>
        <div class="map-stats">
          <span>Tour <b data-value="lap"></b></span>
          <strong>${icon('TrendingUp')}<span data-value="slope"></span><span class="percent">%</span></strong>
        </div>
        ${profile(ride.route, true)}
      </div>
      <div class="race-message" role="status" hidden></div>
      ${demo ? `<div class="demo-control ride-panel">
        <label for="demoW">Mode démo <output for="demoW"></output></label>
        <div>
          ${control('less', 'Minus', 'Diminuer la puissance')}
          <input type="range" min="0" max="600" step="5" id="demoW" value="${ride.source.watts}" aria-label="Puissance démo en watts">
          ${control('more', 'Plus', 'Augmenter la puissance')}
        </div>
      </div>` : ''}
      <div class="controls">
        ${control('camera', 'Camera', 'Changer de caméra')}
        ${control('pause', 'Pause', 'Pause')}
        ${control('quit', 'LogOut', 'Quitter la sortie')}
      </div>
    `
    this.fields = Object.fromEntries([...el.querySelectorAll('[data-value]')].map(e => [e.dataset.value, e]))
    this.notice = el.querySelector('.race-message')
    this.updatePosition = createMap(ride.route, el.querySelector('.map-wrap'), ride.bots.length <= 10 ? ride.bots : [])
    this.rankings = { ahead: el.querySelector('[data-ranking="ahead"]'), behind: el.querySelector('[data-ranking="behind"]') }
    if (demo) {
      this.range = el.querySelector('#demoW')
      this.range.oninput = () => this.setPower(this.range.valueAsNumber)
      this.setPower(ride.source.watts)
    }
    el.onclick = e => {
      const action = e.target.closest('button')?.dataset.action
      if (action === 'less' || action === 'more') this.setPower(ride.source.watts + (action === 'less' ? -10 : 10))
      else if (action) onAction(action)
    }
    this.update()
  }

  setPower(watts) {
    this.ride.source.watts = clamp(watts, 0, 600)
    this.range.value = this.ride.source.watts
    rangeFill(this.range)
    setText(this.el.querySelector('output'), this.range.value + ' W')
  }

  update() {
    const { metrics, rider, time, route, gain } = this.ride
    const fields = this.fields
    const { hour, description } = this.ride.climate
    const condition = description !== 'clear' ? description
      : hour < 5.45 || hour >= 19.6 ? 'night' : hour < 7.5 ? 'dawn' : hour >= 17 ? 'dusk' : 'clear'
    if (condition !== this.condition) {
      this.condition = condition
      const [symbol, label] = weather[condition]
      fields.weather.innerHTML = icon(symbol) + label
    }
    setText(fields.clock, pad(Math.floor(hour)) + ' h ' + pad(Math.floor(hour * 60 + 1e-8) % 60))
    setText(fields.power, number(metrics.power))
    setText(fields.origin, metrics.estimated ? 'est.' : '')
    const { powerTime, joules, maxPower, recorder } = this.ride
    setText(fields.average, number(powerTime ? joules / powerTime : null))
    setText(fields.peak, number(powerTime ? maxPower : null))
    const ftp = recorder.profile.ftp_watts
    const index = zoneIndex(metrics.power, ftp)
    fields.zone.hidden = index < 0
    if (index >= 0) {
      fields.zone.style.color = ZONES[index][2]
      setText(fields.zone, 'Z' + (index + 1) + ' · ' + ZONES[index][0] + ' · ' + number(100 * metrics.power / ftp) + ' %')
    }
    fields.resistance.parentElement.hidden = metrics.resistance == null
    fields.calories.parentElement.hidden = recorder.energy == null
    fields.calories.parentElement.parentElement.hidden = metrics.resistance == null && recorder.energy == null
    setText(fields.resistance, number(metrics.resistance, 1))
    setText(fields.calories, number(recorder.energy))
    setText(fields.speed, number(rider.speed * 3.6, 1))
    setText(fields.heartRate, number(metrics.heartRate))
    fields.heartRate.parentElement.hidden = metrics.heartRate == null
    setText(fields.cadence, number(metrics.cadence))
    setText(fields.distance, number(rider.distance / 1000, 2))
    setText(fields.gain, number(gain))
    setText(fields.slope, slope(rider.road.grade))
    setText(fields.time, duration(time))
    setText(fields.lap, 1 + Math.floor(rider.distance / route.length))
    fields.draft.parentElement.hidden = rider.draft < 0.035
    setText(fields.draft, '−' + number(rider.draft * 100) + ' %')
    this.updatePosition(rider)
    this.updateLeaderboard(rider)
  }

  updateLeaderboard(rider) {
    const length = this.ride.route.length
    const riders = this.ride.bots.map(bot => ({ bot, delta: gap(rider.distance, bot.distance, length) }))
    const row = ({ bot, delta }) => {
      const meters = Math.abs(delta)
      const distance = meters >= 1000 ? number(meters / 1000, 2) + ' km'
        : number(meters, meters < 10 ? 1 : 0) + ' m'
      return `<div class="rank-row"><span><i style="background:#${bot.jersey.toString(16).padStart(6, '0')}"></i>${bot.name}</span><b>${number(bot.watts / bot.body, 1)}</b><span>${distance}</span></div>`
    }
    // Ahead is shown from the furthest visible rider to the nearest one,
    // so the list reads like the road order toward the player.
    this.rankings.ahead.innerHTML = riders.filter(item => item.delta >= 0).sort((a, b) => a.delta - b.delta).slice(0, 2).reverse().map(row).join('') || '<div class="rank-empty">—</div>'
    this.rankings.behind.innerHTML = riders.filter(item => item.delta < 0).sort((a, b) => b.delta - a.delta).slice(0, 2).map(row).join('') || '<div class="rank-empty">—</div>'
    setText(this.el.querySelector('[data-ranking="player"]'), this.ride.metrics.power == null ? '—' : number(rider.watts / rider.body, 1))
  }

  message(text) {
    this.notice.hidden = !text
    setText(this.notice, text)
  }

  dispose() {
    this.el.onclick = null
    this.el.replaceChildren()
  }
}
