import { clamp } from './math.js'

export const riderWeightRange = [45, 120]

export const defaults = {
  body: 75, bike: 9, quality: 'high', intensity: 70, wheel: 2105, circuit: 'riviera', detours: 0,
  count: 4, level: 'sport', workout: '', sound: true,
}

const key = 'velosim.preferences.1'

export function loadSettings() {
  const values = { ...defaults }
  try {
    const saved = JSON.parse(localStorage.getItem(key))
    for (const [k, def] of Object.entries(defaults)) {
      if (typeof saved?.[k] === typeof def) values[k] = saved[k]
    }
  } catch { /* Stockage local bloqué. */ }
  for (const [k, min, max] of [
    ['body', ...riderWeightRange], ['bike', 3, 60], ['intensity', 0, 100], ['wheel', 50, 3500], ['count', 0, 10],
  ]) values[k] = Number.isFinite(values[k]) ? clamp(values[k], min, max) : defaults[k]
  if (!Number.isInteger(values.detours) || values.detours < 0 || values.detours > 15) values.detours = 0
  values.count = Math.round(values.count)
  if (!['easy', 'sport', 'race'].includes(values.level)) values.level = defaults.level
  if (!['high', 'medium'].includes(values.quality)) values.quality = defaults.quality
  return values
}

export function saveSettings(options) {
  try {
    const data = Object.fromEntries(Object.keys(defaults).map(k => [k, options[k]]))
    localStorage.setItem(key, JSON.stringify(data))
  } catch { /* Les réglages restent en mémoire. */ }
}

export const inFullscreen = () => Boolean(document.fullscreenElement || document.webkitFullscreenElement)

export async function fullScreen(enable) {
  if (inFullscreen() === enable) return true
  const root = document.documentElement
  try {
    if (enable) {
      if (root.requestFullscreen) await root.requestFullscreen({ navigationUI: 'hide' })
      else if (root.webkitRequestFullscreen) await root.webkitRequestFullscreen()
      else return false
    } else if (document.exitFullscreen) await document.exitFullscreen()
    else document.webkitExitFullscreen()
    return true
  } catch {
    return false
  }
}

let sentinel
let requested = 0

export async function wake(enable) {
  const id = ++requested
  if (!enable) {
    const old = sentinel
    sentinel = null
    if (old) await old.release().catch(() => {})
    return
  }
  if (!navigator.wakeLock || document.hidden || (sentinel && !sentinel.released)) return
  try {
    const result = await navigator.wakeLock.request('screen')
    if (id !== requested) await result.release()
    else sentinel = result
  } catch { /* Indisponible en économie de batterie. */ }
}
