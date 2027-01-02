import { raceGates } from '../simulation/segments.js'
import { Batch, point, tint, up } from './geometry.js'
import { fabrics } from './raceArt.js'
import { HALF_WIDTH } from './road.js'
import { approachSign, atlasHeight } from './sectorSigns.js'

const navy = 0x182f36, white = 0xfff5dc, metal = 0xabb7af

// Un seul lot, y compris les pieds, le textile et les faces imprimées.
// Le coin inférieur gauche de l'atlas est réservé aux pièces unies.
class RaceBatch extends Batch {
  constructor(route) {
    super({ uv: true })
    this.gates = []
    this.rows = raceGates(route).length
    this.height = atlasHeight(route)
  }

  print(a,b,c,d, row, logo, low=0, high=1) {
    const x = logo === undefined ? 0 : (logo%2)*512
    const y = row*128
    const u = (x+5)/1024, v = 1-(y+123-118*low)/this.height
    const r = (x+(logo === undefined ? 1019 : 507))/1024, t = 1-(y+123-118*high)/this.height
    const k = this.vertex(a,0xffffff,u,v)
    this.vertex(b,0xffffff,r,v)
    this.vertex(c,0xffffff,r,t)
    this.vertex(d,0xffffff,u,t)
    this.indices.push(k,k+1,k+2,k,k+2,k+3)
  }

  logo(a,b,c,d,id) {
    this.print(a,b,c,d,this.rows+Math.floor(id/2),id)
  }

  quad(a,b,c,d,color,top=color) {
    super.quad(a,b,c,d,color,top,0,0)
  }
}

// Profil de la chambre à air, puis extrusion le long d'un chemin continu.
// Les coudes partagent leurs sections avec les jambes et la traverse.
const round = [[-.84,-.54],[-.57,-.82],[-.21,-.98],[.21,-.98],[.57,-.82],[.84,-.54],
  [1,0],[.93,.44],[.64,.8],[0,1],[-.64,.8],[-.93,.44],[-1,0]]
const square = [[-.91,-.94],[.91,-.94],[1,-.79],[1,.79],[.91,.94],[-.91,.94],[-1,.79],[-1,-.79]]

function arch(b, route, gate, row, width) {
  const { type, theme } = gate
  const p = route.at(gate.s)
  const { cloth, accent } = fabrics[theme]
  const finish = type === 'finish', race = theme === 'race'
  const radius = race ? .72 : .64, x = width + radius + .07
  const bend = finish ? .76 : 1.12, h = race ? 5.4 : 5.12
  const end = h - bend, top = x - bend
  const profile = finish ? square : round
  const front = finish ? 1 : 5
  const at = (u, y, d) => point(p,u,y,d)
  const pillar = side => [
    [x*side,-.41,side,0,1.04,navy],
    [x*side,.49,side,0,1.04,navy],
    [x*side,.61,side,0,1.03,accent],
    [x*side,.86,side,0,1,cloth],
    [x*side,.95,side,0,.98,navy],
    [x*side,end-.39,side,0,.98,navy,'logo'],
    [x*side,end-.28,side,0,1,accent],
    [x*side,end,side,0,1,cloth],
    [side*(top+.707*bend),end+.707*bend,.707*side,.707,1,cloth],
    [side*top,h,0,1,1,cloth],
  ]
  const path = [...pillar(-1), ...pillar(1).reverse()]
  let last
  for (let i=0; i<path.length; i++) {
    const [u,y,nx,ny,scale] = path[i]
    const ring = profile.map(([a,z]) => at(u+nx*a*radius*scale,y+ny*a*radius*scale,z*radius*scale))
    if (last) {
      const strip = path[i > path.length/2 ? i-1 : i]
      for (let j=0; j<ring.length; j++) {
        const k = (j+1) % ring.length
        const a = last[j], b0 = ring[j], c = ring[k], d = last[k]
        if (j < front && i === path.length/2) b.print(a,b0,c,d,row,undefined,j/front,k/front)
        else if (j < front && strip[6]) b.print(a,b0,c,d,b.rows,theme === 'gravel' ? 0 : 1,j/front,k/front)
        else b.quad(a,b0,c,d,strip[5])
      }
    }
    last = ring
  }
  // Petit fanion central, coutures et sangles des deux montants.
  const y = h-radius+.05, z = -.16
  b.triangle(at(-.48,y,z),at(0,y-.73,z),at(.48,y,z),navy)
  b.triangle(at(-.29,y-.04,z-.015),at(0,y-.48,z-.015),at(.29,y-.04,z-.015),accent)
  for (const side of [-1,1]) {
    const belt = side*(top-.12)
    b.loft(at(belt-.042,h,0),at(belt+.042,h,0),[[0,radius*1.04],[1,radius*1.04]],navy,12,{caps:false})
    for (const d of [-1,1]) {
      const eye = at(side*x,3.55,d*radius*.82), foot = at(side*(width+.56),-.11,d*2.52)
      b.tube(eye,foot,.022,0x535157,4)
      b.tube(foot,up(foot,.37),.075,metal,4)
    }
  }
}

