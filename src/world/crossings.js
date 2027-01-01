import { clamp, mix } from '../math.js'
import { point, tint, up, yaw } from './geometry.js'
import { boulder, pick } from './vegetation.js'
import { coast, mountain } from './palettes.js'
import { lampPost, paintedLight } from './architecture.js'
import { shelter } from './landmarks.js'

// Le tablier suit la spline de la route. Les deux secteurs ont les mêmes
// points d'attache au milieu du pont, y compris si le worker construit le second.
function bridge({ route, from, to, solid: b, high, lights }, site) {
  const { start, end, style } = site
  const suspension = style === 'suspension', truss = style === 'truss'
  const steel = suspension ? 0x23666a : truss ? 0x974331 : 0xb54930
  const trim = suspension ? 0x86bcb0 : truss ? 0xe9ac6a : 0xe57d46
  const dark = suspension ? 0x284750 : 0x513b41
  const span = end-start, step = span/32
  const w = 5.86
  const at = (i,x,y) => point(route.at(start + i*step),x,y)
  const beam = (a,z,r,c) => b.loft(a,z,[[0,r],[1,r]],c,4,{ caps:false, twist:Math.PI/4 })
  const rise = i => {
    if (truss) return 7.24
    if (suspension) return i<4 || i>28 ? .84 + 3.65*Math.min(i,32-i) : 3.26 + 12.18*((i-16)/12)**2
    return .22 + 13.7*(1-((i-16)/16)**2)
  }
  const first = Math.round((from-start)/step), last = Math.round((to-start)/step)
  for (let i=first; i<last; i++) {
    const p = route.at(start+i*step)
    const a = yaw(p)
    for (const side of [-1,1]) {
      const v = (j,x,y) => at(j,x*side,y)
      const band = (x,h,z,k,c,d=c) => b.quad(v(i,x,h),v(i+1,x,h),v(i+1,z,k),v(i,z,k),c,d)
      band(4,-.14,4,.13,0x897d77,0xf2e5cf)
      band(4,.13,6.32,.13,0xe3ceac,0xb7a58d)
      band(6.32,.13,6.32,-1.02,0xc0ad9a,0x665f66)
      band(4.39,.16,4.39,.39,dark,steel)
      band(4.39,.39,4.56,.39,steel)
      b.box(v(i,4.48,.63),.14,1.08,.14,steel,a)
      beam(v(i,4.48,1.13),v(i+1,4.48,1.13),.106,trim)
      beam(v(i,4.48,.72),v(i+1,4.48,.72),.05,steel)
      if (high) {
        b.tier = 1
        for (let k=1;k<5;k++) beam(v(i+k/5,4.48,.38),v(i+k/5,4.48,1.12),.036,dark)
        b.tier = 0
      }
      beam(v(i,w,rise(i)),v(i+1,w,rise(i+1)),suspension ? .17 : .48,steel)
      if (!suspension) beam(v(i,w-.29,rise(i)+.29),v(i+1,w-.29,rise(i+1)+.29),.105,trim)
      if (truss && i%2===0) {
        beam(v(i,w,i%4 ? rise(i) : .15),v(i+2,w,i%4 ? .15 : rise(i)),.31,steel)
        beam(v(i,w,.17),v(i,w,rise(i)),.19,dark)
        b.box(v(i,w,.48),.82,.75,.86,dark,a)
      } else if (!truss && (suspension || i%2===0)) {
        beam(v(i,w,.15),v(i,w,rise(i)),suspension ? .057 : .103,dark)
      }
      if (suspension && (i===4 || i===28)) {
        b.box(v(i,w,-7.2),2.32,15.4,3.8,0xb4a594,a,0x756963)
        b.box(v(i,w,7.98),1.08,16,1.39,0xf1dfbc,a,0x988776)
        b.box(v(i,w,1.02),1.33,2.05,1.67,steel,a)
        for (const h of [2.12,12.4,15.65]) b.box(v(i,w,h),1.41,.4,1.73,trim,a)
        b.box(v(i,w,16.05),1.57,.48,1.94,steel,a)
        beam(v(i,w,7.52),v(i,2.22,11.23),.47,steel)
      }
      if (i%8===2 && !truss) {
        const s = start+i*step
        lampPost(b,p,side,4.85,.13)
        lights.push([s,side])
      }
    }
    if (suspension && (i===4 || i===28)) {
      b.box(point(p,0,11.4),12.1,.98,1.17,steel,a)
      b.box(point(p,0,12.02),12.32,.27,1.46,0xffebc3,a)
      for (let j=-4; j<=4; j++) {
        const x = j*1.1
        beam(at(i,x,12.05),at(i,x+.51,13.07),.114,trim)
        beam(at(i,x+.51,13.07),at(i,x+1.1,12.05),.114,trim)
      }
      b.box(point(p,0,13.14),11.9,.26,.61,steel,a)
    }
    if (truss && i%2===0 || style==='arch' && i>=6 && i<=26 && i%4===2) {
      beam(at(i,-w,rise(i)),at(i,w,rise(i)),.32,steel)
      if (truss) {
        for (const side of [-1,1]) {
          beam(at(i,side*w,4.38),at(i,side*3.1,rise(i)),.23,trim)
          beam(at(i,side*w,7.19),at(i+2,-side*w,7.19),.127,dark)
        }
      }
    }
  }
}

