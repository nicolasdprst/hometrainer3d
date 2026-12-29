import { compare, DURATIONS, ratings, ZONES } from '../sessions/analytics.js'
import { duration, escape, number } from './format.js'
import { icon } from './icons.js'

const dateFormat = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
export const date = stamp => dateFormat.format(new Date(stamp))
export const activityName = session => session.activity_type === 'elliptical' ? 'Elliptique' : 'Vélo'
export const routeName = session => escape((session.workout_name || 'Roule libre').replace(/^VeloSim · /, ''))
const withUnit = (num, unit, decimals = 0) => num == null ? '—' : number(num, decimals) + ' <small>' + unit + '</small>'
const row = (label, value) => `<div class="stat-line"><span>${label}</span><b>${value}</b></div>`
export function metric(symbol, name, value) {
  return `<div class="metric"><span>${icon(symbol)}${name}</span><b>${value}</b></div>`
}

export function status(item) {
  const details = {
    synced: ['CloudCheck', 'Synchronisée'],
    upload: ['RefreshCw', 'En attente de synchronisation'],
    feedback: ['RefreshCw', 'Ressenti en attente'],
    local: ['Home', item.demo ? 'Démo locale' : 'Sur cet appareil'],
    short: ['Clock3', 'Moins de 10 s actives · Non enregistrée'],
    error: ['CloudOff', 'Stockage indisponible · Exportez la sortie'],
    saving: ['RefreshCw', 'Enregistrement…'],
  }
  const [symbol, text] = details[item.status]
  return `<span class="sync-state ${item.status}">${icon(symbol)}${text}</span>`
}

export function reportMetrics(s, gain) {
  return [
    metric('Timer', 'Durée', duration(s.duration_seconds)),
    metric('Route', 'Distance', withUnit(s.distance_meters / 1000, 'km', 2)),
    metric('Zap', 'Puiss. moy.', withUnit(s.avg_power_watts, 'W')),
    metric('Zap', 'Puiss. max.', withUnit(s.max_power_watts, 'W')),
    metric('Activity', 'Cadence moy.', withUnit(s.avg_cadence_rpm, 'tr/min')),
    gain == null ? metric('Flame', 'Énergie', withUnit(s.energy_kcal, 'kcal')) : metric('Mountain', 'Dénivelé', withUnit(gain, 'm D+')),
  ].join('')
}

export function keyStats(s) {
  return `<div class="stats-box"><h3>Bilan de la sortie</h3>
    ${row('Vitesse moyenne', withUnit(s.avg_speed_kmh, 'km/h', 1))}
    ${row('Vitesse maximale', withUnit(s.max_speed_kmh, 'km/h', 1))}
    ${row('Cadence maximale', withUnit(s.max_cadence_rpm, 'tr/min'))}
    ${s.avg_heart_rate_bpm == null ? '' : row('Cardio moy. / max.', number(s.avg_heart_rate_bpm) + ' / ' + withUnit(s.max_heart_rate_bpm, 'bpm'))}
    ${s.avg_resistance_level == null ? '' : row('Résist. moy. / max.', number(s.avg_resistance_level,1) + ' / ' + number(s.max_resistance_level,1))}
    ${row('Travail mécanique', withUnit(s.total_work_kj, 'kJ'))}
    ${row(s.calories_source === 'measured' ? 'Énergie mesurée' : 'Énergie estimée', withUnit(s.energy_kcal, 'kcal'))}
    ${row('Temps actif', s.active_duration_seconds == null ? '—' : duration(s.active_duration_seconds))}
    ${row('Temps mesuré', s.reliable_data_seconds == null ? '—' : duration(s.reliable_data_seconds))}
  </div>`
}

export function effortPanel(s, analysis, ftp) {
  const { zones, weight, efforts, deviation, cv } = analysis
  const spread = cv == null ? '—' : cv < 15 ? 'Effort stable' : cv < 30 ? 'Effort variable' : 'Intensités alternées'
  return `<article class="record-card"><h3>Zones de puissance</h3>
    ${ftp && weight ? `<p>FTP ${s.ftp_at_session_watts ? 'au départ' : 'actuelle, zones estimées'} · ${Number(ftp)} W</p>
    <div class="zones">${zones.map((dt, i) => {
      const [name, min, color] = ZONES[i]
      const max = ZONES[i + 1]
      const pct = dt * 100 / weight
      return `<div class="zone-row" style="--zone:${color}">
        <strong>Z${i + 1}</strong><span>${name}</span>
        <small>${Math.round(min * ftp)}${max ? '–' + (Math.round(max[1] * ftp) - 1) : '+'} W</small>
        <div><i style="width:${pct}%"></i></div><b>${duration(dt)}</b><span>${number(pct)} %</span>
      </div>`
    }).join('')}</div>` : `<div class="empty-state">${ftp ? 'Puissance indisponible pour cette séance.' : 'Renseignez votre FTP dans votre profil pour afficher les six zones.'}</div>`}
  </article>
  <article class="record-card"><h3>Meilleurs efforts</h3>
    ${DURATIONS.map(sec => row(sec < 60 ? '5 secondes' : sec / 60 + (sec === 60 ? ' minute' : ' minutes'), withUnit(efforts[sec], 'W'))).join('')}
    <h3 class="subheading">Régularité</h3>
    ${row('Écart-type', withUnit(deviation, 'W'))}
    ${row('Coefficient de variation', withUnit(cv, '%', 1))}
    <p>${spread}</p>
  </article>`
}

export function comparisonPanel(s, history) {
  const { previous, records, top } = compare(s, history)
  const measures = [
    ['avg_power_watts', 'Puissance moyenne', 'W'], ['avg_cadence_rpm', 'Cadence moyenne', 'tr/min'],
    ['duration_seconds', 'Durée', 'min'], ['max_power_watts', 'Puissance maximale', 'W'],
  ]
  const entries = measures.map(([key, title, unit]) => {
    const scale = unit === 'min' ? 60 : 1
    const change = s[key] == null || previous?.[key] == null ? null : (s[key] - previous[key]) / scale
    return `<div class="compare-row">
      <span>${title}</span><b>${s[key] == null ? '—' : withUnit(s[key] / scale, unit, scale === 60 ? 1 : 0)}</b>
      <span class="delta">${change == null ? '—' : (change > 0 ? '+' : '') + withUnit(change, unit, scale === 60 ? 1 : 0)}</span>
      ${records[key] ? '<strong>' + icon('Trophy') + 'Record</strong>' : ''}
    </div>`
  }).join('')
  return `<article class="record-card"><h3>Évolution</h3>
    <p>${previous ? 'Par rapport au ' + date(previous.started_at) : 'Pas encore de séance comparable pour ce profil.'}</p>
    ${entries}
  </article><article class="record-card">
    <h3>Meilleures séances</h3><p>Par puissance moyenne</p>
    ${top.map((item, index) => `<div class="top-row"><strong>${index + 1}</strong>
      <span>${routeName(item)}<small>${date(item.started_at)}</small></span><b>${withUnit(item.avg_power_watts, 'W')}</b></div>`).join('')}
  </article>`
}

export function feedback(s) {
  return `<div class="feedback"><b>Votre ressenti</b><div>${ratings.map(([id, name]) =>
    `<button data-rate="${id}" aria-pressed="${s.feedback_rating === id}">${name}</button>`).join('')}</div></div>`
}
