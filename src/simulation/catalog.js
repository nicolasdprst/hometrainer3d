import { circuits } from './circuits.js'
import preview from './ventoux-preview.json' with { type: 'json' }
import { clamp, mix } from '../math.js'

const base = './col-assets/ventoux/'
export const catalog = [...circuits, {
  ...preview, base, length: preview.lengthM, gain: preview.elevationGainM,
  lowest: 0, highest: preview.profile.at(-1)[1], difficulty: 'Ascension • Point à point',
  at(s) {
    const i = Math.max(1, this.profile.findIndex(p => p[0] >= s))
    const [a,y] = this.profile[i-1], [b,h] = this.profile[i]
    return { y: mix(y,h,(s-a)/(b-a)) }
  },
}]

export function measuredRoute(data) {
  const length = data.lengthM
  const path = data.points.map(([s,x,y,z,,grade]) => ({ s,x,y,z,grade }))
  path.at(-1).s = length
  for (const [i,p] of path.entries()) {
    const a = path[Math.max(0,i-1)], b = path[Math.min(i+1,path.length-1)]
    const d = Math.hypot(b.x-a.x,b.z-a.z)
    p.dx = (b.x-a.x)/d
    p.dz = (b.z-a.z)/d
  }
  for (const [i,p] of path.entries()) {
    const a = path[Math.max(0,i-1)], b = path[Math.min(i+1,path.length-1)]
    p.curve = (a.dx*b.dz-a.dz*b.dx)/(b.s-a.s)
  }
  function at(distance, lateral = 0, out = {}) {
    const s = clamp(distance,0,length)
    let lo = 0, hi = path.length-1
    while (hi-lo > 1) {
      const mid = (lo+hi)>>1
      if (path[mid].s <= s) lo = mid
      else hi = mid
    }
    const a = path[lo], b = path[hi], t = (s-a.s)/(b.s-a.s)
    const dx = mix(a.dx,b.dx,t), dz = mix(a.dz,b.dz,t)
    const norm = Math.hypot(dx,dz)
    out.dx = dx/norm
    out.dz = dz/norm
    out.x = mix(a.x,b.x,t)-lateral*out.dz
    out.z = mix(a.z,b.z,t)+lateral*out.dx
    out.y = mix(a.y,b.y,t)
    out.altitude = out.y + data.origin.elevationM
    out.grade = mix(a.grade,b.grade,t)
    out.curve = mix(a.curve,b.curve,t)
    return out
  }
  return { ...data, length, path, at, gain: data.elevationGainM, lowest: 0, highest: path.at(-1).y }
}
