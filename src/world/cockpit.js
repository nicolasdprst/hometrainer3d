import { add, cross, lerp, mul, normalize, sub, tint } from './geometry.js'
import { TAU } from '../math.js'

// Centres des prises dans le repère du vélo. La paume se pose au-dessus.
export const GRIP = [.202, .956, -.574]
export const DROP = [.212, .816, -.535]
export const WRIST = [0, .036, .052]

const carbon = 0x18202d, rubber = 0x10141e, tape = 0x263344, rim = 0x455262
const steel = 0xabb7c4

// Balayer des sections elliptiques le long d'une courbe en transportant
// le premier axe de section de proche en proche, sans torsion aux coudes.
function sweep(b, path, normal, sides = 8) {
  let first
  for (let i = 0; i < path.length; i++) {
    const [center, width, depth, shade] = path[i]
    const before = path[Math.max(0, i - 1)][0], after = path[Math.min(i + 1, path.length - 1)][0]
    const tangent = normalize(add(normalize(sub(center, before)), normalize(sub(after, center))))
    const second = normalize(cross(tangent, normal))
    normal = cross(second, tangent)
    const start = b.vertices.length / 3
    if (!i) first = start
    for (let j = 0; j < sides; j++) {
      const t = TAU*j/sides
      const offset = add(mul(normal, width*Math.cos(t)), mul(second, depth*Math.sin(t)))
      const p = b.vertex(add(center, offset), shade)
      if (i) {
        const q = start + (j + 1) % sides
        b.indices.push(p-sides, q-sides, q, p-sides, q, p)
      }
    }
    if (i === path.length - 1) {
      for (let j = 1; j < sides - 1; j++) {
        b.indices.push(first, first+j+1, first+j, start, start+j, start+j+1)
      }
    }
  }
}

function bar(b, side, wing, trim, detail) {
  const p = (x,y,z) => [side*x,y,z]
  const section = (x,y,z,r,c = tape,d = r) => [p(x,y,z), r, d, c]
  const path = [
    section(0,.952,-.47,.015,carbon,wing),
    section(.065,.952,-.47,.012,carbon,wing),
    section(.118,.951,-.472,.012,carbon,wing*.88),
    section(.121,.951,-.472,.013,trim,wing*.88),
    section(.127,.951,-.472,.013,trim,wing*.86),
    section(.13,.951,-.472,.014,tape,wing*.85),
    section(.165,.949,-.476,.016),
    section(.182,.948,-.482,.016),
    section(.195,.946,-.494,.016),
    section(.201,.944,-.511,.016),
    section(.202,.942,-.544,.016),
    section(.203,.936,-.565,.016),
    section(.204,.925,-.58,.016),
    section(.206,.908,-.589,.016),
    section(.207,.889,-.591,.016),
    section(.208,.868,-.587,.016),
    section(.209,.849,-.578,.016),
    section(.211,.83,-.561,.016),
    section(...DROP,.016),
    section(.214,.809,-.507,.016),
    section(.216,.802,-.45,.016),
    section(.216,.802,-.447,.0165,trim),
    section(.216,.802,-.441,.0165,trim),
    section(.216,.802,-.44,.016,rubber),
    section(.216,.802,-.436,.014,rubber),
  ]
  sweep(b, path, [0,1,0], detail ? 10 : 6)
  // Corps de cocotte, butée haute et levier à portée de l'index.
  sweep(b, [
    section(.202,.943,-.52,.016,rubber),
    section(...GRIP,.019,rubber,.021),
    section(.201,.957,-.601,.02,rubber,.028),
    section(.199,.97,-.616,.019,rubber,.025),
    section(.197,.991,-.621,.016,carbon,.019),
    section(.197,.999,-.622,.011,carbon,.013),
  ], [1,0,0])
  sweep(b, [
    section(.2,.955,-.617,.012,carbon,.016),
    section(.2,.942,-.631,.011,carbon,.013),
    section(.201,.924,-.638,.009,rim,.008),
    section(.204,.895,-.641,.008,rim,.005),
    section(.207,.866,-.636,.008,carbon,.005),
    section(.21,.842,-.628,.009,carbon,.006),
    section(.21,.838,-.625,.008,carbon,.005),
  ], [1,0,0])
  if (!detail) return
  b.tube(p(.183,.948,-.621), p(.217,.948,-.621), .0045, steel, 8)
  b.tube(p(.217,.948,-.621), p(.218,.948,-.621), .0025, rubber, 6)
  b.tube(p(.181,.943,-.593),p(.18,.93,-.604),.005,rim,6)
  // Joints de guidoline le long de la courbe inférieure.
  for (let i = 13; i < 20; i++) {
    const a = path[i][0], end = path[i+1][0]
    b.tube(lerp(a,end,.42), lerp(a,end,.51), .0162, carbon, 10)
  }
}

