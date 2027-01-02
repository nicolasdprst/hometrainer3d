// Spectateurs au bord des trois circuits. Géométrie déterministe, sans DOM :
// elle est générée par le worker comme le reste du secteur.
import { TAU, mix, clamp, mod, randomSeed } from '../math.js'
import { nearGate, nearSign } from '../simulation/segments.js'
import { point, yaw } from './geometry.js'
import { pick } from './vegetation.js'

// [position sur le tour (0 à 1), longueur en mètres]
export const CROWD_ZONES = {
  riviera: [[0, 220], [0.451, 110], [0.601, 90], [0.82, 160]],
  forest: [[0, 200], [0.423, 160], [0.557, 100], [0.809, 140]],
  alpine: [[0, 200], [0.29, 140], [0.496, 320], [0.703, 130]], // 0.496 : sommet
}

// Affluence de 0 à 1, avec montée et descente progressives aux extrémités.
export function crowdDensity(route, s) {
  let density = 0
  for (const [at, length] of CROWD_ZONES[route.id] ?? []) {
    const gap = Math.abs(mod(s - at * route.length + route.length / 2, route.length) - route.length / 2)
    density = Math.max(density, clamp((length / 2 - gap) / 25, 0, 1))
  }
  return density
}

const shirts = [0xc8323c, 0xe8b948, 0x1f6f99, 0x2f8a6c, 0xe9e7e0, 0xd9712b, 0x6b3f8f, 0x24365c, 0x777f86, 0x222428]
const pants = [0x22304a, 0x3b3f46, 0x6b5b45, 0x2f4858, 0x8a8f98, 0xb3a58a]
const skins = [0xf1ba8c, 0xe0a57c, 0xba7750, 0x955932, 0x704328]
const hairs = [0x2b1d16, 0x5a3a22, 0xc9a25d, 0x17181c, 0xb8b8b8, 0x8a4a2a]
const shoes = [0x1b1e23, 0xe8e5dc, 0xc8323c, 0x2d5f91]

// Parkings des véhicules : juste avant chaque zone de foule.
export function inParking(route, s) {
  return (CROWD_ZONES[route.id] ?? []).some(([at, length]) =>
    mod(s - (at * route.length - length / 2 - 62), route.length) < 60)
}
export const keepClear = (route, s) => crowdDensity(route, s) > 0 || inParking(route, s)

// Mouvement par sommet : [x, y, z, phase]. Phase négative = éclair photo.
function move(crowd, motion, from, x, y, z, phase) {
  for (let v = from; v < crowd.vertices.length / 3; v++) motion[v] = [x, y, z, phase]
}

