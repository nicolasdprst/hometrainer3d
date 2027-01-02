import { coast } from './palettes.js'
import { randomSeed, TAU } from '../math.js'
import { add, lerp, mul, tint, up } from './geometry.js'

export const pick = (list, rand) => list[Math.floor(rand() * list.length)]
export const around = (p, angle, r, h) => [p[0] + r * Math.cos(angle), p[1] + h, p[2] + r * Math.sin(angle)]

// Les congères et les petites fleurs gardent leur silhouette compacte.
export function mound(b, rand, p, w, h, d, shade, sides = 6, jagged = 0.27) {
  b.loft(up(p, -h), up(p, h), [
    [0, w * 0.45, d * 0.48, tint(shade, 0.38)],
    [0.39, w, d, tint(shade, 0.79)],
    [0.82, w * 0.77, d * 0.75, shade, w * (rand() - 0.5) * 0.48],
    [1, w * 0.19, d * 0.23, tint(shade, 1.17)],
  ], shade, sides, { noise: () => (1 - 0.5 * jagged) + rand() * jagged, twist: rand() })
}

// Un feuillage se déploie par pans décalés. La partie basse, plus froide,
// reste visible sous les pointes dorées. Même flux aléatoire que mound
// pour ne pas déplacer les arbres suivants quand le niveau de détail change.
export function clump(b, rand, p, w, h, d, shade, sides = 6, jagged = .27) {
  const start = b.count
  if (w < .46 && h < .4) {
    mound(b, rand, p, w, h, d, shade, sides, jagged)
  } else {
    const lean = (rand()-.5)*.51, turn = TAU*rand()
    const dark = tint(shade,.42)
    dark.r *= .79
    dark.b *= 1.34
    const light = tint(shade,1.34)
    light.r *= 1.15
    light.b *= .83
    const low = b.vertex(up(p,-h),dark)
    const top = b.vertex(add(p,[w*lean,h,d*lean*.55]),light)
    for (let i=0; i<sides; i++) {
      const t = TAU*i/sides + turn
      const spread = 1 + (rand()-.5)*jagged
      const stagger = rand()-.5, roll = rand()-.5, tip = rand()-.5
      const x = Math.cos(t), z = -Math.sin(t)
      const vertex = (r,y,skew,c) => b.vertex([
        p[0]+w*(r*x-skew*z+lean*(y+.45)*.64),
        p[1]+h*y,
        p[2]+d*(r*z+skew*x),
      ],c)
      const a = vertex(.77*spread,-.54+stagger*.54,.19,tint(dark,1.11+roll*.42))
      vertex(spread,.01+roll*.38,-.09,tint(shade,.89+stagger*.37))
      vertex(.64*spread,.69+tip*.41,.18,tint(light,.86+tip*.35))
      const j = i+1 === sides ? low+2 : a+3
      b.indices.push(low,j,a, a,j,a+1, j,j+1,a+1, a+1,j+1,j+2, a+1,j+2,a+2, a+2,j+2,top)
    }
  }
  b.leaves(start, p[1] - h, 2*h, Math.min(160, 45*h))
}

// Petite pousse à cinq arêtes, dix triangles dans le lot de proximité.
// Le bas se fond dans la couronne et les deux pans clairs accrochent le jour.
function shoot(b,p,angle,size,shade) {
  const start = b.count, x = Math.cos(angle)*size, z = Math.sin(angle)*size
  const v = (s,y,d,c) => b.vertex([p[0]+s*x-d*z,p[1]+y*size,p[2]+s*z+d*x],c)
  const dark = tint(shade,.68), light = tint(shade,1.33)
  const a = v(-.65,-.48,0,dark)
  v(-.11,-.44,-.6,dark)
  v(.72,.04,-.48,shade)
  v(.94,.24,.14,light)
  v(.23,-.16,.62,shade)
  v(-.4,-.23,.56,dark)
  v(.12,.72,-.05,light)
  for (let i=a+1; i<=a+5; i++) {
    const j = i===a+5 ? a+1 : i+1
    b.indices.push(a,i,j,a+6,j,i)
  }
  b.leaves(start,p[1]-.5*size,1.25*size,Math.min(114,72*size))
}

export function stonePine(b, rand, p, height, detailed) {
  const h = height, lean = (rand() - 0.5) * h * 0.36
  b.anchor(p, h * .42)
  const trunk = b.count
  const root = up(p, -h * 0.42)
  const fork = add(p, [lean * .51, h * .48, -.024*h])
  const crown = add(p, [lean, h * .84, 0])
  const wood = pick([0x725440, 0x82604b, 0x695351], rand)
  const green = pick(coast.pine, rand)
  b.loft(root, fork, [[0,h*.046],[.5,h*.036],[.7,h*.024,h*.026,wood,-lean*.17,h*.015],
    [1,h*.019]],wood,6,{caps:false})
  b.loft(fork,crown,[[0,h*.021],[1,h*.009]],wood,5,{caps:false})
  b.mark(trunk, 3)
  const baseTier = b.tier
  const count = detailed ? 8 : 4
  const turn = rand() * Math.PI
  for (let i = 0; i < count; i++) {
    b.tier = Math.max(baseTier, detailed && i % 2 ? 1 : 0)
    const t = TAU * i / count + turn
    const radius = h * (.218 + rand() * .124)
    const outer = around(crown, t, radius, h * (rand() * .146 - .148))
    const branch = up(lerp(fork, outer, .65), -.046 * h)
    const size = h * (0.139 + rand() * 0.113)
    const start = b.count
    const base = lerp(fork,crown,rand()*.28)
    b.loft(base,branch,[[0,h*.014],[1,h*.009]],wood,4,{caps:false})
    b.loft(branch,outer,[[0,h*.01],[1,h*.004]],wood,4,{caps:false})
    b.mark(start,3)
    clump(b, rand, outer, size, size * .56, size, tint(green, .71 + rand() * .53), detailed ? 7 : 5, .47)
    if (detailed) {
      b.tier = 2
      const foliage = around(outer, t + .8, size * .75, size * .22)
      clump(b, rand, foliage, size * .64, size * .34, size * .73, tint(green, 1.21), 6, .48)
      shoot(b,around(outer,t,size*.93,0),t,size*.42,green)
    }
  }
  b.tier = baseTier
  clump(b, rand, crown, .328 * h, .145 * h, .337 * h, tint(green, 1.23), 9, .43)
}

