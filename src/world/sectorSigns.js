import { raceGates, raceSegments, segmentProfile, signStation } from '../simulation/segments.js'
import { Batch, point, yaw } from './geometry.js'
import { HALF_WIDTH } from './road.js'

// Sous les traverses et les quatre sponsors, deux pancartes par rangée.
// L'atlas reste au plus à 1024 × 2048 même avec les quatre variantes.
const height = 248
const signTop = route => 128*(raceGates(route).length+2)
export const atlasHeight = route => signTop(route) + Math.ceil(raceSegments(route).length/2)*height + 16

export function paintSigns(ctx, route) {
  const segments = raceSegments(route)
  for (const [i, section] of segments.entries()) {
    const profile = segmentProfile(route,section)
    const { kind, difficulty } = section
    const stripe = difficulty?.color ?? '#c4402b'
    const title = kind === 'climb' ? 'Montée' : (kind === 'gravel' ? 'Terre' : 'Pavés') + ' · ' + difficulty.label
    ctx.setTransform(1,0,0,1,(i%2)*512,signTop(route)+Math.floor(i/2)*height)
    ctx.fillStyle = '#fff8e4'
    ctx.fillRect(0,0,512,height)
    ctx.fillStyle = stripe
    ctx.fillRect(0,0,512,65)
    const text = (value,x,y,size,width,align='left') => {
      ctx.font = '850 '+size+'px "DM Sans", sans-serif'
      ctx.textAlign = align
      ctx.fillText(value,x,y,width)
    }
    ctx.fillStyle = '#fff'
    text(title.toUpperCase(),15,48,38,311)
    text((profile.length/1000).toFixed(2).replace('.',',')+' km',496,48,39,158,'right')
    ctx.fillStyle = '#112c30'
    text(section.name,15,128,63,480)
    text('MAX. SUR 100 M',493,166,21,162,'right')
    text(profile.max100.toFixed(1).replace('.',',')+' %',493,223,56,169,'right')
    ctx.beginPath()
    for (let x=0; x<=286; x+=2) {
      const t = (profile.height(profile.length*x/286)-profile.low)/Math.max(profile.high-profile.low,1)
      ctx.lineTo(19+x,213-62*t)
    }
    ctx.lineWidth = 7
    ctx.strokeStyle = stripe
    ctx.stroke()
    ctx.lineTo(305,232)
    ctx.lineTo(19,232)
    ctx.fillStyle = stripe+'46'
    ctx.fill()
  }
}

export function approachSign(route, from, to, solid, ground, face) {
  const segments = raceSegments(route)
  // Sur le Ventoux le support et la face voyagent avec le portique, même
  // si la pancarte se trouve sur la tuile précédente.
  const i = segments.findIndex(b => {
    const s = route.isLoop ? signStation(b) : b.entry
    return s >= from && s < to
  })
  if (i < 0) return
  const s = signStation(segments[i])
  const p = route.at(s)
  const x = (route.routeWidthM ?? HALF_WIDTH*2)/2 + 1.94
  // Sur un talus, le bord extérieur doit lui aussi dépasser du terrain.
  const level = u => ground(s-u*.29,1,x+u) - u*.29*p.grade*.01
  const lift = Math.max(0,level(-1.5)-1.12,level(1.5)-1.12)
  const at = (u, y, d = 0) => point(p,x+u,y+lift,d-u*.29)
  for (const u of [-.88,.88]) {
    const foot = level(u)-lift
    solid.tube(at(u,foot-.62),at(u,1.62),.062,0x697478,6)
    solid.tube(at(u,foot-.26),at(u,foot+.27),.12,0xb7ada0,6)
  }
  solid.box(at(0,2.24),3.12,1.51,.1,0x20343b,yaw(p)-Math.atan(.29))
  face ??= new Batch({uv:true})
  const k = face.vertices.length/3
  const left = (i%2)*512, top = signTop(route) + Math.floor(i/2)*height
  for (const [u,v] of [[0,0],[1,0],[1,1],[0,1]]) {
    face.vertex(at(u*2.9-1.45,1.52+v*1.44,-.074),0xffffff,
      (left+4+504*u)/1024,1-(top+height-4-(height-8)*v)/atlasHeight(route))
  }
  face.indices.push(k,k+1,k+2,k,k+2,k+3)
  return face
}
