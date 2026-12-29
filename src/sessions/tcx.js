import { samples } from './analytics.js'

// Export autonome, aucune adresse ou information de compte dans le fichier.
export function tcx(record, data) {
  const started = Date.parse(record.started_at)
  const id = new Date(started).toISOString()
  const track = samples(data).map(p => {
    const stamp = Date.parse(p.timestamp)
    const time = new Date(Number.isFinite(stamp) ? stamp : started + p.t * 1000).toISOString()
    return `<Trackpoint><Time>${time}</Time>
      ${p.altitude == null ? '' : '<AltitudeMeters>' + p.altitude + '</AltitudeMeters>'}
      ${p.distance == null ? '' : '<DistanceMeters>' + p.distance + '</DistanceMeters>'}
      ${p.heartRate > 0 ? '<HeartRateBpm><Value>' + Math.round(p.heartRate) + '</Value></HeartRateBpm>' : ''}
      ${p.cadence == null ? '' : '<Cadence>' + Math.round(p.cadence) + '</Cadence>'}
      <Extensions><TPX xmlns="http://www.garmin.com/xmlschemas/ActivityExtension/v2">
      ${p.speed == null ? '' : '<Speed>' + (p.speed / 3.6).toFixed(3) + '</Speed>'}
      ${p.watts == null ? '' : '<Watts>' + Math.max(0, Math.round(p.watts)) + '</Watts>'}
      </TPX></Extensions></Trackpoint>`
  }).join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>
<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2">
<Activities><Activity Sport="${record.activity_type === 'elliptical' ? 'Other' : 'Biking'}">
<Id>${id}</Id><Lap StartTime="${id}">
<TotalTimeSeconds>${Number(record.duration_seconds)}</TotalTimeSeconds>
<DistanceMeters>${Number(record.distance_meters)}</DistanceMeters>
<Calories>${Math.round(record.energy_kcal ?? 0)}</Calories><Intensity>Active</Intensity>
<TriggerMethod>Manual</TriggerMethod><Track>${track}</Track>
</Lap></Activity></Activities></TrainingCenterDatabase>`
}

export function exportTcx(record, data) {
  const file = new Blob([tcx(record, data)], { type: 'application/vnd.garmin.tcx+xml' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = 'VeloSim-' + new Date(record.started_at).toISOString().slice(0, 19).replaceAll(':', '-') + '.tcx'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
