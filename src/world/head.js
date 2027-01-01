import { lerp, tint } from './geometry.js'
import { mix, randomSeed } from '../math.js'
import { helmet } from './helmet.js'

// Repère de la tête en millimètres, avant vers -Z.
const mm = (x, y, z) => [x * .001, y * .001, z * .001]
const graphite = 0x141923

// Du haut du front au menton. Les colonnes suivent le nez, les pommettes,
// l'angle de la mâchoire, les tempes puis l'arrière du crâne.
const portrait = [
  [[0,52,-78],[23,52,-75],[44,50,-65],[65,48,-44],[75,46,-18],[75,42,16],[58,39,59],[0,38,86]],
  [[0,14,-87],[17,14,-84],[38,14,-77],[60,13,-57],[74,12,-29],[78,10,8],[64,9,55],[0,10,90]],
  [[0,-7,-96],[10,-8,-88],[26,-11,-81],[49,-10,-71],[71,-7,-45],[77,-5,1],[66,-8,50],[0,-9,89]],
  [[0,-20,-105],[8,-21,-101],[15,-21,-88],[32,-21,-80],[63,-20,-58],[75,-15,-9],[65,-22,46],[0,-25,84]],
  [[0,-25,-104],[9,-25,-99],[15,-26,-94],[29,-27,-82],[60,-28,-59],[73,-26,-14],[61,-35,39],[0,-40,77]],
  [[0,-30,-92],[8,-30,-95],[15,-30,-90],[27,-34,-83],[56,-34,-62],[71,-36,-19],[55,-46,32],[0,-51,65]],
  [[0,-37,-91],[6,-37,-92],[15,-39,-90],[27,-38,-82],[54,-43,-62],[68,-44,-24],[49,-53,18],[0,-58,51]],
  [[0,-42,-93],[7,-41,-94],[16,-42,-90],[26,-41,-83],[51,-49,-63],[65,-51,-28],[43,-60,9],[0,-64,38]],
  [[0,-45,-93],[8,-45,-92],[16,-45,-89],[26,-43,-82],[48,-50,-65],[63,-56,-31],[39,-65,3],[0,-68,26]],
  [[0,-49,-94],[9,-49,-93],[17,-49,-88],[25,-44,-84],[46,-58,-65],[60,-60,-34],[35,-69,-6],[0,-71,12]],
  [[0,-53,-92],[10,-53,-91],[19,-53,-86],[27,-53,-80],[42,-62,-67],[56,-65,-37],[32,-72,-13],[0,-74,1]],
  [[0,-59,-89],[11,-59,-88],[21,-60,-85],[28,-62,-79],[39,-68,-67],[49,-71,-42],[28,-75,-23],[0,-77,-12]],
  [[0,-68,-91],[11,-68,-90],[20,-69,-86],[27,-70,-79],[34,-74,-69],[40,-76,-48],[23,-78,-31],[0,-79,-24]],
  [[0,-77,-87],[9,-77,-86],[17,-78,-83],[23,-79,-78],[27,-81,-69],[29,-81,-54],[15,-82,-42],[0,-82,-33]],
  [[0,-85,-80],[6,-85,-79],[11,-85,-76],[14,-85,-73],[16,-85,-67],[15,-85,-57],[8,-84,-49],[0,-84,-43]],
]

const profiles = {
  oval:   { cheek: 1, jaw: 1, chin: 1, height: 1, nose: 1, lips: 1, tip: 0 },
  square: { cheek: 1.04, jaw: 1.14, chin: 1.28, height: 1, nose: 1.12, lips: 1.1, tip: 2 },
  round:  { cheek: 1.1, jaw: 1.04, chin: 1.09, height: .9, nose: 1.18, lips: 1.06, tip: 4 },
  fine:   { cheek: .94, jaw: .87, chin: .84, height: 1.02, nose: .83, lips: .93, tip: -3 },
}

