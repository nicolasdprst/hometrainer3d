import { lerp, tint } from './geometry.js'

// Cotes en millimètres dans le repère de la tête, l'avant vers -Z.
const mm = (x,y,z) => [x/1000, y/1000, z/1000]
const graphite = 0x141923, foam = 0x242936, hair = 0x392824

// Demi-visage en millimètres, des tempes au dessous de la mâchoire.
// Les lignes passent par les pommettes, les ailes du nez et le contour
// des lèvres. Les deux côtés partagent le même profil sur le plan médian.
const portrait = [
  [[0,52,-82],[21,52,-79],[46,51,-66],[66,51,-43],[74,47,-16],[76,42,12],[64,39,59],[0,38,92]],
  [[0,15,-94],[14,14,-89],[39,13,-75],[64,12,-57],[75,11,-29],[76,10,7],[66,9,58],[0,10,98]],
  [[0,-9,-105],[10,-10,-94],[26,-12,-81],[51,-11,-72],[71,-7,-43],[76,-5,1],[68,-8,51],[0,-9,96]],
  [[0,-23,-112],[8,-22,-108],[15,-25,-94],[39,-23,-79],[64,-20,-55],[73,-15,-9],[67,-22,46],[0,-25,88]],
  [[0,-28,-111],[8,-28,-106],[14,-30,-97],[33,-32,-82],[59,-32,-59],[68,-26,-15],[64,-35,39],[0,-42,80]],
  [[0,-35,-97],[8,-34,-99],[16,-35,-94],[29,-39,-85],[51,-43,-65],[68,-36,-20],[59,-46,32],[0,-52,65]],
  [[0,-43,-96],[6,-42,-97],[14,-45,-93],[24,-46,-87],[48,-47,-68],[65,-49,-26],[52,-54,19],[0,-60,54]],
  [[0,-48,-99],[7,-48,-99],[15,-49,-94],[24,-47,-88],[38,-59,-69],[57,-57,-32],[47,-61,11],[0,-66,40]],
  [[0,-51,-98.6],[8,-51,-97],[16,-51,-92],[24,-48,-87],[43,-61,-69],[59,-65,-31],[41,-67,4],[0,-72,29]],
  [[0,-55,-98.5],[10,-55,-97],[18,-54,-91],[25,-51,-86],[33,-71,-73],[48,-71,-37],[37,-72,-6],[0,-77,14]],
  [[0,-59,-96],[10,-59,-95.5],[19,-59,-90],[29,-61,-82],[39,-73,-69],[51,-76,-40],[33,-78,-13],[0,-81,1]],
  [[0,-65,-94],[11,-66,-93],[20,-68,-89],[30,-72,-82],[29,-84,-74],[37,-82,-46],[27,-83,-23],[0,-84,-12]],
  [[0,-77,-95],[11,-78,-94],[20,-80,-91],[29,-84,-83],[34,-86,-72],[39,-84,-51],[21,-87,-35],[0,-88,-26]],
  [[0,-87,-92],[9,-88,-91],[17,-89,-88],[23,-91,-83],[26,-93,-73],[27,-90,-56],[13,-92,-44],[0,-91,-35]],
  [[0,-96,-85],[6,-96,-84],[11,-96,-81],[11,-97,-77],[12,-97,-70],[12,-96,-59],[8,-95,-51],[0,-95,-44]],
]

function face(b, skin, detail) {
  skin = tint(skin,.95).lerp(tint(0xbe6948,1),.18)
  const warm = tint(skin,.9)
  const shadow = tint(skin,.69)
  const stubble = tint(skin,.49).lerp(tint(hair,1.3),.52)
  const beard = tint(skin,.32).lerp(tint(hair,1.1),.7)
  const cheek = tint(skin,1.07)
  const shades = [
    [skin,skin,skin,skin,warm,hair,hair,hair],
    [skin,skin,skin,skin,skin,hair,hair,hair],
    [skin,warm,warm,cheek,skin,hair,hair,hair],
    [cheek,skin,skin,cheek,skin,shadow,hair,hair],
    [warm,shadow,warm,skin,warm,stubble,hair,hair],
    [shadow,warm,warm,skin,warm,stubble,hair,hair],
    [warm,warm,warm,warm,shadow,beard,beard,hair],
    [0xa15442,0xa35848,0x94503f,shadow,stubble,beard,beard,beard],
    [0x522622,0x512923,0x5b302a,shadow,stubble,beard,beard,beard],
    [0xb36555,0xb56959,0x9f5847,shadow,stubble,beard,beard,beard],
    [warm,warm,shadow,stubble,beard,beard,beard,beard],
    [shadow,shadow,stubble,stubble,beard,beard,beard,beard],
  ]
  for (const s of [-1,1]) {
    const p = (x,y,z) => mm(s*x,y,z)
    // Les lèvres ont besoin de plus de points que la joue. Espacer
    // les arêtes vers l'oreille évite les plis horizontaux sur le profil.
    const outline = [0,1,2,3,4,6,8,10,12,14]
    const jaw = [0,1,2,3,5,6,8,10,12,14]
    const full = detail ? portrait.map((_,i) => i) : [0,1,2,3,5,6,8,10,12,14]
    let prev
    for (let i=0; i<portrait[0].length; i++) {
      const levels = i<3 ? full : i===3 ? [0,1,2,3,5,8,10,11,12,14] : i===4 ? outline : jaw
      const ids = levels.map(r => b.vertex(p(...portrait[r][i]),
        shades[r]?.[i] ?? (r===12 && i<3 ? stubble : beard)))
      if (prev) {
        let a=0, c=0
        while (a<prev.ids.length-1 || c<ids.length-1) {
          const left = prev.ids[a], right = ids[c]
          const next = (prev.levels[a+1] ?? Infinity) + prev.levels[a]
            < (levels[c+1] ?? Infinity) + levels[c]
            ? prev.ids[++a] : ids[++c]
          b.indices.push(left,right,next)
        }
        b.triangle(p(0,-95,-61),p(...portrait.at(-1)[i-1]),p(...portrait.at(-1)[i]),beard)
      }
      prev = { levels, ids }
    }
    b.oval(p(75,-12,8),mm(11,26,16),warm,8,6)
    if (!detail) continue
    b.oval(p(83,-11,8),mm(4,17,10),tint(skin,.47),7,5)
    b.oval(p(84,-15,3),mm(4,10,5),warm,7,4)
  }
}

