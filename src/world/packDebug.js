import { drift, gap, radius } from '../simulation/wheels.js'
import { TICK } from '../simulation/ride.js'

// Vue de dessus autour du joueur et liste défilante de toute la boucle.
export function packDebug(ride) {
  const panel = document.createElement('aside')
  panel.id = 'pack-debug'
  panel.style.cssText = 'position:fixed;top:4px;right:4px;background:#05151ded;color:white;z-index:9999;max-width:96vw;max-height:70vh;overflow:auto;padding:8px;font:12px monospace'
  const stats = document.createElement('div')
  const map = document.createElement('canvas')
  map.width = 600
  map.height = 130
  const ctx = map.getContext('2d')
  const list = document.createElement('pre')
  panel.append(stats, map, list)
  document.body.append(panel)
  const data = ride.pack.debug = { ai: 0, ms: 0, steps: 0 }
  let last = performance.now(), frames = 0
  return {
    dispose() { panel.remove(); delete ride.pack.debug },
    draw(calls) {
      const now = performance.now()
      frames++
      // Une avancée simulée (reprise, test) peut dépasser le délai
      // d'affichage alors que moins de 250 ms réelles se sont écoulées.
      if (now - last < 250 && data.steps * TICK < .25 && stats.textContent) return
      const average = ms => (ms / Math.max(1, data.steps)).toFixed(3)
      stats.textContent = `${Math.round(frames * 1000 / Math.max(1, now - last))} FPS · IA ${average(data.ai)} ms · simulation ${average(data.ms)} ms/pas · ${ride.pack.length} actifs · ${calls} appels GL`
      frames = data.ai = data.ms = data.steps = 0
      last = now
      ctx.clearRect(0, 0, 600, 130)
      let text = ' ID    W km/h État          Fatigue Cible Asp.  But(m) Groupe LOD Dernière décision\n'
      for (const r of ride.pack) {
        const d = gap(ride.rider.distance, r.distance, ride.route.isLoop ? ride.route.length : Infinity)
        if (d > -20 && d < 44) {
          const x = 200 + d * 10, y = 65 + r.lane * 18
          const end = y + drift(14, r.speed, r.cross) * 18
          ctx.fillStyle = '#55dce826'
          ctx.beginPath()
          ctx.moveTo(x, y - radius(0) * 18)
          ctx.lineTo(x - 140, end - radius(14) * 18)
          ctx.lineTo(x - 140, end + radius(14) * 18)
          ctx.lineTo(x, y + radius(0) * 18)
          ctx.fill()
          ctx.fillStyle = r.id ? 'white' : 'orange'
          ctx.fillText(r.id, x, y)
        }
        const pad = (v, n) => String(v).padStart(n)
        text += [pad(r.id, 3), pad(Math.round(r.watts), 4), pad(Math.round(r.speed * 3.6), 4),
          r.state.padEnd(13), pad(r.id ? Math.round(r.fatigue * 100) + '%' : '—', 7),
          pad(r.target?.id ?? '—', 5), pad(Math.round(r.draft * 100) + '%', 4), pad(r.aim.toFixed(2), 6),
          pad(r.group ?? '—', 6), r.simulationLevel.padEnd(4), r.reason ?? ''].join(' ') + '\n'
      }
      list.textContent = text
    },
  }
}
