import { zoneIndex, ZONES } from '../sessions/analytics.js'
import { clamp } from '../math.js'
import { gap } from '../simulation/peloton.js'
import { segmentAt } from '../simulation/segments.js'
import { powerTargetStatus, stepTargetWatts, workoutProfileSvg, workoutProgress } from '../simulation/workouts.js'
import { icon } from './icons.js'
import { duration, escape, number, rangeFill, setText, slope } from './format.js'
import { createWheelGuide, wheelGuide } from './wheelGuide.js'
import { createMap, profile } from './charts.js'
import { createSegmentPanel, segmentPanel } from './segment.js'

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
  constructor(el, ride, demo, onAction, sound = true) {
    this.el = el
    this.ride = ride
    el.innerHTML = `
      <div class="ride-stack">
      <div class="telemetry ride-panel">
        <div class="watts">
          <div class="power-label">Puissance <small data-value="origin"></small></div>
          <strong data-value="power">—</strong><span>W</span>
          <div class="power-target" data-value="target" hidden></div>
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
      ${wheelGuide}
      <div class="workout-banner" data-value="workoutBanner" role="status" hidden></div>
      <div class="right-stack">
        <div class="navigation ride-panel">
          <div class="map-title" data-value="mapTitle">${ride.route.name}</div>
          <div class="conditions-line"><span data-value="weather"></span><span data-value="clock" aria-label="Heure sur le circuit"></span></div>
          <div class="map-wrap"></div>
          <div class="map-stats">
            <span>${ride.route.isLoop ? "Tour" : ""} <b data-value="lap"></b></span>
            <strong>${icon('TrendingUp')}<span data-value="slope"></span><span class="percent">%</span></strong>
          </div>
          ${profile(ride.route, true)}
        </div>
        ${segmentPanel}
        <div class="workout-panel ride-panel" ${ride.workout ? '' : 'hidden'}>
          <div class="workout-head">
            <span class="workout-title">${ride.workout ? escape(ride.workout.name) : ''}</span>
            <b data-value="workoutRemaining">—</b>
          </div>
          <div class="workout-chart" data-value="workoutChart"></div>
          <div class="workout-step">
            <span data-value="workoutStep">—</span>
            <b data-value="workoutStepRemaining">—</b>
          </div>
          <div class="workout-cue" data-value="workoutCue" hidden></div>
        </div>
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
        ${control('sound', sound ? 'Volume2' : 'VolumeX', 'Son ambiant')}
        ${control('camera', 'Camera', 'Changer de caméra')}
        ${control('pause', 'Pause', 'Pause')}
        ${control('quit', 'LogOut', 'Quitter la sortie')}
      </div>
    `
    this.fields = Object.fromEntries([...el.querySelectorAll('[data-value]')].map(e => [e.dataset.value, e]))
    this.updateWheelGuide = createWheelGuide(el.querySelector('.wheel-guide'), this.fields)
    this.wattsBox = el.querySelector('.watts')
    this.notice = el.querySelector('.race-message')
    this.updatePosition = createMap(ride.route, el.querySelector('.map-wrap'), ride.bots.length <= 10 ? ride.bots : [])
    this.updateSegment = createSegmentPanel(el.querySelector('.segment-panel'), ride.route)
    this.playerRanking = el.querySelector('[data-ranking="player"]')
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

  setSound(enabled) {
    const btn = this.el.querySelector('[data-action="sound"]')
    if (!btn) return
    btn.innerHTML = icon(enabled ? 'Volume2' : 'VolumeX')
    btn.setAttribute('aria-pressed', String(enabled))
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
    this.updateWorkout(metrics, ftp)
    fields.resistance.parentElement.hidden = metrics.resistance == null
    fields.calories.parentElement.hidden = recorder.energy == null
    fields.calories.parentElement.parentElement.hidden = metrics.resistance == null && recorder.energy == null
    setText(fields.resistance, number(metrics.resistance, 1))
    setText(fields.calories, number(recorder.energy))
    setText(fields.speed, number(rider.speed * 3.6, 1))
    setText(fields.heartRate, number(metrics.heartRate))
    fields.heartRate.parentElement.hidden = metrics.heartRate == null
    setText(fields.cadence, number(metrics.cadence))
    const section = segmentAt(route, rider.distance, 90)
    const active = this.updateSegment(rider, section)
    setText(fields.distance, number(rider.distance / 1000, 2))
    setText(fields.gain, number(gain))
    setText(fields.slope, slope(rider.road.grade, active ? 2 : 1))
    setText(fields.time, duration(time))
    setText(fields.lap, route.isLoop ? 1 + Math.floor(rider.distance / route.length)
      : Math.floor(100 * rider.distance / route.length) + ' %')
    if (route.landmarks) {
      const mark = route.landmarks.findLast(m => rider.distance >= m.distanceM)
      const place = mark.name.replace('Virage de ', '')
      setText(fields.mapTitle, place + ' · ' + number(rider.road.altitude) + ' m')
    }
    fields.draft.parentElement.hidden = rider.draft < 0.035
    if (rider.draft >= 0.035) {
      const gainKmh = rider.speed * 3.6 * (1 - (1 - rider.draft) ** (1 / 3))
      setText(fields.draft, `+${number(gainKmh, 1)} km/h`)
    }
    this.updateWheelGuide(this.ride)
    this.updatePosition(rider, section)
    this.updateLeaderboard(rider)
  }

  updateWorkout(metrics, ftp) {
    const workout = this.ride.workout
    const fields = this.fields
    if (!workout) {
      this.workoutState = null
      delete this.wattsBox.dataset.target
      fields.target.hidden = true
      fields.workoutBanner.hidden = true
      return
    }
    const state = workoutProgress(workout, this.ride.workoutTime)
    this.workoutState = state
    const targetWatts = state.finished ? null : stepTargetWatts(state.step, ftp)
    const status = powerTargetStatus(metrics.power, targetWatts, workout.is_ftp_test)
    if (status) this.wattsBox.dataset.target = status
    else delete this.wattsBox.dataset.target

    const stepDetails = s => {
      const parts = [duration(s.duration)]
      const watts = stepTargetWatts(s, ftp)
      if (workout.is_ftp_test && s.rpe) parts.push('RPE ' + s.rpe)
      else if (watts != null) parts.push(number(watts) + ' W')
      else parts.push('Zone ' + s.type)
      if (s.cadence_target) parts.push(`${s.cadence_min}–${s.cadence_max} tr/min`)
      return parts.join(' · ')
    }

    const targetLabel = state.finished ? 'Séance terminée'
      : workout.is_ftp_test && state.step.rpe ? 'RPE ' + state.step.rpe
      : targetWatts != null ? 'Objectif ' + number(targetWatts) + ' W'
      : 'Zone ' + state.step.type
    fields.target.hidden = false
    setText(fields.target, targetLabel)

    if (!state.finished && state.hasNext && state.stepRemaining <= 5.2) {
      const sec = Math.max(1, Math.ceil(state.stepRemaining))
      fields.workoutBanner.hidden = false
      fields.workoutBanner.dataset.mode = 'countdown'
      fields.workoutBanner.innerHTML = `<b>Dans ${sec} s · ${escape(state.nextStep.desc)}</b><span>${stepDetails(state.nextStep)}</span>`
    } else if (!state.finished && state.stepElapsed < 6) {
      fields.workoutBanner.hidden = false
      delete fields.workoutBanner.dataset.mode
      fields.workoutBanner.innerHTML = `<b>${escape(state.step.desc)}</b><span>${stepDetails(state.step)}</span>`
    } else {
      fields.workoutBanner.hidden = true
    }

    setText(fields.workoutRemaining, state.finished ? 'Terminé' : duration(state.totalRemaining))
    setText(fields.workoutStep, state.finished ? 'Séance terminée' : state.step.desc)
    setText(fields.workoutStepRemaining, state.finished ? '' : duration(state.stepRemaining))
    const cue = state.finished ? ''
      : state.step.cadence_target ? `${state.step.cadence_min}–${state.step.cadence_max} tr/min`
      : state.step.effort_cue ?? ''
    fields.workoutCue.hidden = !cue
    setText(fields.workoutCue, cue)
    if (this.chartWorkout !== workout) {
      this.chartWorkout = workout
      fields.workoutChart.innerHTML = workoutProfileSvg(workout, state.progress)
      this.cursor = fields.workoutChart.querySelector('line')
      this.shade = this.cursor.previousElementSibling
    }
    const x = (state.progress * this.cursor.ownerSVGElement.viewBox.baseVal.width).toFixed(2)
    if (this.cursor.getAttribute('x1') !== x) {
      this.shade.setAttribute('width', x)
      this.cursor.setAttribute('x1', x)
      this.cursor.setAttribute('x2', x)
    }
  }

  updateLeaderboard(rider) {
    const length = this.ride.route.isLoop ? this.ride.route.length : Infinity
    // Deux voisins de chaque côté, dans l’ordre initial en cas d’égalité.
    const ahead = [], behind = []
    for (const bot of this.ride.bots) {
      if (bot.finished) continue
      const delta = gap(rider.distance, bot.distance, length)
      const pair = delta >= 0 ? ahead : behind
      const meters = Math.abs(delta)
      if (pair.length === 2 && meters >= pair[1].meters) continue
      if (pair.length && meters < pair[0].meters) {
        pair[1] = pair[0]
        pair[0] = { bot, meters }
      } else pair[pair.length ? 1 : 0] = { bot, meters }
    }
    const row = ({ bot, meters }) => {
      const distance = meters >= 1000 ? number(meters / 1000, 2) + ' km'
        : number(meters, meters < 10 ? 1 : 0) + ' m'
      return `<div class="rank-row"><span><i style="background:#${bot.jersey.toString(16).padStart(6, '0')}"></i>${bot.name}</span><b>${number(bot.watts / bot.body, 1)}</b><span>${distance}</span></div>`
    }
    const render = (side, pair) => {
      const html = pair.map(row).join('') || '<div class="rank-empty">—</div>'
      if (this.rankings[side + 'Html'] === html) return
      this.rankings[side + 'Html'] = html
      this.rankings[side].innerHTML = html
    }
    render('ahead', ahead.reverse())
    render('behind', behind)
    setText(this.playerRanking, this.ride.metrics.power == null ? '—' : number(rider.watts / rider.body, 1))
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
