import { ClampToEdgeWrapping, DoubleSide, MeshLambertMaterial } from 'three'
import { raceGates } from '../simulation/segments.js'
import { paintedTexture } from './sky.js'
import { atlasHeight, paintSigns } from './sectorSigns.js'

// Sérigraphies communes aux deux profils et aux deux moteurs de terrain.
// Une bande de 1024 × 128 par traverse, quatre motifs par paire en bas.
export const fabrics = {
  race:    { cloth: 0xffb523, ink: 0x152f37, accent: 0xf45c37 },
  cobbles: { cloth: 0xffc33f, ink: 0x283146, accent: 0xd95134 },
  gravel:  { cloth: 0x27a99e, ink: 0xfff1ce, accent: 0xffcc53 },
  climb:   { cloth: 0xe94e39, ink: 0xfff5dc, accent: 0xffc53b },
}

const css = color => '#' + color.toString(16).padStart(6,'0')
const navy = '#122e36', cream = '#fff6db', gold = '#ffb522'

function polygon(ctx, color, points) {
  ctx.fillStyle = color
  ctx.beginPath()
  for (const [x,y] of points) ctx.lineTo(x,y)
  ctx.closePath()
  ctx.fill()
}

function type(ctx, text, color, x, y, size, width) {
  ctx.fillStyle = color
  ctx.font = 'italic 950 ' + size + 'px "DM Sans", sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(text.toUpperCase(), x, y, width)
}

// Le C, la route dans le O et le point du mot-symbole COL.
function wordmark(ctx, x, y, width, ink, dot) {
  ctx.save()
  ctx.translate(x,y)
  ctx.scale(width/718,width/718)
  ctx.fillStyle = ink
  ctx.fill(new Path2D('M219 33a133 133 0 1 0 0 202l-28-37a86 86 0 1 1 0-128ZM497 4h47v207h98v49H497Z'))
  ctx.strokeStyle = ink
  ctx.lineWidth = 43
  ctx.beginPath()
  ctx.ellipse(347,134,109,113,0,0,Math.PI*2)
  ctx.stroke()
  ctx.lineWidth = 16
  ctx.stroke(new Path2D('M359 26C301 109 414 77 406 119S263 155 309 228'))
  ctx.fillStyle = dot
  ctx.beginPath()
  ctx.arc(690,225,27,0,Math.PI*2)
  ctx.fill()
  ctx.restore()
}

function checks(ctx, x, count, size, ink) {
  ctx.fillStyle = ink
  for (let i=0; i<count; i++) for (let j=0; j<4; j++) {
    if ((i+j)%2) ctx.fillRect(x+i*size,64+(j-2)*size,size+.5,size+.5)
  }
}

function header(ctx, gate) {
  const { cloth, ink, accent } = fabrics[gate.theme]
  ctx.fillStyle = css(cloth)
  ctx.fillRect(0,0,1024,128)
  const finish = gate.type === 'finish' || gate.type === 'exit'
  for (const reverse of [false,true]) {
    ctx.save()
    if (reverse) { ctx.translate(1024,0); ctx.scale(-1,1) }
    polygon(ctx, css(accent), [[0,0],[223,0],[186,128],[0,128]])
    polygon(ctx, navy, [[0,0],[207,0],[170,128],[0,128]])
    if (finish) checks(ctx,31,5,26,cream)
    else {
      if (reverse) { ctx.translate(192,0); ctx.scale(-1,1) }
      wordmark(ctx,24,37,144,cream,gold)
    }
    ctx.restore()
  }
  type(ctx,gate.title,css(ink),512,99,101,576)
}

// Les motifs des barrières et des oriflammes sont dessinés en grand dans
// le même atlas. Les rainures obliques sont assez larges pour les mipmaps.
function sponsor(ctx, i) {
  ctx.fillStyle = [gold, navy, '#006c69', cream][i]
  ctx.fillRect(0,0,512,128)
  if (i===0 || i===1) {
    const color = i ? cream : navy
    wordmark(ctx,134,18,246,color,i ? gold : '#f4482f')
    for (const x of [44,392]) {
      for (let j=0;j<2;j++) {
        const l=x+j*29
        polygon(ctx,i ? gold : navy,[[l,103],[l+28,25],[l+47,25],[l+19,103]])
      }
    }
  } else if (i===2) {
    polygon(ctx,cream,[[32,96],[106,23],[141,96],[111,96],[97,65],[65,96]])
    polygon(ctx,gold,[[111,31],[136,31],[166,96],[142,96]])
    type(ctx,'Silex',cream,318,101,105,279)
  } else {
    for (let j=0; j<3; j++) {
      const x = 28+j*17, y = 33+j*25
      polygon(ctx,j===2 ? navy : '#e55335',[[x,y],[160,y],[139,y+17],[x+17,y+17]])
    }
    type(ctx,'Véla',navy,307,102,104,272)
  }
}

export function raceMaterial(route, anisotropy) {
  const gates = raceGates(route)
  const map = paintedTexture(1024, atlasHeight(route), ctx => {
    ctx.fillStyle = '#fff'
    ctx.fillRect(0,0,ctx.canvas.width,ctx.canvas.height)
    for (const gate of gates) {
      header(ctx,gate)
      ctx.translate(0,128)
    }
    for (let i=0;i<4;i++) {
      ctx.save()
      ctx.translate((i%2)*512,Math.floor(i/2)*128)
      sponsor(ctx,i)
      ctx.restore()
    }
    paintSigns(ctx,route)
  })
  map.wrapS = map.wrapT = ClampToEdgeWrapping
  map.anisotropy = anisotropy
  return new MeshLambertMaterial({ map, side: DoubleSide, vertexColors: true })
}