export function cockpit(b, model, trim, detail) {
  const wing = { climb: .016, road: .021, aero: .029, chrono: .034 }[model.id]
  const width = .01 + wing*.56
  b.loft([0,.878,-.378], [0,.954,-.356], [
    [0,.023], [.52,.02], [.54,.021,.021,rim], [.59,.021,.021,rim],
    [.61,.022], [.95,.022], [1,.018],
  ], rubber, 12)
  b.loft([0,.934,-.36], [0,.952,-.478], [
    [0,.021,.018], [.29,width,.015], [.73,width+.002,.014], [1,width+.008,.017],
  ], carbon, 10)
  for (const side of [-1,1]) bar(b,side,wing,trim,detail)
  if (!detail) return
  b.tube([0,.953,-.356], [0,.956,-.356], .011, rim, 10)
  b.tube([0,.956,-.356], [0,.957,-.356], .005, rubber, 6)
  // Compteur déporté, sur son support sous le cintre.
  b.tube([0,.942,-.468], [0,.949,-.554], .008, carbon)
  b.loft([0,.948,-.551], [0,.969,-.551], [
    [0,.024,.038], [.32,.031,.047], [.85,.031,.047], [1,.028,.044],
  ], rubber, 12)
  b.box([0,.97,-.551], .045,.002,.066, 0x213f52)
  b.box([0,.9715,-.567], .033,.001,.005, 0x80e5cd)
  for (const x of [-.009,.009]) b.box([x,.9715,-.54], .014,.001,.012, 0xb9dbdb)
}

export function glove(b, side, kit, detail) {
  const p = (x,y,z) => [side*x,y,z]
  const skin = tint(kit.skin,.92)
  // Le bord du gant enveloppe le poignet, le dos suit la pente du bras.
  b.loft(p(0,.037,.054),p(.006,.026,-.036),[
    [0,.031,.029], [.15,.032,.028], [.28,.031,.024,carbon],
    [.49,.033,.019,tape], [.78,.034,.017,tape], [1,.024,.013,carbon],
  ], rubber, detail ? 10 : 6)
  b.oval(p(-.024,.012,-.012), [.013,.019,.027], carbon, 8, 5)
  b.oval(p(-.023,-.004,-.027), [.011,.014,.017], skin, 7, 4)
  if (!detail) {
    b.oval(p(.022,0,0), [.014,.026,.037], carbon, 7, 4)
    return
  }
  for (let i = 0; i < 4; i++) {
    const z = -.029 + i*.018
    const r = i === 3 ? .008 : .009
    const finger = (x,y,shade,k=1) => [p(x,y,z),r*k,r*k,shade]
    sweep(b, [
      finger(.015,.028,tape,1.12), finger(.026,.02,carbon,1.1),
      finger(.031,.01,rubber), finger(.031,.006,skin),
      finger(.029,-.006,skin), finger(.022,-.016,skin),
      finger(.011,-.022,skin,.85), finger(.005,-.022,skin,.57),
    ], [0,0,1], 7)
  }
}