const arch = [[-6.12,-.28],[-6.12,2.74],[-5.85,3.91],[-5.04,5.04],[-3.73,5.9],[-1.95,6.44],
  [0,6.62],[1.95,6.44],[3.73,5.9],[5.04,5.04],[5.85,3.91],[6.12,2.74],[6.12,-.28]]
const ring = (p,i,scale,d=0) => {
  const [x,y] = arch[i]
  return point(p,x*scale,y+Math.max(0,y-2.74)*(scale-1),d)
}

// Claveaux, piédroits et couronnement de pierre. L'ouverture laisse libres
// les quatre positions de caméra et les lignes de course des autres vélos.
function portal(b,p,dir,limestone,viaduct) {
  const a = yaw(p)
  const stone = limestone ? 0xdbb88e : 0xa39a93
  const pale = limestone ? 0xffe6bc : 0xdacebd
  const v = (x,h,d=0) => point(p,x,h,d*dir)
  for (let i=0; i<arch.length-1;i++) {
    const left = ring(p,i,1.135), right = ring(p,i+1,1.135)
    if (i && i<11) b.quad(left,right,v(arch[i+1][0]*1.135,8.15),v(arch[i][0]*1.135,8.15),stone,pale)
    const inside = k => ring(p,k,1,dir*.31)
    const edge = k => ring(p,k,1.135,dir*.31)
    b.quad(inside(i),inside(i+1),edge(i+1),edge(i),i%2 ? pale : tint(pale,.82))
    b.quad(inside(i),ring(p,i,1),ring(p,i+1,1),inside(i+1),tint(stone,.61))
    b.quad(edge(i),left,right,edge(i+1),stone)
  }
  for (const side of [-1,1]) {
    const x = side*6.94, far = side*(viaduct ? 21 : 8.86)
    b.quad(v(x,-1),v(far,-1),v(far,8.15),v(x,8.15),tint(stone,.61),pale)
    b.box(v(side*7.79,3.86,.19),1.1,8.52,.88,stone,a,tint(stone,.58))
    b.box(v(side*7.79,7.86,.2),1.33,.36,1.05,pale,a)
    b.box(v(side*6.53,2.74,.35),1.17,.29,.45,pale,a)
    b.box(v(side*5.87,.69,.65),.37,1.69,.55,0xdac297,a)
    for (let j=0;j<3;j++) b.box(v(side*5.87,.52+j*.37,.65),.39,.16,.57,0x393e47,a)
  }
  const width = viaduct ? 42 : 18.4
  b.box(v(0,8.27),width,.42,1.03,pale,a)
  b.box(v(0,7.09,.39),1.13,1.03,.44,pale,a)
  b.box(v(0,7.15,.62),.56,.6,.05,0x315860,a)
  if (viaduct) {
    for(let i=-10;i<=10;i++) b.box(v(i*2,8.92),.15,1.16,.16,0x41494b,a)
    for(const h of [8.78,9.43]) b.box(v(0,h),42,.14,.17,0x365353,a)
  }
}