function spectator(b, motion, rand, p, side, lateral, ground) {
  const k = rand() < 0.14 ? 0.68 : 0.92 + rand() * 0.14
  const wide = 0.88 + rand() * 0.28
  // across > 0 : vers la chaussée ; along : dans le sens de la route.
  const at = (along, h, across = 0) => point(p, side * (lateral - across * k), ground + h * k, along * k)
  const inward = [p.dz * side, 0, -p.dx * side]
  const shirt = pick(shirts, rand), trousers = pick(pants, rand), skin = pick(skins, rand)
  const hair = pick(hairs, rand), shorts = rand() < 0.4
  const pose = pick(['cheer', 'cheer', 'clap', 'clap', 'wave', 'wave', 'photo', 'calm'], rand)
  const phase = 0.01 + rand() * TAU
  const hop = pose === 'cheer' ? 0.06 : pose === 'calm' ? 0.006 : 0.018
  const next = () => b.vertices.length / 3

  b.tier = 0
  const stride = 0.08 + rand() * 0.07
  const shoe = pick(shoes, rand)
  for (const s of [-1, 1]) {
    b.box(at(s * stride, 0.04, 0.03), 0.095 * k, 0.08 * k, 0.19 * k, shoe, yaw(p))
    b.tube(at(s * stride, 0.06), at(s * 0.085, 0.47), 0.05 * k, shorts ? skin : trousers, 4, 0.064 * k)
    b.tube(at(s * 0.085, 0.45), at(s * 0.085, 0.9), 0.066 * k, trousers, 4, 0.09 * k)
  }
  const upper = next()
  // Hanches, taille, poitrine, épaules arrondies : section elliptique.
  const r = v => v * k * wide
  const stripe = rand() < 0.28 ? pick(shirts, rand) : shirt
  b.loft(at(0, 0.84), at(0, 1.52), [
    [0, r(0.15), r(0.11), trousers], [0.14, r(0.165), r(0.12), shirt], [0.38, r(0.135), r(0.095), stripe],
    [0.68, r(0.19), r(0.125), shirt], [0.86, r(0.2), r(0.11)], [1, r(0.07), r(0.06)],
  ], shirt, 6)
  b.tube(at(0, 1.49), at(0, 1.58), 0.045 * k, skin, 6)
  b.loft(at(0, 1.55), at(0, 1.81), [
    [0, 0.045 * k], [0.25, 0.092 * k], [0.6, 0.108 * k], [0.86, 0.085 * k], [1, 0.025 * k],
  ], skin, 6)
  if (rand() < 0.35) {
    b.box(at(0, 1.71, 0.095), 0.13 * k, 0.036 * k, 0.03 * k, 0x16191e, yaw(p))
  }
  move(b, motion, upper, 0, hop, 0, phase)

  b.tier = 1
  const cap = rand() < 0.34
  const capColor = pick(shirts, rand)
  let from = next()
  b.loft(at(0, 1.72, -0.012), at(0, 1.835, -0.012), [
    [0, 0.112 * k], [0.55, 0.098 * k], [1, 0.03 * k],
  ], cap ? capColor : hair, 6)
  if (cap) b.box(at(0, 1.73, 0.13), 0.11 * k, 0.016, 0.14 * k, capColor, yaw(p))
  else if (rand() < 0.4) b.tube(at(0, 1.74, -0.08), at(0, 1.52, -0.11), 0.075 * k, hair, 6, 0.04)
  move(b, motion, from, 0, hop, 0, phase)

  const miniFlag = pose === 'wave' && rand() < 0.45
  const miniColors = miniFlag ? pick(flags, rand) : null
  for (const s of [-1, 1]) {
    // [le long de la route, hauteur, vers la chaussée] du coude puis de la main.
    let elbow = [0.29, 1.12, 0], hand = [0.27, 0.84, 0.04], swing = [0, 0, 0]
    if (pose === 'cheer' || (pose === 'wave' && s === 1)) {
      elbow = [0.37, 1.55, 0.05]; hand = [0.38, 1.89, 0.12]; swing = [0.16, 0.03, 0]
    } else if (pose === 'clap') {
      elbow = [0.27, 1.17, 0.09]; hand = [0.075, 1.27, 0.34]; swing = [-0.065, 0, 0]
    } else if (pose === 'photo') {
      elbow = [0.25, 1.24, 0.18]; hand = [0.07, 1.63, 0.29]
    }
    const e = at(s * elbow[0], elbow[1], elbow[2]), h = at(s * hand[0], hand[1], hand[2])
    const move1 = [p.dx * s * swing[0], hop + swing[1], p.dz * s * swing[0]]
    from = next()
    b.tube(at(s * 0.19 * wide, 1.41), e, 0.057 * k, shirt, 4, 0.042 * k)
    move(b, motion, from, 0, hop, 0, phase)
    from = next()
    b.tube(e, h, 0.038 * k, skin, 4, 0.027 * k)
    for (let v = from + 4; v < next(); v++) motion[v] = [...move1, phase]
    from = next()
    b.box(h, 0.055 * k, 0.085 * k, 0.055 * k, skin, yaw(p))
    if (miniFlag && s === 1) {
      b.tube(h, at(hand[0], hand[1] + 0.56, hand[2]), 0.012 * k, 0xd8dce2, 4)
      b.box(at(hand[0] + 0.14, hand[1] + 0.44, hand[2]), 0.28 * k, 0.2 * k, 0.018, miniColors[0], yaw(p))
      b.box(at(hand[0] + 0.28, hand[1] + 0.44, hand[2]), 0.14 * k, 0.2 * k, 0.018, miniColors[2], yaw(p))
    }
    move(b, motion, from, ...move1, phase)
  }
  if (pose === 'photo') {
    from = next()
    b.box(at(0, 1.66, 0.32), 0.05, 0.11 * k, 0.2 * k, 0x14161a, yaw(p))
    move(b, motion, from, 0, hop, 0, phase)
    // Éclair : quatre sommets confondus qui s'écartent brièvement.
    const centre = at(0, 1.69, 0.37)
    from = next()
    b.quad(centre, centre, centre, centre, 0xffffff)
    const flash = -rand() - 0.01
    ;[[-0.16, 0], [0, -0.16], [0.16, 0], [0, 0.16]].forEach(([a, y], i) => {
      motion[from + i] = [p.dx * a + inward[0] * 0.01, y, p.dz * a + inward[2] * 0.01, flash]
    })
  }
  b.tier = 0
}

