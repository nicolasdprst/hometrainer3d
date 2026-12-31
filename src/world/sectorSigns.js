import { MeshBasicMaterial } from 'three'
import { Batch, point, yaw } from './geometry.js'
import { paintedTexture } from './sky.js'

// Une seule texture pour toutes les pancartes de la sortie.
export function sectorSigns(branches) {
  const map = paintedTexture(512, 320 * branches.length, ctx => {
    ctx.textAlign = 'center'
    for (const b of branches) {
      ctx.fillStyle = '#fffbea'
      ctx.fillRect(0, 0, 512, 320)
      ctx.fillStyle = b.difficulty.color
      ctx.fillRect(9, 9, 494, 116)
      ctx.fillStyle = 'white'
      ctx.font = 'bold 57px sans-serif'
      ctx.fillText(b.difficulty.label.toUpperCase(), 256, 87, 456)
      ctx.fillStyle = '#15272a'
      ctx.font = 'bold 66px sans-serif'
      ctx.fillText(b.name, 256, 206, 460)
      ctx.font = 'bold 41px sans-serif'
      ctx.fillText(b.label + ' · ' + Math.round(b.exit - b.entry) + ' m', 256, 278, 464)
      ctx.translate(0, 320)
    }
  })
  return new MeshBasicMaterial({ map })
}

export function approachSign(route, from, to, solid) {
  const branches = route.branches
  const i = branches.findIndex(b => b.entry - 9 >= from && b.entry - 9 < to)
  if (i < 0) return
  const p = route.at(branches[i].entry - 9)
  const at = (x, y, d = 0) => point(p, 5.18 + x, y, d - x * .26)
  for (const x of [-.61, .61]) {
    solid.tube(at(x, -.45), at(x, 1.24), .06, 0x757c7a, 7)
    solid.tube(at(x, -.2), at(x, .26), .115, 0xb7ada0, 6)
  }
  solid.box(at(0, 1.86), 2.12, 1.31, .092, 0x344342, yaw(p) - Math.atan(.26))
  const face = new Batch({ uv: true })
  for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
    face.vertex(at(x * 2 - 1, 1.23 + y * 1.26, -.078), 0xffffff,
      .003 + x * .994, 1 - (i + .996 - y * .992) / branches.length)
  }
  face.indices.push(0, 1, 2, 0, 2, 3)
  return face
}