// Chaque face est orientée pour être lue depuis la route. Les barrières
// épousent la pente et les courbes sans flotter au-dessus des accotements.
function barriers(b, route, start, end, width, offset) {
  if (end-start < 2) return
  const count = Math.max(1,Math.round((end-start)/3.84))
  const lower = route.isLoop ? .08 : .015
  for (const side of [-1,1]) {
    let last
    for (let i=0;i<=count;i++) {
      const p = route.at(start+(end-start)*i/count)
      const foot = point(p,side*(width+.11),lower)
      const crown = point(p,side*(width+.15),lower+.92)
      b.tube(up(foot,-.33),up(crown,.07),.038,metal,4)
      if (last) {
        const logo = [0,0,1,3,2,1][(offset+i)%6]
        if (side > 0) b.logo(foot,last.foot,last.crown,crown,logo)
        else b.logo(last.foot,foot,crown,last.crown,logo)
        b.tube(crown,last.crown,.036,metal,4)
        b.quad(up(last.foot,-.066),up(foot,-.066),foot,last.foot,navy)
      }
      last = {foot,crown}
    }
  }
}

function sail(b, p, side, width, id) {
  const x = (width+.47)*side
  const at = (d,h,z) => point(p,x+side*d,h,z+d*side*.38)
  b.tube(at(0,-.52,0),at(0,4.23,0),.043,navy,6,.019)
  const a = at(.03,1.16,0), b0 = at(.03,4.2,0), c = at(.82,4.09,.12), d = at(.82,1.31,.12)
  if (side < 0) b.logo(a,b0,c,d,id)
  else b.logo(b0,a,d,c,id)
  b.triangle(b0,at(.39,4.36,.1),c,navy)
  b.triangle(a,at(.82,.98,.12),d,navy)
}

function stripe(b,route,gate,width) {
  const finish = gate.type === 'finish'
  const s = gate.s
  const center = !route.isLoop && finish ? s-.45 : s
  const { cloth } = fabrics[gate.theme]
  const n = finish ? 20 : 1
  for (let j=0; j<(finish ? 2 : 1); j++) {
    const a=route.at(center+(j-1)*.34), z=route.at(center+j*.34)
    for (let i=0;i<n;i++) {
      const left = width*(2*i/n-1), right = width*(2*(i+1)/n-1)
      const color = finish ? ((i+j)%2 ? white : navy) : cloth
      b.quad(point(a,left,.027),point(a,right,.027),point(z,right,.027),point(z,left,.027),tint(color,.91))
    }
  }
}

export function raceFurniture(route, from, to) {
  const gates = raceGates(route)
  const width = (route.routeWidthM ?? HALF_WIDTH*2)/2
  let batch
  for (let i=0; i<gates.length; i++) {
    const gate = gates[i], { s, type } = gate
    // Aux frontières, le tronçon aval possède l'ensemble du portique.
    if (s < from-1e-5 || (s >= to-1e-5 && !(s === route.length && to >= route.length))) continue
    batch ??= new RaceBatch(route)
    batch.gates.push(gate)
    arch(batch,route,gate,i,width)
    stripe(batch,route,gate,width)
    const pre = type === 'start' ? 18 : type === 'finish' ? 48 : 25
    const post = type === 'finish' ? 0 : type === 'start' ? 25 : 13
    barriers(batch,route,s-pre,s-1,width,i)
    barriers(batch,route,s+1,s+post,width,i+1)
    for (const side of [-1,1]) {
      sail(batch,route.at(s-pre+1),side,width,1)
      if (post) sail(batch,route.at(s+post-1),side,width,0)
      else sail(batch,route.at(s-17),side,width,0)
    }
  }
  if (batch && !route.isLoop) {
    const ground = (s, side, w) => {
      const p = route.at(s,side*w)
      return route.ground ? route.ground.at(p.x,p.z).y - p.y : 0
    }
    approachSign(route,from,to,batch,ground,batch)
  }
  return batch
}