const flags = [[0x0055a4, 0xf4f4f4, 0xef4135], [0x111111, 0xfdda24, 0xef3340], [0x009246, 0xf4f4f4, 0xce2b37],
  [0xae1c28, 0xf4f4f4, 0x21468b], [0xf4c300, 0xd5212e, 0xf4c300], [0xf7d038, 0xe84135, 0xf7d038],
  [0x1a1c20, 0xf4f4f4, 0x1a1c20]]

function bigFlag(b, motion, rand, p, side, lateral, ground) {
  const at = (along, h) => point(p, side * lateral, ground + h, along)
  const top = 4.6 + rand() * 1.8, colors = pick(flags, rand), phase = 0.01 + rand() * TAU
  const pattern = rand() < 0.45 ? 'horizontal' : 'vertical'
  b.box(at(0, 0.08), 0.24, 0.16, 0.24, 0x3b4048, yaw(p))
  b.tube(at(0, 0.12), at(0, top), 0.032, 0xe4e7ec, 5)
  b.box(at(0, top + 0.04), 0.085, 0.085, 0.085, 0xe8b948, yaw(p))
  const n = 9, length = 2.35, h = 1.38
  const flutter = (a, i) => [-p.dz * a, 0.06 * i / n, p.dx * a, phase + i * 0.7]
  for (let i = 0; i < n; i++) {
    const t0 = i / n, t1 = (i + 1) / n
    const drop0 = 0.06 * t0, drop1 = 0.06 * t1
    const a = at(length * t0, top - h - drop0), z = at(length * t1, top - h - drop1)
    const near = flutter(0.34 * t0, i), far = flutter(0.34 * t1, i + 1)
    if (pattern === 'horizontal') {
      for (let band = 0; band < 3; band++) {
        const y0 = band * h / 3, y1 = (band + 1) * h / 3
        const from = b.vertices.length / 3
        b.quad([a[0], a[1] + y0, a[2]], [z[0], z[1] + y0, z[2]], [z[0], z[1] + y1, z[2]], [a[0], a[1] + y1, a[2]], colors[2 - band])
        motion.splice(from, 4, near, far, far, near)
      }
    } else {
      const from = b.vertices.length / 3
      b.quad(a, z, [z[0], z[1] + h, z[2]], [a[0], a[1] + h, a[2]], colors[Math.floor(i * 3 / n)])
      motion.splice(from, 4, near, far, far, near)
    }
  }
}

function vehicle(b, rand, p, side, lateral, y) {
  const angle = yaw(p)
  const at = (across, h, along) => point(p, side * (lateral + across), y + h, along)
  const box = (across, h, along, w, tall, len, c) => b.box(at(across, h, along), w, tall, len, c, angle)
  const paint = pick([0xf2f0e8, 0xf2f0e8, 0xc8323c, 0x2d5f91, 0x8d949c, 0x23262b], rand)
  const glass = 0x224055
  const wheels = list => {
    for (const z of list) for (const s of [-1, 1]) {
      b.tube(at(s * 0.82, 0.34, z), at(s * 1.08, 0.34, z), 0.34, 0x15171b, 10)
      b.tube(at(s * 1.085, 0.34, z), at(s * 1.1, 0.34, z), 0.17, 0xb9c0c7, 8)
    }
  }
  const kind = rand()
  if (kind < 0.45) { // camping-car
    box(0, 1.62, -0.6, 2.2, 2.15, 4.1, 0xf2f0e8)
    box(0, 2.45, 1.75, 2.2, 0.55, 0.7, 0xf2f0e8)
    box(0, 1.15, 2.05, 2.1, 1.25, 1.2, 0xf2f0e8)
    box(0, 1.93, 1.9, 1.96, 0.45, 0.7, glass)
    box(0, 1.05, -0.6, 2.23, 0.16, 4.12, pick([0xc8323c, 0x2d5f91, 0xd9712b], rand))
    for (const z of [-1.9, -0.3]) box(0, 1.95, z, 2.23, 0.55, 0.85, glass)
    box(-1.12, 1.35, 0.8, 0.04, 1.55, 0.6, 0xc9c7bf)
    wheels([-1.7, 1.8])
    // Auvent replié côté route, table et chaise de camping.
    box(-1.22, 2.6, -0.8, 0.16, 0.16, 3.2, 0x2d5f91)
  } else if (kind < 0.7) { // caravane
    box(0, 1.45, 0, 2.15, 1.75, 3.6, 0xf2f0e8)
    box(0, 2.42, 0, 1.95, 0.22, 3.25, 0xe4e1d8)
    box(0, 1.1, 0, 2.18, 0.14, 3.62, 0x2f8a6c)
    for (const z of [-1, 0.95]) box(0, 1.75, z, 2.18, 0.55, 0.8, glass)
    box(0, 0.62, 2.25, 0.09, 0.09, 1, 0x3b3f46)
    wheels([-0.1])
  } else { // voiture
    box(0, 0.72, 0, 1.85, 0.62, 4.1, paint)
    box(0, 1.3, -0.35, 1.72, 0.55, 2.2, glass)
    box(0, 1.62, -0.45, 1.76, 0.12, 1.85, paint)
    for (const z of [-1.3, 0.55]) box(0, 1.3, z, 1.75, 0.55, 0.1, paint)
    for (const s of [-0.65, 0.65]) {
      box(s, 0.82, 2.06, 0.35, 0.16, 0.04, 0xfff6d0)
      box(s, 0.82, -2.06, 0.35, 0.16, 0.04, 0xb3202a)
    }
    wheels([-1.35, 1.35])
  }
}

