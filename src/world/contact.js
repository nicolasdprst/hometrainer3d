import { MeshBasicMaterial, PlaneGeometry } from 'three'
import { FRONT_AXLE, REAR_AXLE } from '../simulation/ride.js'
import { paintedTexture } from './sky.js'

const length = 2.56

// Une seule texture pour les personnages à pied et les cyclistes. La seconde
// moitié resserre l'ombre au contact de chaque pneu, sans ajouter de plan.
export function contactMaterial() {
  const map = paintedTexture(256, 128, ctx => {
    function shade(x, y, w, h, opacity) {
      ctx.save()
      ctx.translate(x, y)
      ctx.scale(w, h)
      const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
      grad.addColorStop(0, '#11172d')
      grad.addColorStop(.42, '#15203982')
      grad.addColorStop(1, '#1c254200')
      ctx.globalAlpha = opacity
      ctx.fillStyle = grad
      ctx.fillRect(-1, -1, 2, 2)
      ctx.restore()
    }
    shade(64, 64, 62, 62, .7)
    shade(192, 64, 61, 62, .52)
    for (const z of [-FRONT_AXLE, REAR_AXLE]) {
      shade(192, 64 + z*128/length, 22, 12, .85)
    }
  })
  return new MeshBasicMaterial({ map, transparent: true, depthWrite: false })
}

export function contactPlane(bike = false) {
  const geometry = bike ? new PlaneGeometry(.96, length) : new PlaneGeometry(1, 1)
  const { uv } = geometry.attributes
  for (let i = 0; i < uv.count; i++) uv.setX(i, .5 * uv.getX(i) + (bike ? .5 : 0))
  return geometry
}
