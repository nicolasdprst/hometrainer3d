import { lerp, tint } from './geometry.js'

// Cotes en millimètres dans le repère de la tête, l'avant vers -Z.
const mm = (x,y,z) => [x/1000, y/1000, z/1000]
const graphite = 0x141923, foam = 0x242936, hair = 0x392824

function face(b, skin, detail) {
  // La mâchoire remonte vers les oreilles. Le menton avance sous la bouche.
  // Hauteur, demi-largeur, avant, arrière, remontée à l'arrière.
  const rings = [
    [-96,21,-80,-30,5], [-90,37,-88,6,13], [-77,53,-88,38,22],
    [-65,61,-86,66,21], [-49,66,-91,85,13], [-34,70,-89,94,5],
    [-18,75,-88,98,0], [3,76,-83,99,0], [30,76,-89,97,0], [63,70,-74,84,0],
  ]
  const n = detail ? 20 : 12
  const start = b.vertices.length / 3
  for (const [y,w,front,back,rise] of rings) {
    for (let j = 0; j < n; j++) {
      const t = j*2*Math.PI/n, u = (1-Math.cos(t))*.5
      const x = w*Math.sin(t)*(1+.13*Math.cos(t))
      const z = front+(back-front)*u
      const tone = z > 43 && y > -49 ? hair : tint(skin, y < -65 ? .68 : y < -34 ? .84 : .94)
      const i = b.vertex(mm(x,y+rise*u,z), tone)
      if (i >= start+n) {
        const k = j === n-1 ? i-j : i+1
        b.indices.push(i-n,i,k, i-n,k,k-n)
      }
    }
  }
  for (let j=1; j<n-1; j++) b.indices.push(start,start+j,start+j+1)
  b.oval(mm(0,11,45), mm(77,67,59), hair, n, 8)
  // Arête, pointe et ailes du nez.
  b.loft(mm(0,-35,-87),mm(0,7,-82),[
    [0,.01,.004], [.12,.014,.013,skin,0,.005], [.31,.011,.014,skin,0,.011],
    [.65,.009,.012,skin,0,.007], [1,.009,.006],
  ], tint(skin,.82), 8)
  for (const s of [-1,1]) {
    const p = (x,y,z) => mm(s*x,y,z)
    b.oval(p(75,-12,10), mm(11,28,17), tint(skin,.89), 8, 6)
    if (!detail) continue
    b.oval(p(83,-11,10), mm(4,17,10), tint(skin,.5), 7, 5)
    b.oval(p(84,-15,5), mm(4,10,5), tint(skin,.86), 7, 4)
    b.oval(p(11,-29,-94), mm(6,5,7), tint(skin,.85), 7, 4)
    b.oval(p(9,-32,-98), mm(3,1.8,3), 0x61362a, 6, 4)
    const corner = p(21,-51,-87)
    b.triangle(p(0,-45,-91),p(0,-50,-95),corner,0x985241)
    b.triangle(p(0,-50,-95),p(0,-55,-92),corner,0xb96c56)
    b.tube(p(0,-50,-95),corner,.00125,0x512d28,5)
  }
}

function glasses(b, s, detail) {
  const p = (x,y,z) => mm(s*x,y,z)
  // Écran unique cintré, échancré au nez et relevé sur les tempes.
  // x, z, bord inférieur, bord supérieur.
  const edge = [[0,-113,-4,30],[10,-112,-6,30],[20,-110,-23,30],
    [40,-104,-23,29],[59,-94,-18,28],[74,-79,-10,26],
    [83,-60,1,24],[85,-46,10,21]]
  const rows = detail ? [[0,0x102442],[.06,0x205697],[.4,0x12699a],
    [.54,0x163872],[.57,0x56cdea],[.81,0x2496ca],[1,0x185184]] : [[0,0x102442],[1,0x2d99ca]]
  let last
  for (const [x,z,low,high] of edge) {
    const bottom = p(x,low,z+6), top = p(x,high,z)
    const col = rows.map(([t,c]) => b.vertex(lerp(bottom,top,t), c))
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
  b.tube(buckle,p(34,-88,-22),.004,graphite,5)
  b.tube(p(34,-88,-22),p(0,-96,-39),.004,graphite,5)
  if (detail) b.oval(buckle,mm(5,9,8),foam,6,4)
}

export function buildHead(b, kit, detail) {
  face(b, kit.skin, detail)
  for (const s of [-1,1]) {
    glasses(b,s,detail)
    helmet(b,s,kit,detail)
  }
}