// Plateforme avec talus : garantit un sol sous les gens et les véhicules.
function pad(b, a, z, side, inner, outer, ya, yz) {
  const v = (p, w, h) => point(p, side * w, h)
  const gravel = 0xa89a82, soil = 0x776953
  b.quad(v(a, inner, ya), v(z, inner, yz), v(z, outer, yz), v(a, outer, ya), gravel)
  b.quad(v(a, outer, ya), v(z, outer, yz), v(z, outer + 0.9, yz - 5), v(a, outer + 0.9, ya - 5), soil, gravel)
  for (const [p, y] of [[a, ya], [z, yz]]) {
    b.quad(v(p, inner, y), v(p, outer, y), v(p, outer + 0.9, y - 5), v(p, inner, y - 5), soil)
  }
}

// Quelques goélands au-dessus de la baie et des martinets près des cols.
// Réutiliser le lot déjà animé des spectateurs et ses quatre composantes.
function flock(batch, motion, route, s, index) {
  const rand = randomSeed(401 + index*519)
  const coast = route.id === 'riviera'
  const color = coast ? 0xf6edd8 : 0x4c4952
  for (let i=0; i<5; i++) {
    const center = point(route.at(s), -15 - rand()*9, 8 + rand()*4, 16 + i*2.7)
    const phase = 32 + rand()*.73 + index%5
    const scale = .68 + .43*rand()
    function vertex(x,y,z) {
      const dx=x*scale, dz=z*scale
      const k=batch.vertex([center[0]+dx,center[1]+y*scale,center[2]+dz],color)
      motion[k]=[dx,y,dz,phase]
      return k
    }
    const beak=vertex(0,0,.33), tail=vertex(0,.04,-.43)
    for (const side of [-1,1]) {
      const wing=vertex(.48*side,.17,.12), joint=vertex(.36*side,.08,-.13)
      const tip=vertex(1.02*side,.14,-.27)
      batch.indices.push(beak,tail,joint,joint,wing,beak,joint,tip,wing)
    }
  }
  batch.flight = 10
}