function glasses(b, s, detail) {
  const p = (x,y,z) => mm(s*x,y,z)
  // Écran unique cintré, échancré au nez et relevé sur les tempes.
  // x, z, bord inférieur, bord supérieur.
  const edge = [[0,-116,1,29],[10,-115,-3,29],[19,-111,-15,29],
    [37,-104,-18,28],[59,-94,-13,27],[74,-79,-4,25],
    [83,-60,1,24],[85,-46,10,21]]
  const rows = detail ? [[0,0x102442],[.06,0x205697],[.4,0x12699a],
    [.54,0x173b6d],[.59,0x70def4],[.81,0x209acb],[1,0x185184]] : [[0,0x102442],[1,0x2d99ca]]
  let last
  for (const [x,z,low,high] of edge) {
    const bottom = p(x,low,z+6), top = p(x,high,z)
    const col = rows.map(([t,c]) => {
      // Ligne de reflet oblique sur les bords de l'écran.
      const offset = (x/85)**3 * t*(1-t)*.64
      return b.vertex(lerp(bottom,top,t+offset), c)
    })
    if (last) {
      for (let j=1; j<rows.length; j++) {
        b.indices.push(last.col[j-1],col[j-1],col[j],last.col[j-1],col[j],last.col[j])
      }
      b.tube(last.top,top,.0036,graphite,6)
      if (x<=20) b.tube(last.bottom,bottom,.0026,graphite,5)
    }
    last = {top,bottom,col}
  }
  b.tube(p(84,17,-53),p(84,13,16),.005,graphite,6)
  b.tube(p(84,13,16),p(79,2,41),.004,graphite,6)
  if (detail) b.tube(p(89,17,-45),p(89,16,-24),.0015,0xaedce8,5)
}

function helmet(b, s, kit, detail) {
  // Sections de la coque du front à la nuque. Les canaux sont creusés
  // entre les nervures et se referment aux extrémités.
  const profile = [
    [-117,28,45,57,0],[-111,54,40,77,.18],[-87,82,36,101,.85],
    [-50,97,30,119,1],[-5,104,25,127,1],[36,103,16,125,1],
    [76,97,-4,113,1],[111,83,-17,92,1],[136,59,-12,65,.7],[148,30,3,38,0],
  ]
  const ribs = detail ? [[0,0],[.12,0],[.16,3],[.19,14],[.32,14],[.35,3],[.4,0],
    [.57,0],[.61,3],[.64,14],[.79,14],[.82,3],[.87,0],
    [1.01,0],[1.06,3],[1.1,13],[1.24,13],[1.28,3],[1.33,0],[1.52,0]]
    : [[0,0],[.2,0],[.31,9],[.43,0],[.66,0],[.79,9],[.89,0],[1.25,0],[1.52,0]]
  let last
  for (const [z,w,base,top,vent] of profile) {
    const row = ribs.map(([a,depth]) => {
      const r = depth*vent*.78
      return mm(s*(w-r)*Math.sin(a),base+(top-base-r)*Math.cos(a),z)
    })
    row.push(mm(s*(w-4),base,z),mm(s*(w-11),base-7,z),mm(0,base-7,z))
    if (last) {
      for (let i=1; i<row.length; i++) {
        const d = ribs[i]?.[1] || 0
        const c = i > ribs.length ? foam : i === ribs.length ? kit.shell
          : d>10 && ribs[i-1][1]>10 && vent>.25 ? graphite
          : d>0 || ribs[i-1][1]>0 ? tint(kit.helmet,.5) : kit.helmet
        b.quad(last[i-1],row[i-1],row[i],last[i],c)
      }
    }
    if (!last || z === 148) {
      for (let i=1; i<row.length-1; i++) b.triangle(row.at(-1),row[i-1],row[i],kit.shell)
    }
    last = row
  }
  const p = (x,y,z) => mm(s*x,y,z)
  const buckle = p(68,-58,7)
  b.tube(p(88,33,-28),buckle,.004,graphite,5)
  b.tube(p(88,22,65),buckle,.004,graphite,5)
  b.tube(buckle,p(37,-75,-16),.004,graphite,5)
  b.tube(p(37,-75,-16),p(0,-93,-37),.004,graphite,5)
  if (detail) b.oval(buckle,mm(5,9,8),foam,6,4)
}

export function buildHead(b, kit, detail) {
  face(b, kit.skin, detail)
  // Molette de serrage et réflecteur à la nuque.
  if (detail) {
    b.loft(mm(0,16,142),mm(0,16,154),[
      [0,.023,.014], [.55,.021,.013], [.83,.016,.011,graphite], [1,.014,.009,graphite],
    ], foam, 12)
    b.tube(mm(-8,16,154),mm(8,16,154),.002,0xe44238,6)
  }
  for (const s of [-1,1]) {
    glasses(b,s,detail)
    helmet(b,s,kit,detail)
  }
}