function tunnel({ route, solid:b, lights }, work) {
  const { entrance, exit, style } = work
  const gallery = style==='gallery', viaduct = style==='viaduct'
  const limestone = route.id === 'riviera'
  const n = viaduct ? 6 : 16
  const at = i => entrance+(exit-entrance)*i/n
  const stripe = limestone ? 0x32968d : 0xd88239
  for (const [s,d] of [[entrance,-1],[exit,1]]) portal(b,route.at(s),d,limestone,viaduct)
  for (let i=0;i<n;i++) {
    const p=route.at(at(i)), q=route.at(at(i+1))
    const v = (x,h) => point(p,x,h), z = (x,h) => point(q,x,h)
    const a = yaw(p)
    const lamp = i%4===2
    const light = k => (gallery ? .59 : .32) + .36*(1-shelter(work,at(k))) + .34*(k%4===2 ? 1 : k%2 ? .46 : 0)
    for (let j=0;j<arch.length-1;j++) {
      if (gallery && !j) continue
      const color = j===0 || j===11 ? 0x93887e : 0x596071
      b.quad(ring(p,j,1),ring(p,j+1,1),ring(q,j+1,1),ring(q,j,1),
        paintedLight(color,light(i)),paintedLight(color,light(i+1)))
      if (i%4===0) {
        b.quad(ring(p,j,.978),ring(p,j+1,.978),ring(p,j+1,.978,.28),ring(p,j,.978,.28),0x6c645d)
        b.quad(ring(p,j,.978),ring(p,j+1,.978),ring(p,j+1,1),ring(p,j,1),0x958a79)
      }
    }
    for (const side of [-1,1]) {
      const band = (x,h,x1,h1,c) => b.quad(v(side*x,h),v(side*x1,h1),z(side*x1,h1),z(side*x,h),
        paintedLight(c,light(i)),paintedLight(c,light(i+1)))
      band(4,-.12,4,.14,0xbba499)
      band(4,.14,6.18,.14,0x8d8986)
      const base = side<0 && gallery
      if (base) {
        band(5.79,.1,5.79,1,0xaea395)
        band(5.79,1,6.36,1,0xdcccc0)
        if (i%2===0) b.box(v(-6.14,1.53),.75,3.35,.86,0xe5d6ba,a)
      } else {
        band(6.04,.14,6.04,1.2,0x525b65)
        band(6.04,1.2,6.04,1.42,stripe)
        band(6.04,1.42,6.04,1.49,0xf9eed6)
      }
      if (i%2===0) b.box(v(4.13*side,.22),.16,.09,.35,paintedLight(0xffc362,1.6),a)
      if (lamp) {
        b.box(v(4.26*side,5.34),.52,.22,1.93,0x363849,a)
        b.box(v(4.26*side,5.19),.46,.11,1.76,paintedLight(0xffde9b,2.2),a)
      }
    }
    if (lamp) lights.push([at(i),0])
    if (i===n/2 && !viaduct) {
      b.box(v(5.82,1.27),.46,1.96,1.02,0xbe4f31,a)
      b.box(v(5.57,1.55),.09,.62,.68,paintedLight(0xffcf84,1.06),a)
    }
    // Arase continue sur le dessus de l'ouvrage.
    const edge = viaduct ? 21 : 8.85
    b.quad(v(-edge,8.15),v(edge,8.15),z(edge,8.15),z(-edge,8.15),viaduct ? 0x7f6d5f : 0x938779)
  }
}

// Rejoindre les mêmes bandes que les secteurs voisins. La rive descend
// sous le tablier, ou contourne le gabarit libre de la voûte.
export function crossing(ctx, site, banks) {
  const { route, from, to, nature, rand } = ctx
  const colors = route.id==='riviera' ? coast.limestone : mountain.rock
  const water = route.id==='forest' ? 314.6 : 0
  let prev
  for (let i=0;i<=16;i++) {
    const s=mix(from,to,i/16), p=route.at(s)
    const rows = banks(s)
    const gap = Math.min(s-site.start,site.end-s)
    const blend = clamp(gap/(site.covered ? 5 : 14),0,1)
    for (const side of [-1,1]) {
      const row = rows[side]
      for (let j=0;j<row.length;j++) {
        const pos=row[j]
        const d=Math.hypot(pos[0]-p.x,pos[2]-p.z)
        if (!site.covered) {
          const bed = site.style==='arch' ? p.y - 22 : water - 1.65
          const depth = blend*clamp((48-d)/25,0,1)
          pos[1]=mix(pos[1], Math.min(bed,pos[1]),depth)
        } else if (d<17) {
          const top = site.style==='gallery' && side<0 ? 0 : 1
          const bank = clamp((d-6.32)/5,0,1)
          pos[1]=mix(pos[1],p.y-.1 + bank*top*(7.5+2.6*Math.sin(i*.68)),blend)
        }
      }
      if (!prev) continue
      const a=prev[side]
      for(let j=0;j<row.length-1;j++) {
        const c = pick(colors,rand)
        nature.ground(a[j],row[j],row[j+1],a[j+1],tint(c,.73),c)
      }
      if (site.covered && site.style!=='viaduct' && !(side<0 && site.style==='gallery') && i>1 && i<16) {
        const r = 2.8 + rand()*3
        boulder(nature,rand,point(p,side*(7.8+r),6.1),r,pick(colors,rand),1.08)
      }
    }
    if (prev && !site.covered) {
      nature.ground(prev[-1][0],rows[-1][0],rows[1][0],prev[1][0],0x777b79)
    }
    prev = rows
  }
  if (site.covered) tunnel(ctx,site)
  else bridge(ctx,site)
}