// ground(s, side, lateral) : hauteur du terrain relative à la route.
function spectators({ route, from, to, index, high, crowd, solid, nature, ground, placements }, motion) {
  const rand = randomSeed(index * 9277 + 1931)
  const level = -0.05
  const stand = (s, side, w) => Math.max(level, ground(s, side, w))
  // Un petit groupe en premier rang, sur le bas-côté opposé au muret.
  const fans = route.id === 'riviera' && crowdDensity(route, from + 18) > .65
  if (fans) {
    const phase = randomSeed(0x46414e + index * 8951)
    for (let i = 0; i < (high ? 2 : 1); i++) {
      const s = 15 + 1.4 * i, p = route.at(from + s)
      if (nearSign(route,from+s)) continue
      const farmer = (index + i) % 2 === 0
      placements.push({
        id: farmer ? 'modular_men/Farmer' : 'modular_women/Casual',
        position: point(p, 5.06, stand(from + s, 1, 5.06) - .035), s,
        yaw: yaw(p) - Math.PI / 2 + .28, height: farmer ? 1.84 : 1.69, phase: phase(), range: 62,
      })
    }
  }
  const step = (to - from) / 24
  for (const side of [-1, 1]) {
    for (let s = from; s < to - 0.1; s += step) {
      if (!crowdDensity(route, s + step / 2)) continue
      // Accotement seulement là où le terrain descend.
      if (ground(s + step / 2, side, 5.6) < level) {
        pad(nature, route.at(s), route.at(s + step), side, 4.45, 5.65, level, level)
      }
    }
    for (let s = from; s < to; s += 0.82) {
      if (nearGate(route,s,2.4) || (side > 0 && nearSign(route,s))) continue
      if (fans && side === 1 && s > from + 14 && s < from + (high ? 17.4 : 16.2)) continue
      const density = crowdDensity(route, s)
      for (let row = 0; row < (high ? 2 : 1); row++) {
        if (rand() >= density * (row ? 0.3 : 0.65)) continue
        const lateral = 4.68 + row * 0.55 + rand() * 0.12
        const at = s + rand() * 0.2
        spectator(crowd, motion, rand, route.at(at), side, lateral, stand(at, side, lateral))
        if (!row && rand() < 0.018) bigFlag(crowd, motion, rand, route.at(at + 0.4), side, 5.5, stand(at, side, 5.5))
      }
    }
  }
  // Véhicules : créneaux de 7,5 m, du côté le moins pentu.
  for (let s = Math.ceil(from / 7.5) * 7.5; s < to; s += 7.5) {
    if (!inParking(route, s) || !inParking(route, s + 3) || rand() < 0.2) continue
    const side = ground(s, -1, 8) < ground(s, 1, 8) ? -1 : 1
    if (side > 0 && nearSign(route,s)) continue
    const y = Math.max(level, ground(s, side, 7.6))
    if (y > 1.4) continue
    pad(nature, route.at(s - 3.75), route.at(s + 3.75), side, 4.45, 8.2, y, y)
    vehicle(solid, rand, route.at(s), side, 6.7, y)
    if (rand() < 0.6) spectator(crowd, motion, rand, route.at(s + 3.2), side, 5.2, y)
  }
  // Petits groupes isolés entre les grandes zones.
  const s = mix(from, to, rand()), side = rand() < 0.5 ? -1 : 1
  if (rand() < 0.3 && !keepClear(route, s) && !nearGate(route,s,25)) {
    const size = 1 + Math.floor(rand() * 3)
    for (let i = 0; i < size; i++) {
      const at = s + i * 0.8, lateral = 4.7 + rand() * 0.2
      if (side > 0 && nearSign(route,at)) continue
      if (ground(at, side, 5.6) < level) pad(nature, route.at(at - 0.4), route.at(at + 0.4), side, 4.45, 5.4, level, level)
      spectator(crowd, motion, rand, route.at(at), side, lateral, stand(at, side, lateral))
    }
  }
  if (crowd.vertices.length && route.id!=='forest' && index%2===1 && crowdDensity(route,from+18)>.5) {
    flock(crowd,motion,route,from+12,index)
  }
}

// Petits groupes derrière les panneaux, uniquement là où le parcours
// n'a pas déjà de public. Garder l'espace des haubans et des pancartes.
function supporters({ route, high, crowd, ground }, motion, gate) {
  const {s, type} = gate
  const open = !route.isLoop
  const branch = gate.theme === 'gravel' || gate.theme === 'cobbles'
  if (!open && !branch && crowdDensity(route,s) > 0) return
  const rand = randomSeed(5219 + Math.round(s)*639)
  const finish = type === 'finish', start = type === 'start'
  const n = (high ? 9 : 6) * (finish || start ? 2 : 1)
  const lateral = open ? 4.12 : 4.76
  const level = (at, side) => open ? -.18 : branch ? -.05 : ground(at,side,lateral)
  for (const side of [-1,1]) {
    for (let i=0; i<n; i++) {
      const d = start && i >= n/2 ? 4+i-n/2 : -3.2-i*(finish ? 1.92 : 1.13)
      const at = s+d+rand()*.36
      if (side > 0 && nearSign(route,at)) continue
      if (start && side < 0 && Math.abs(at-15)<.65) continue
      if (start && side > 0 && Math.abs(at-26)<.65) continue
      if (finish && Math.abs(d+17)<1.1) continue
      spectator(crowd,motion,rand,route.at(at),side,lateral+rand()*.12,level(at,side))
    }
    if (finish || start || side < 0) {
      const at = s-(finish ? 14 : 6.7)
      bigFlag(crowd,motion,rand,route.at(at),side,lateral+.45,level(at,side))
    }
  }
}

export function crowdSector(ctx) {
  const motion = []
  if (!ctx.onlyGates) spectators(ctx,motion)
  if (ctx.gates) for (const gate of ctx.gates) supporters(ctx,motion,gate)
  const wave = new Float32Array(ctx.crowd.vertices.length / 3 * 4)
  motion.forEach((m, i) => m && wave.set(m, i * 4))
  return wave
}
