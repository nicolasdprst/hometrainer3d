import { Encoder, Profile } from '@garmin/fitsdk'
import { samples } from './analytics.js'
import { catalog } from '../simulation/catalog.js'
import { rivieraRoute, rivieraVariants } from '../simulation/circuits.js'
import { clamp, mix } from '../math.js'

async function positionAt(meta) {
  let route = catalog.find(r => r.id === meta?.circuit)
  if (!route) throw Error('Identifiant du circuit absent ou inconnu.')
  if (route.id === 'riviera') {
    const mask = meta.mask
    if (!Number.isInteger(mask) || mask < 0 || mask >= 2 ** rivieraVariants.length)
      throw Error('Variante de la Corniche absente ou inconnue.')
    route = rivieraRoute(mask)
  }
  if (route.isLoop) {
    // Projection locale près de l’équateur dans le Pacifique, en mètres.
    const metresPerDegree = Math.PI * 6371000 / 180
    return distance => {
      const { x, z } = route.at(distance)
      return [-z / metresPerDegree, -150 + x / metresPerDegree]
    }
  }

  const response = await fetch(route.base + 'route.json')
  if (!response.ok) throw Error('Tracé du Ventoux indisponible.')
  const { points, id } = await response.json()
  if (id !== route.id) throw Error('Tracé du Ventoux incorrect.')
  return distance => {
    let lo = 0, hi = points.length - 1
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1
      if (points[mid][0] <= distance) lo = mid
      else hi = mid
    }
    const a = points[lo], b = points[hi]
    const t = clamp((distance - a[0]) / (b[0] - a[0]), 0, 1)
    return [mix(a[7], b[7], t), mix(a[6], b[6], t)]
  }
}

const sport = { sport: 'cycling', subSport: 58 } // virtual_activity
const semicircles = degrees => Math.round(degrees * 2 ** 31 / 180)

export async function fit(summary, data) {
  const points = samples(data)
  if (!points.length || points.some(p => p.distance == null || p.distance < 0))
    throw Error('Distance manquante ou invalide pour le tracé GPS.')
  const locate = await positionAt(data.velosim)
  const startTime = new Date(summary.started_at)
  const encoder = new Encoder()
  const write = (type, fields) => encoder.onMesg(Profile.MesgNum[type],
    Object.fromEntries(Object.entries(fields).filter(([, value]) => value != null)))
  write('FILE_ID', { type: 'activity', manufacturer: 'development', product: 1, timeCreated: startTime })
  write('EVENT', { timestamp: startTime, event: 'timer', eventType: 'start' })

  let timestamp = startTime
  for (const p of points) {
    const stamp = Date.parse(p.timestamp)
    timestamp = new Date(Number.isFinite(stamp) ? stamp : +startTime + p.t * 1000)
    const [lat, lon] = locate(p.distance)
    write('RECORD', {
      timestamp, positionLat: semicircles(lat), positionLong: semicircles(lon),
      distance: p.distance, altitude: p.altitude, speed: p.speed == null ? null : p.speed / 3.6,
      heartRate: p.heartRate > 0 ? p.heartRate : null, cadence: p.cadence, power: p.watts,
      calories: p.calories,
    })
  }
  timestamp = new Date(Math.max(+timestamp, Date.parse(summary.ended_at) || 0))
  write('EVENT', { timestamp, event: 'timer', eventType: 'stopAll' })
  const totalTimerTime = summary.duration_seconds ?? points.at(-1).t
  const totals = {
    ...sport, timestamp, startTime, eventType: 'stop', messageIndex: 0,
    totalTimerTime, totalElapsedTime: Math.max(totalTimerTime, (timestamp - startTime) / 1000),
    totalDistance: summary.distance_meters ?? points.at(-1).distance,
    totalCalories: summary.energy_kcal ?? points.at(-1).calories, totalAscent: data.velosim.gain,
  }
  write('LAP', { ...totals, event: 'lap', lapTrigger: 'sessionEnd' })
  write('SESSION', { ...totals, event: 'session', firstLapIndex: 0, numLaps: 1 })
  write('ACTIVITY', { timestamp, totalTimerTime, numSessions: 1, type: 'manual', event: 'activity', eventType: 'stop' })
  return encoder.close()
}

export async function exportFit(summary, data) {
  const file = new Blob([await fit(summary, data)], { type: 'application/octet-stream' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = 'COL.-' + new Date(summary.started_at).toISOString().slice(0, 19).replaceAll(':', '-') + '.fit'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
