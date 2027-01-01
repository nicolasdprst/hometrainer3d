import { randomSeed } from '../math.js'
import { lampPost } from './architecture.js'
import { lerp, point, tint, up, yaw } from './geometry.js'
import { grasses, pick } from './vegetation.js'

// Traverses, isolateurs et conducteurs. Les portées sont découpées en
// rubans double face aux deux extrémités communes, sans tube par câble.
export function powerLine(b, route, start, end, side, terminal = false) {
  const post = route.at(start), next = route.at(end)
  const offset = route.routeWidthM ? 4.65 : 4.99
  const at = (p,x,h) => point(p,side*(offset+x),h)
  const a = yaw(post), wood = 0x80513b, iron = 0x3e4648
  b.tube(at(post,0,-1),at(post,0,8.52),.151,wood,6,.095)
  b.tube(at(post,0,-.49),at(post,0,.8),.187,0x8c8275,5)
  b.box(at(post,0,7.77),2.77,.16,.17,iron,a)
  for(const s of [-1,1]) b.tube(at(post,0,6.81),at(post,s*.89,7.73),.061,iron,4)
  for (const x of [-1.17,0,1.17]) {
    const h = x ? 8.19 : 8.83
    b.tube(at(post,x,h-.39),at(post,x,h),.062,iron,4)
    b.tube(at(post,x,h-.27),at(post,x,h-.08),.116,0x9acabf,6,.091)
    if (terminal) continue
    const a=at(post,x,h), z=at(next,x,h)
    let prev=a
    for (let k=1; k<=8; k++) {
      const t=k/8
      const pt=up(lerp(a,z,t),-4.1*t*(1-t))
      b.quad(prev,pt,up(pt,.042),up(prev,.042),iron)
      b.quad(prev,pt,[pt[0]+post.dz*.041,pt[1],pt[2]-post.dx*.041],
        [prev[0]+post.dz*.041,prev[1],prev[2]-post.dx*.041],iron)
      prev=pt
    }
  }
  if (terminal) {
    b.box(at(post,.28,5.63),.58,.83,.65,0x84949a,a)
    b.box(at(post,.28,6.08),.68,.09,.75,iron,a)
  }
}

function stop(b,p,level,coast) {
  const at=(x,h,d=0)=>point(p,5+x,level+h,d)
  const box=(x,h,d,w,t,l,c)=>b.box(at(x,h,d),w,t,l,c,yaw(p))
  b.box(at(.91,-.22),2.64,.52,5.44,0xd1bb93,yaw(p))
  for (const d of [-1.81,1.81]) {
    box(1.76,1.21,d,.15,2.56,.16,0x36544e)
    box(.16,1.19,d,.11,2.49,.14,0x36544e)
  }
  box(1.8,1.25,0,.07,2.3,3.8,coast ? 0x47887e : 0x76513e)
  box(.92,2.49,0,2.42,.21,4.35,coast ? 0xd57346 : 0x374852)
  box(.92,2.31,0,2.31,.15,4.18,0xf6daba)
  for (const d of [-.97,.97]) box(1.14,.29,d,.45,.48,.12,0x37424b)
  for (const h of [.57,.88,1.12]) box(h<.7 ? 1.14 : 1.45,h,-.33,h<.7 ? .64 : .1,.19,2.45,0xc58244)
  box(1.7,1.44,1.27,.1,1.39,.7,0xf5ebd7)
  box(.02,1.21,-2.16,.09,2.58,.09,0x395657)
  box(.02,2.23,-2.16,.66,.68,.1,0xf4cb57)
  box(.02,2.23,-2.23,.51,.5,.05,0x266781)
  box(.02,2.23,-2.26,.34,.25,.031,0xfff3d9)
}

function directions(b,p) {
  const a = yaw(p), pole=point(p,4.83,0)
  b.box(up(pole,.91),.148,2.95,.148,0x795b42,a)
  for (let i=0;i<3;i++) {
    const s=i===1 ? -1 : 1
    const pos=(x,y)=>point(p,4.83+x*s,2.18-i*.29+y,-.096)
    const col=i===1 ? 0x307165 : 0xf2bc54
    b.box(pos(.31,0),1.04,.23,.09,col,a)
    b.triangle(pos(.83,-.115),pos(1.03,0),pos(.83,.115),col)
    b.box(point(p,4.83+.33*s,2.18-i*.29,-.15),.53,.042,.026,i===1 ? 0xffe6bf : 0x715238,a)
  }
}

const fresh = [0x93aa4e,0x839d55,0xb0b855,0x6a8b49]
const dry = [0xa1ad57,0xd0b660,0x839450,0x6f934d]
const straw = [0xcd883a,0xd5a64e,0x9c9b43,0xbcaa56]

// Taches de graminées sur la bande des accotements. Le même flux aléatoire
// en qualité moyenne et élevée laisse les arbres et les bâtiments en place.
function verge(ctx) {
  const {route,from,to,index,nature,high} = ctx
  const alpine = route.id === 'alpine'
  if (alpine && route.at(from).y>1780) return
  const rand = randomSeed(551 + index*281)
  const colors = alpine ? fresh : route.id==='forest' ? straw : dry
  const count = high ? 15 : 10
  for (const side of [-1,1]) {
    for (let i=0; i<count; i++) {
      const s=from+(to-from)*(i+rand())/count
      const height=.18+rand()*.31
      const shade=pick(colors,rand)
      for (let k=0;k<4;k++) {
        const p=route.at(s+(k-1.5)*.24)
        const v=point(p,side*(3.92+.48*rand()),-.05)
        grasses(nature,rand,v,height*(.64+.57*rand()),tint(shade,.85+.4*rand()),4)
      }
    }
  }
}

export function roadside(ctx, plan) {
  const {route,from,to,solid,index,lights} = ctx
  const sector = plan.sectors[index]
  verge(ctx)
  if (sector.poles) {
    const mid = (from+to)/2
    powerLine(solid,route,from,mid,1)
    powerLine(solid,route,mid,to,1,!plan.sectors[index+1]?.poles)
  }
  if (sector.lamps && !lights.length) {
    for (const t of [.25,.75]) {
      const s=from+(to-from)*t
      lampPost(solid,route.at(s),1,4.74,-.08,true)
      lights.push([s,1])
    }
  }
  if (sector.lamps && !plan.sectors[index-1]?.lamps) stop(solid,route.at(from+20),.11,route.id==='riviera')
  else if (index%13===4 && !sector.poles) directions(solid,route.at(from+9))
}
