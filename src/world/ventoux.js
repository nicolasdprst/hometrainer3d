import { RepeatWrapping } from 'three'
import { nearGate, nearSign } from '../simulation/segments.js'
import { clamp, randomSeed, TAU } from '../math.js'
import { point, tint, up, yaw } from './geometry.js'
import { NatureBatch, windMargin } from './nature.js'
import { boulder, grasses, pick, shrub } from './vegetation.js'
import { paintedTexture } from './sky.js'

// Éclats de calcaire en aplats. Un canal pour la face claire, un pour
// l'ombre de contact et un pour la cassure. Les bords bouclent sans couture.
export function screeTexture() {
  const rand = randomSeed(41668)
  const texture = paintedTexture(512, 512, (ctx, w) => {
    ctx.fillStyle = '#000'
    ctx.fillRect(0,0,w,w)
    function facet(pts, color) {
      ctx.fillStyle = color
      ctx.beginPath()
      for (const [x,y] of pts) ctx.lineTo(x,y)
      ctx.closePath()
      ctx.fill()
    }
    for (let i=0; i<270; i++) {
      const u = rand()*w, v = rand()*w
      const size = 1.7 + 7.8*rand()**3
      for (let k=0; k<12; k++) {
        const x = (w + u + (rand()-.5)*68) % w
        const y = (w + v + (rand()-.5)*35) % w
        const r = .6 + size*rand()**2
        const angle = rand()*2 - 1
        const strength = .36 + .64*rand()
        const h = r*(.32+.54*rand())
        const dx = x < 15 ? w : x > w-15 ? -w : 0
        const dy = y < 15 ? w : y > w-15 ? -w : 0
        for (const a of dx ? [0,dx] : [0]) for (const b of dy ? [0,dy] : [0]) {
          ctx.setTransform(1,0,0,1,x+a,y+b)
          ctx.rotate(angle)
          ctx.scale(r,h)
          ctx.globalAlpha = strength
          facet([[-1,.1],[-.4,-.52],[.87,-.25],[1.32,.56],[.46,1.3],[-.7,.88]], '#00bc37')
          facet([[-1,0],[-.36,-.9],[.62,-.72],[1,.2],[-.44,.43]], '#ff0000')
          facet([[-1,0],[-.44,.43],[1,.2],[.52,.88],[-.62,.76]], '#0032b4')
        }
      }
    }
  })
  texture.colorSpace = ''
  texture.wrapT = RepeatWrapping
  return texture
}

const chalk = [0xe8dbc4,0xc0b7af,0xe1ceb4,0xa9a5aa,0xf2e5ce,0xbdafa5]
const wild = [0x899758,0x6d8d49,0xcab05f,0x9ca049,0xbba455]

// Petits groupes de buis et de genévriers entre le fossé et les grands
// pins. Ils partagent le lot de rive et son LOD, sans nouveau matériau.
function scrub(b,route,from,to,side,high) {
  const forest = route.landmarks[1].distanceM
  const clearing = route.landmarks[2].distanceM
  if (to < forest || from > clearing) return
  const rand = randomSeed(71231 + from*157 + side*791)
  const leaves = randomSeed(42071 + from*157 + side*791)
  b.tier = 1
  for (let s=from; s<to; s+=8+rand()*11) {
    if (s < forest || s > clearing || nearGate(route,s,30) || rand()<.26) continue
    const gap = 5.85+rand()*4.1
    const size = .77+rand()*.91
    for (let i=0;i<4;i++) {
      const m = s + i*1.03 + rand()*.44
      const [x,,z] = point(route.at(m),side*(gap+rand()*1.64))
      const {distance,y} = route.ground.at(x,z)
      const scale = size*(i===0 ? 1 : .38+rand()*.47)
      if (distance<5.4 || m>=to || (!high && i>1) || (side>0 && nearSign(route,m))) continue
      const foot = [x,y-.16*scale,z]
      b.tier = i<2 ? 1 : 2
      shrub(b,leaves,foot,scale,false,false)
      grasses(b,leaves,[x,y,z],.41+leaves()*.39,pick(wild,leaves),5)
    }
  }
  b.tier = 0
}

