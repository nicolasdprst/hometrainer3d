import { clamp, mod } from '../math.js'
import { keepClear } from './crowd.js'
import { nearGate } from '../simulation/segments.js'

// Repères d'auteur, sans état partagé entre le worker et le fil principal.
// Les ouvrages suivent les points de contrôle de la Corniche quand le choix
// d'un détour change les distances. Un secteur ne possède qu'un seul usage.
const plans = new WeakMap()

export function landmarks(route) {
  if (plans.has(route)) return plans.get(route)
  const count = Math.round(route.length / 52)
  const span = route.length / count
  const sectors = Array.from({ length: count }, () => ({}))
  const anchor = i => Math.round(route.anchorDistances[i] / span)
  const available = i => {
    if (!sectors[i] || sectors[i].work) return false
    for (let k = 0; k <= 6; k++) if (keepClear(route, (i + k / 6) * span)) return false
    return true
  }
  function work(first, size, style, inset = 0) {
    const start = first * span, end = (first + size) * span
    const site = { style, start, end, entrance: start + inset, exit: end - inset, covered: inset > 0 }
    for (let i = first; i < first + size; i++) if (!available(i)) return
    for (let i = first; i < first + size; i++) sectors[i].work = site
  }
  function line(first, size, lamps = false) {
    for (let i = first; i < first + size; i++) {
      if (!available(i) || nearGate(route,(i+.5)*span,span*.5+5)) continue
      if (lamps) sectors[i].lamps = true
      else sectors[i].poles = true
    }
  }
  if (route.id === 'riviera') {
    work(14, 2, route.mask & 1 ? 'arch' : 'suspension')
    work(anchor(11) - 3, 1, 'bore', 6)
    work(anchor(18) - 4, 1, 'gallery', 6)
    work(anchor(28) - 3, 2, 'suspension')
    const gorge = route.branches?.find(b => b.i === 3)
    if (gorge) work(Math.round(gorge.from / span) + 8, 1, 'bore', 6)
    else work(anchor(33) + 4, 1, 'bore', 6)
    work(anchor(37) - 3, 1, 'viaduct', 19)
    for (const i of [6, anchor(6), anchor(12) + 6, anchor(19) + 2, anchor(22) + 3, anchor(30) + 1, anchor(37) + 2]) line(i, 7)
    for (const i of [3, anchor(9) + 1, anchor(16) - 4, anchor(24) - 3, anchor(29), count - 9]) line(i, 3, true)
  } else if (route.id === 'forest') {
    work(19, 2, 'truss')
    work(63, 1, 'viaduct', 19)
    work(125, 1, 'bore', 6)
    work(155, 1, 'viaduct', 19)
    for (const i of [6, 32, 71, 95, 140, 180]) line(i, 6)
    for (const i of [24, 53, 108, 157, 199]) line(i, 3, true)
  } else if (route.id === 'alpine') {
    work(12, 1, 'bore', 6)
    work(62, 2, 'arch')
    work(110, 1, 'gallery', 6)
    work(184, 1, 'bore', 6)
    work(221, 2, 'arch')
    work(256, 1, 'gallery', 6)
    for (const i of [5, 37, 71, 242, 277]) line(i, 6)
    for (const i of [20, 92, 155, 269]) line(i, 3, true)
  }
  const plan = { sectors, span, length: route.length }
  plans.set(route, plan)
  return plan
}

// Même rampe d'adaptation à l'entrée et à la sortie pour la route,
// le vélo et les intempéries. Les deux extrémités restent à ciel ouvert.
export function shelter(work, distance) {
  if (!work?.covered) return 0
  const t = clamp((Math.min(distance - work.entrance, work.exit - distance) + 1) / 5, 0, 1)
  return t * t * (3 - 2*t)
}

export function shelterAt(plan, distance) {
  if (!plan) return 0
  const s = mod(distance, plan.length)
  return shelter(plan.sectors[Math.floor(s / plan.span)]?.work, s)
}
