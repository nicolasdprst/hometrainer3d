// Même découpage FTP et fenêtres que Hometraine (js/analytics.js).
export const ZONES = [
  ['Récupération', 0, '#67bcff'], ['Endurance', .55, '#42d998'], ['Tempo', .75, '#ffe26d'],
  ['Seuil', .9, '#ffa152'], ['VO₂ max', 1.05, '#ff6978'], ['Anaérobie', 1.2, '#c287ff'],
]
export const DURATIONS = [5, 60, 300, 1200]
export const ratings = [
  ['very_easy', 'Très facile'], ['easy', 'Facile'], ['appropriate', 'Adaptée'],
  ['difficult', 'Difficile'], ['too_difficult', 'Trop difficile'],
]
const value = x => x == null || x === '' || !Number.isFinite(Number(x)) ? null : Number(x)
const interval = seconds => seconds > 0 && seconds <= 10 ? seconds : 0
const fields = ['watts', 'speed', 'cadence', 'heartRate', 'distance', 'resistance', 'altitude', 'calories']

export function zoneIndex(watts, ftp) {
  if (watts == null || !ftp) return -1
  for (let i = ZONES.length - 1; i >= 0; i--) {
    if (watts >= Math.round(ftp * ZONES[i][1])) return i
  }
  return -1
}

export function samples(data) {
  if (!Array.isArray(data?.time)) return []
  const result = []
  for (let i = 0; i < data.time.length; i++) {
    const t = value(data.time[i])
    if (t == null || t < 0) continue
    const point = { t, timestamp: data.timestamps?.[i] }
    for (const field of fields) point[field] = value(data[field]?.[i])
    result.push(point)
  }
  return result.sort((a, b) => a.t - b.t)
}

function durationAt(points, index) {
  if (points.length === 1 && points[0].t === 0) return 1
  const t = points[index].t
  const left = interval(t - (points[index - 1]?.t ?? 0))
  if (points[0].t > 0) return left
  return (left + interval((points[index + 1]?.t ?? t) - t)) / 2
}

// Une somme glissante par durée, bornée par les coupures de 10 secondes.
// Une fenêtre est valide si les watts couvrent au moins 80 % de sa durée.
function best(points, seconds) {
  // Chaque mesure du recorder clôt un intervalle, y compris à t = 1.
  const start = i => i === 0 ? 0 : points[i - 1].t
  let left = 0, energy = 0, valid = 0, result = null
  for (let i = 0; i < points.length; i++) {
    const { t, watts } = points[i]
    const dt = t - start(i)
    if (dt > 10) {
      left = i + 1
      energy = valid = 0
      continue
    }
    if (watts != null) {
      valid += dt
      energy += dt * watts
    }
    const cutoff = t - seconds
    while (left < i && points[left].t <= cutoff) {
      const first = points[left]
      if (first.watts != null) {
        const duration = first.t - start(left)
        valid -= duration
        energy -= duration * first.watts
      }
      left++
    }
    if (start(left) > cutoff) continue
    // Ne compter que la fraction du premier intervalle dans la fenêtre.
    const firstWatts = points[left].watts
    const excess = firstWatts == null ? 0 : cutoff - start(left)
    const covered = valid - excess
    if (covered >= seconds * .8) {
      result = Math.max(result ?? 0, (energy - excess * (firstWatts ?? 0)) / covered)
    }
  }
  return result == null ? null : Math.round(result)
}

export function analyze(data, ftp) {
  const points = samples(data)
  const zones = ZONES.map(() => 0)
  let weight = 0, total = 0, square = 0, count = 0
  for (let i = 0; i < points.length; i++) {
    const dt = durationAt(points, i)
    const { watts } = points[i]
    if (watts == null || dt === 0) continue
    const zone = zoneIndex(watts, ftp)
    if (zone >= 0) zones[zone] += dt
    count++
    weight += dt
    total += watts * dt
    square += watts * watts * dt
  }
  const mean = weight ? total / weight : null
  const deviation = count > 1 ? Math.sqrt(Math.max(0, square / weight - mean * mean)) : null
  const cv = mean && deviation != null ? 100 * deviation / mean : null
  const efforts = Object.fromEntries(DURATIONS.map(s => [s, best(points, s)]))
  return { points, efforts, zones, weight, mean, deviation, cv }
}

export function compare(summary, history) {
  const others = history.filter(s => s.id !== summary.id && s.profile_id === summary.profile_id &&
    (s.activity_type || 'cycling') === (summary.activity_type || 'cycling') &&
    !!s.demo === !!summary.demo && s.started_at <= summary.started_at)
    .sort((a, b) => b.started_at.localeCompare(a.started_at))
  const previous = others[0]
  const records = {}
  for (const key of ['avg_power_watts', 'avg_cadence_rpm', 'duration_seconds', 'max_power_watts']) {
    records[key] = !!previous && summary[key] > 0 && others.every(s => summary[key] > (s[key] ?? 0))
  }
  const top = [summary, ...others].filter(s => s.avg_power_watts != null)
    .sort((a, b) => b.avg_power_watts - a.avg_power_watts).slice(0, 3)
  return { previous, records, top }
}