function face(b, kit, detail) {
  const shape = profiles[kit.face] ?? profiles.oval
  const { hair, beard, cut } = kit
  const skin = tint(kit.skin, .99)
  const warm = tint(skin, .93)
  const shadow = tint(skin, .75)
  const cropped = cut === 'shaved' ? shadow : hair
  const whiskers = beard === 'short' ? .99 : beard === 'stubble' ? .43 : 0
  const muzzle = beard === 'moustache' ? .95 : whiskers
  const fuzz = amount => tint(skin, 1 - amount * .33).lerp(tint(hair, .85), amount)
  const jaw = fuzz(whiskers), lip = fuzz(muzzle), cheek = tint(skin, 1.06)
  const rose = tint(skin, .64).lerp(tint(0x9c3d39, 1), .35)
  const shades = [
    [skin,skin,skin,skin,warm,cropped,cropped,cropped],
    [skin,skin,skin,skin,skin,cropped,cropped,cropped],
    [skin,warm,warm,cheek,skin,cropped,cropped,cropped],
    [cheek,skin,skin,cheek,skin,warm,cropped,cropped],
    [skin,shadow,warm,skin,skin,warm,cropped,cropped],
    [shadow,warm,warm,skin,skin,jaw,cropped,cropped],
    [lip,lip,lip,warm,warm,jaw,jaw,cropped],
    [rose,rose,rose,lip,jaw,jaw,jaw,jaw],
    [tint(rose,.25),tint(rose,.28),tint(rose,.43),warm,jaw,jaw,jaw,jaw],
    [tint(rose,1.18),tint(rose,1.18),rose,warm,jaw,jaw,jaw,jaw],
    [warm,warm,warm,jaw,jaw,jaw,jaw,jaw],
    [shadow,shadow,jaw,jaw,jaw,jaw,jaw,jaw],
  ]
  for (const side of [-1, 1]) {
    const p = (x, y, z) => mm(side * x, y, z)
    function vertex(r, i) {
      let [x, y, z] = portrait[r][i]
      if (r >= 3 && r <= 5 && i <= 2) {
        x *= shape.nose
        if (r < 5 && i < 2) z += shape.tip
      }
      const weight = Math.max(0, Math.min(1, (r - 3) / 8))
      if (r >= 6 && i <= 2) x *= mix(shape.lips, shape.chin, Math.max(0, (r - 10) / 4))
      if (i === 3 && r > 1) x *= mix(shape.cheek, shape.chin, weight ** 2)
      if (i === 4 && r > 1) x *= mix(shape.cheek, shape.jaw, weight)
      if (i >= 5) x *= mix(1, shape.jaw, weight)
      if (kit.face === 'round') {
        if (r >= 6 && r <= 10 && i === 3) y += 1.8
        if (i === 4 && r >= 3 && r <= 8) z -= 3
      }
      if (r > 5) y = -30 + (y + 30) * shape.height
      if (beard === 'short' && r >= 11) {
        y -= (r - 10) * 2.8
        if (i <= 3) z -= 2
      }
      return p(x, y, z)
    }
    // Réserver la grille fine aux lèvres. Les joues ont des facettes plus
    // larges et décalées pour éviter les bandes qui partent du coin du nez.
    const contour = [0,1,2,3,4,5,6,8,10,12,13,14]
    const cheekbone = [0,1,2,3,5,8,10,12,13,14]
    const temple = [0,1,2,4,6,9,11,13,14]
    const full = detail ? portrait.map((_, i) => i) : contour
    let prev
    for (let i = 0; i < portrait[0].length; i++) {
      const levels = i < 3 ? full : i === 3 ? contour : i === 4 ? cheekbone : temple
      const ids = levels.map(r => b.vertex(vertex(r, i), shades[r]?.[i] ?? jaw))
      if (prev) {
        let a = 0, c = 0
        while (a < prev.ids.length - 1 || c < ids.length - 1) {
          const left = prev.ids[a], right = ids[c]
          const next = (prev.levels[a+1] ?? Infinity) + prev.levels[a]
            < (levels[c+1] ?? Infinity) + levels[c] ? prev.ids[++a] : ids[++c]
          b.indices.push(left, right, next)
        }
        b.triangle(vertex(14, 0), vertex(14, i - 1), vertex(14, i), jaw)
      }
      prev = { levels, ids }
    }
    b.oval(p(75,-12,7), mm(10,24,15), warm, 8, 6)
    if (!detail) continue
    b.oval(p(82,-11,7), mm(4,16,10), tint(skin,.52), 7, 5)
    b.oval(p(83,-15,2), mm(4,10,5), warm, 7, 4)
    b.oval(p(8 * shape.nose, -28, -96 + shape.tip * .4), mm(3.1, 1.35, 2), tint(skin,.29), 6, 3)
    if (muzzle > .5) {
      const half = shape.lips
      b.loft(p(0,-37,-92), p(25*half,-44,-84), [
        [0,.003,.003], [.33,.005,.004], [.75,.005,.005], [1,.002,.001],
      ], tint(hair, .82), 6)
    }
  }
}