export function cypress(b, rand, p, h) {
  b.anchor(p, h * .26)
  const trunk = b.count
  const wood = 0x634731
  const color = pick(coast.cypress, rand)
  b.tube(up(p, -2.91), up(p, 0.23 * h), 0.018 * h, wood, 5)
  b.mark(trunk, 3)
  const start = b.count
  const w = h * (0.055 + rand() * 0.055)
  b.loft(p, up(p, h), [[0.106, w * 0.43, w * 0.5, tint(color, 0.61)], [0.22, w],
    [0.51, w * 0.92], [0.753, w * 0.63], [0.929, w * 0.29, w * 0.38, tint(color, 1.45)],
    [1, 0.022]], color, 8, { noise: () => 0.78 + rand() * 0.41 })
  b.leaves(start, p[1], h, 190)
}

export function shrub(b, rand, p, radius, bloom, detail) {
  const color = pick(coast.shrub, rand)
  const h = radius * (0.54 + rand() * 0.62)
  if (radius > .76) b.anchor(p,radius*1.52)
  clump(b, rand, up(p,h*.41), radius*.91,h*.68,radius,color,6,.47)
  const baseTier = b.tier
  const twig = randomSeed(Math.round(p[0]*137) ^ Math.imul(Math.round(p[2]*113),5129))
  const turn = twig()*TAU
  b.tier = Math.max(baseTier, 1)
  if (detail) {
    for (let i = 0; i < 3; i++) {
      const base = around(p, turn + i * 2.094, radius * .59, h * (.34+.21*twig()))
      const size = radius * (.26 + rand() * .39)
      clump(b, rand, base, size, size * .85, size, tint(color, .75 + rand() * .61), 5, .52)
    }
  }
  // Découper la silhouette de près. Des pousses basses et des extrémités
  // couleur de jeunes feuilles évitent le même dôme répété tout le long.
  const young = tint(color,1.22)
  young.r *= 1.18
  young.b *= .76
  for (let i=0; i<(detail ? 6 : 4); i++) {
    if (i===2) b.tier = 2
    const angle = turn+i*2.4
    const t = .25+.59*twig()
    const foot = around(p,angle,radius*(.92-.36*t),h*t)
    shoot(b,foot,angle,Math.min(h,radius)*(.31+.27*twig()),i%2 ? young : color)
  }
  if (bloom) {
    b.tier = 2
    const petals = pick([0xf04b78, 0xe03577, 0xff7782, 0xfff9ec, 0xf6be43], rand)
    const n = detail ? 19 : 6
    for (let i = 0; i < n; i++) {
      const t = rand() * 0.85
      const center = around(p, rand() * TAU, radius * 0.88 * Math.sqrt(1 - t * t), h * (0.42 + t * 0.654))
      const size = radius * (0.05 + rand() * 0.098)
      const start = b.count
      const k = b.vertex(lerp(up(p,h*.22),center,.6),color)
      b.vertex(up(center,size*.73),0xffcf6b)
      for (let j=0;j<5;j++) {
        const n = b.vertex(around(center,j*TAU/5,size*1.23,j%2 ? 0 : size*.4),petals)
        const next = j===4 ? k+2 : n+1
        b.indices.push(k,n,next,k+1,next,n)
      }
      b.leaves(start,p[1],h*1.3,Math.min(150,47*h))
    }
  }
  b.tier = baseTier
}

export function grasses(b, rand, p, tall, shade, n = 7) {
  const tier = b.tier
  b.tier = 2
  const start = b.count
  const base = tint(shade, 0.43)
  for (let i = 0; i < n; i++) {
    const t = rand() * TAU
    const root = around(p, t, rand() * tall * 0.63, -0.055)
    const top = around(root, t, rand() * 0.65 * tall, tall * (0.46 + rand() * 0.67))
    const q = b.vertex(around(root, t + 1.6, tall * 0.11, 0), base)
    b.vertex(around(root, t - 1.6, tall * 0.11, 0), base)
    b.vertex(top, shade)
    b.indices.push(q, q + 1, q + 2)
  }
  b.leaves(start, p[1], tall, Math.min(196, 159*tall))
  b.tier = tier
}

export function boulder(b, rand, p, size, shade, aspect = 0.72) {
  const tier = b.tier
  b.tier = Math.max(tier, size < 0.38 ? 2 : size < 1.33 ? 1 : 0)
  const start = b.count
  if (size > 1) b.anchor(p, size * 1.55)
  const width = size * (0.57 + rand() * 0.69)
  const height = size * aspect
  const depth = size * (0.67 + rand() * 0.71)
  b.loft(up(p, -height * 1.42), up(p, height), [
    [0, width * 0.95, depth, tint(shade, 0.62)], [0.57, width, depth],
    [0.8, width * 0.67, depth * 0.87, tint(shade, 1.02), width * 0.12],
    [1, width * 0.4, depth * 0.46, tint(shade, 1.35)],
  ], shade, 6, { noise: () => 0.66 + rand() * 0.61, twist: 0.18 + rand() * 0.37 })
  b.mark(start, 2)
  b.tier = tier
}