// Un lot par tronçon de 120 m, limité à la proximité de la route. Les
// touffes et les éclats fins disparaissent avant les gros blocs de rive.
export function verge(route, from, to, high) {
  const rand = randomSeed(from + 14309)
  const b = new NatureBatch()
  const w = route.routeWidthM / 2
  const root = (p, x) => {
    const v = point(p,x)
    v[1] = route.ground.at(v[0],v[2]).y
    return v
  }
  for (const side of [-1,1]) {
    scrub(b,route,from,to,side,high)
    const stride = high ? 1.18 : 1.86
    for (let s=from; s<to; s+=stride) {
      if (nearGate(route,s,26) || s>route.length-49) continue
      const p = route.at(Math.min(to,s+rand()*.65))
      const rock = clamp((p.altitude-1375)/245,0,1)
      const patch = .5 + .31*Math.sin(s*.43+side*7) + .19*Math.cos(s*.117)
      const d = w + .26 + rand()**2*1.65
      const foot = root(p, side*d)
      if (rand() < .78 * rock + .21) {
        const size = .05 + (.12 + .37*rock)*patch*rand()
        boulder(b,rand,foot,size,pick(chalk,rand),.36+rand()*.44)
        if (high && size > .21) {
          const chip = root(route.at(Math.min(s+.52,to)),side*(d+.19))
          boulder(b,rand,chip,size*.35,pick(chalk,rand),.57)
        }
      }
      if (patch > .25 && rand() > .83*rock) {
        const height = (.19+.34*rand())*(1.-.4*rock)
        grasses(b,rand,foot,height,pick(wild,rand),5)
        for (let k=1; k<=(high ? 5 : 3); k++) {
          const dist = d+.19*k + rand()*k*.26
          const at = root(route.at(Math.min(to,s+rand()*.73)),side*dist)
          grasses(b,rand,at,height*(.76+rand()*.57),pick(wild,rand),4)
        }
        if (rand() < .24 && p.altitude < 1650) {
          const hue = rand() < .45 ? 0x9c81cb : 0xffd675
          b.tier = 2
          for (let i=0;i<4;i++) {
            const a = i*TAU/4
            const base = [foot[0]+Math.cos(a)*.14,foot[1],foot[2]+Math.sin(a)*.14]
            const tip = up(base,height*(.76+rand()*.62))
            b.triangle(up(tip,.1),[tip[0]-.034,tip[1],tip[2]-.024],[tip[0]+.034,tip[1],tip[2]+.024],hue)
          }
          b.tier = 0
        }
      }
      if (patch < .28) continue
      const x = 5.3 + rand()*3.5
      const pos = root(p,side*x)
      if (rock > rand() && rand() < .48) {
        const width = .25 + 1.3*patch*rand()
        boulder(b,rand,pos,width,pick(chalk,rand),.35+rand()*.58)
      } else if (p.altitude < 1650 && rand()<.39 && s>470) {
        shrub(b,rand,pos,.54+rand()*.91, false, false)
      }
    }
    // Piquets à neige et chasse-roues sur les derniers lacets.
    for (let s=Math.ceil(from/24)*24; s<to && s<route.length-22; s+=24) {
      const p = route.at(s)
      if (p.altitude < 1440 || nearGate(route,s,26) || s>route.length-49) continue
      const base = root(p,side*(w+.76))
      b.tier = 0
      b.box(up(base,.19),.38,.83,.43,0xe6dcc8,yaw(p),0x897d76)
      b.box(up(base,.49),.39,.12,.44,0xd58432,yaw(p))
      if (side > 0 && s%48===0) {
        b.tube(up(base,.55),up(base,1.94),.036,0xe15332,4)
        b.tube(up(base,1.94),up(base,2.38),.036,0xfff0ce,4)
      }
    }
    // Petits murs de restanque aux abords de Bédoin.
    for (let s=from; s<Math.min(450,to); s+=3) {
      if (s%48<11) continue
      const p = route.at(s), q = route.at(s+3)
      const a = root(p,side*5.1), z = root(q,side*5.1)
      const c = pick(chalk,rand)
      b.quad(up(a,-.36),up(z,-.36),up(z,.78),up(a,.78),tint(c,.49),c)
      b.quad(up(a,.78),up(z,.78),point(q,side*5.57,.60),point(p,side*5.57,.60),0xf3d9b2)
    }
  }
  const g = b.geometry({ smooth:false })
  g.computeBoundingSphere()
  g.boundingSphere.radius += windMargin
  return g
}