function glasses(b, s, detail) {
  const p = (x,y,z) => mm(s*x,y,z)
  // Écran unique cintré, échancré au nez et relevé sur les tempes.
  // x, z, bord inférieur, bord supérieur.
  const edge = [[0,-104,0,26],[10,-103,-3,26],[19,-101,-14,26],
    [37,-96,-17,26],[58,-85,-12,25],[72,-71,-4,24],
    [80,-54,0,22],[82,-39,8,20]]
  const rows = detail ? [[0,0x0b1633],[.08,0x144278],[.36,0x11608a],
    [.48,0x103052],[.55,0x76ecff],[.67,0x28b5df],[1,0x134977]] : [[0,0x102442],[1,0x2d99ca]]
  let last
  for (const [x,z,low,high] of edge) {
    const bottom = p(x,low,z+4), top = p(x,high,z)
    const col = rows.map(([t,c]) => {
      // Ligne de reflet oblique sur les bords de l'écran.
      const offset = (x/85)**3 * t*(1-t)*.64
      return b.vertex(lerp(bottom,top,t+offset), c)
    })
    if (last) {
      for (let j=1; j<rows.length; j++) {
        b.indices.push(last.col[j-1],col[j-1],col[j],last.col[j-1],col[j],last.col[j])
      }
      b.tube(last.top,top,.0028,graphite,6)
      if (x<=20) b.tube(last.bottom,bottom,.0026,graphite,5)
    }
    last = {top,bottom,col}
  }
  b.tube(p(81,16,-44),p(83,14,12),.004,graphite,6)
  b.tube(p(83,14,12),p(79,4,36),.004,graphite,6)
  if (detail) b.tube(p(86,16,-38),p(86,15,-23),.0015,0xaedce8,5)
}

// Les mèches partent sous le bord du casque et se rabattent derrière l'oreille.
function hairstyle(b, { hair, cut }, detail) {
  if (cut === 'shaved') return
  const rand = randomSeed(921)
  const medium = cut === 'medium', curls = cut === 'curls'
  for (const side of [-1, 1]) {
    const p = (x, y, z) => mm(side * x, y, z)
    b.loft(p(75, 24, -10), p(73, medium ? -35 : -21, -16), [
      [0,.007,.015], [.55,.006,.009], [.8,.005,.006], [1,.001,.002],
    ], hair, 6)
    const n = detail ? (medium ? 15 : 10) : 4
    for (let i = 0; i < n; i++) {
      const t = (i + .4) / n
      const angle = .22 + t * 1.36 + .05 * (rand() - .5)
      const x = Math.cos(angle), z = Math.sin(angle)
      const wave = Math.sin(i * 5 + side * 2)
      const start = p(x * 75, 18 - z * 14, z * 88)
      const shade = tint(hair, 1 + .21 * wave)
      const h = medium ? 89 + z * 15 + wave * 12 + rand() * 9 : 36 + z * 16 + wave * 6
      const end = p(x * (medium ? 83 + wave * 9 : 63), -h,
        z * (medium ? 84 : 56) + (medium ? 35 + 8 * wave : 6))
      if (curls) {
        for (let j = 0; j < (detail ? 4 : 2); j++) {
          const y = 4 - j * (detail ? 15 : 29) - z * 9 + (rand() - .5) * 11
          const root = p(x * (78 + wave * 3 - j * 2), y, z * 83 + j * 3 + rand() * 5)
          const size = 10 + rand() * 7
          b.oval(root, mm(size, size + 2, size + 1), tint(shade, .76 + rand() * .55), 7, 5)
        }
      } else {
        const w = detail ? (medium ? .009 : .012) : .02
        b.loft(start, end, [
          [0,w,w], [.31,w*1.28,w*1.24,shade,side*.004*wave,.007],
          [.61,w*1.12,w*1.18,tint(shade,1.27),-side*.004*wave,.008],
          [.83,w*.67,w*.72,shade,.005*wave,-.002], [1,.001,.002,tint(shade,.74)],
        ], shade, detail ? 7 : 5)
      }
    }
  }
}

export function buildHead(b, kit, detail) {
  face(b, kit, detail)
  hairstyle(b, kit, detail)
  for (const s of [-1, 1]) glasses(b, s, detail)
  b.helmetStart = b.vertices.length / 3
  helmet(b, kit, detail)
}
