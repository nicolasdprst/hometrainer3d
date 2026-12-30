import {
  Mesh, MeshBasicMaterial, PCFShadowMap, PerspectiveCamera, PlaneGeometry, Scene,
  Vector3, WebGLRenderer,
} from 'three'
import { gap } from '../simulation/peloton.js'
import { clamp, damp } from '../math.js'
import { Cyclist } from './cyclist.js'
import { resolveKit } from '../customization/catalog.js'
import { loadLook } from '../customization/inventory.js'
import { finishMaterial } from './finish.js'
import { Landscape } from './landscape.js'
import { Runners } from './runners.js'
import { Atmosphere, paintedTexture } from './sky.js'

const views = [
  { label: 'Poursuite', height: 1.94, distance: 4.12, offset: -0.85, ahead: 6.4, aim: 0.53, fov: 55 },
  { label: 'Panoramique', height: 3.04, distance: 6.52, offset: 0, ahead: 8.86, aim: 0.29, fov: 56 },
  { label: 'Profil', height: 1.32, distance: 1.27, offset: -2.95, ahead: .07, aim: .87, fov: 47, side: true },
  { label: 'Roue libre', height: 1.27, distance: 3.09, offset: -1.02, ahead: 4.4, aim: 0.73, fov: 60 },
]

function contactMaterial() {
  const map = paintedTexture(128, 128, ctx => {
    const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 64)
    grad.addColorStop(0, '#131b28b3')
    grad.addColorStop(0.44, '#0f1a2c6e')
    grad.addColorStop(1, '#0f192a00')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 128, 128)
  })
  return new MeshBasicMaterial({ map, transparent: true, depthWrite: false })
}

export class RideRenderer {
  constructor(canvas, quality) {
    this.gl = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false })
    this.gl.shadowMap.enabled = true
    this.gl.shadowMap.type = PCFShadowMap
    this.quality = quality
    this.canvas = canvas
    this.resize = new ResizeObserver(() => this.fit())
    this.resize.observe(canvas)
    this.camera = new PerspectiveCamera(55, 1, 0.08, 910)
    this.focus = new Vector3()
    this.location = new Vector3()
    this.previous = new Vector3()
    this.travel = new Vector3()
    this.viewIndex = 0
    this.contact = contactMaterial()
  }

  fit() {
    const { clientWidth: w, clientHeight: h } = this.canvas
    if (!w || !h) return
    const limit = this.quality === 'high' ? 2400000 : 1250000
    const ratio = Math.min(window.devicePixelRatio || 1, Math.sqrt(limit / (w * h)))
    this.gl.setPixelRatio(ratio)
    this.gl.setSize(w, h, false)
    this.atmosphere?.uniforms.uPixel.value.set(2 / this.canvas.width, 2 / this.canvas.height)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    if (this.ride) this.draw(0)
  }

  setQuality(quality) {
    if (quality === this.quality) return
    this.quality = quality
    this.atmosphere?.quality(quality)
    if (this.atmosphere) this.atmosphere.uniforms.uDetail.value = quality === 'high' ? 1 : 0
    this.landscape?.quality(quality)
    this.fit()
  }

  start(ride) {
    this.scene = new Scene()
    this.ride = ride
    this.atmosphere = new Atmosphere(this.scene, this.quality, ride.route.id)
    this.landscape = new Landscape(this.scene, ride.route, this.quality, Math.min(8, this.gl.capabilities.getMaxAnisotropy()))
    const { uniforms } = this.atmosphere
    uniforms.uDetail = { value: this.quality === 'high' ? 1 : 0 }
    for (const [kind, mat] of Object.entries(this.landscape.materials)) finishMaterial(mat, kind, uniforms)
    this.runners = new Runners(this.scene, ride.route)
    finishMaterial(this.runners.material, 'runner', uniforms)
    this.player = new Cyclist(resolveKit(loadLook()))
    finishMaterial(this.player.mesh.material, 'cyclist', uniforms)
    this.followers = []
    this.createFollower = bot => {
      const kit = {
        jersey: bot.jersey,
        stripe: [0x18202d, 0x153871, 0xe84135, 0xffffff][bot.index % 4],
        helmet: [0xf8f8fb, 0x18202d, 0xbe2221, 0x302a3e][bot.index % 4],
        skin: [0xba7750, 0xf1ba8c, 0x704328, 0xcc8358, 0x955932][bot.index % 5],
      }
      const model = new Cyclist(kit, false)
      finishMaterial(model.mesh.material, 'cyclist', uniforms)
      model.mesh.material.transparent = true
      model.mesh.material.forceSinglePass = true
      const shadow = new Mesh(new PlaneGeometry(0.82, 2.45), this.contact)
      shadow.rotation.x = -Math.PI / 2
      model.root.add(shadow)
      this.scene.add(model.root)
      return { bot, model, shadow }
    }
    this.shadow = new Mesh(new PlaneGeometry(0.88, 2.64), this.contact)
    this.shadow.rotation.x = -Math.PI / 2
    this.player.root.add(this.shadow)
    this.scene.add(this.player.root)
    this.viewIndex = 0
    this.fit()
  }

  nextView() {
    this.viewIndex = (this.viewIndex + 1) % views.length
    this.side = this.ride.rider.lane < -.45 ? -1 : 1
    return views[this.viewIndex].label
  }

  frameCamera(dt) {
    const { rider, route } = this.ride
    const view = views[this.viewIndex]
    const { camera } = this
    const look = route.at(rider.distance + view.ahead, rider.lane * 0.61)
    const offset = view.side ? view.offset * (this.side ?? 1) : view.offset
    const position = route.at(rider.distance - view.distance, rider.lane + offset)
    if (view.side) route.at(rider.distance + view.ahead, rider.lane, look)
    this.location.set(position.x, position.y + view.height, position.z)
    this.focus.set(look.x, look.y + view.aim, look.z)
    // Amortir le changement de direction et le basculement entre caméras,
    // sans laisser la distance du cycliste dépendre de sa vitesse ou des FPS.
    const { road } = rider
    this.travel.set(road.x, road.y, road.z).sub(this.previous)
    this.previous.set(road.x, road.y, road.z)
    if (this.aim && dt) {
      camera.position.add(this.travel)
      this.aim.add(this.travel)
    }
    const factor = view.ahead / view.distance
    this.focus.x += 0.48 * (road.x + (road.x - position.x) * factor - this.focus.x)
    this.focus.z += 0.48 * (road.z + (road.z - position.z) * factor - this.focus.z)
    const rate = dt === 0 ? 1 : 1 - Math.exp(-dt * 9.5)
    camera.position.lerp(this.location, rate)
    if (!this.aim) this.aim = this.focus.clone()
    this.aim.lerp(this.focus, rate)
    camera.lookAt(this.aim)
    if (camera.fov !== view.fov) {
      camera.fov = dt ? damp(camera.fov, view.fov, 8, dt) : view.fov
      if (Math.abs(view.fov - camera.fov) < 0.01) camera.fov = view.fov
      camera.updateProjectionMatrix()
    }
  }

  draw(dt) {
    const { rider, route, time } = this.ride
    this.atmosphere.setSky(this.ride.climate)
    this.landscape.update(rider.distance, dt)
    this.player.update(rider, dt, time)
    this.runners.update(rider.distance, time)
    const visibleDistance = Math.min(240, 2.2 / this.scene.fog.density)
    for (const entry of this.followers) {
      entry.model.root.visible = false
      entry.bot = null
    }
    for (const bot of this.ride.bots) {
      const meters = gap(rider.distance, bot.distance, route.length)
      if (meters <= -3.2 || meters >= visibleDistance) continue
      // Effacer progressivement les vélos qui passeraient entre le joueur
      // et l'objectif, sans modifier leur position physique.
      const close = Math.abs(rider.lane - bot.lane) < 0.82
      const alpha = clamp((meters + (close ? 1.94 : 3.2)) / 1.76, 0, 1)
      if (alpha <= .02) continue
      // Les couleurs du maillot, du casque et de la peau se répètent tous les 20 vélos.
      const kit = bot.index % 20
      let entry = this.followers.find(slot => !slot.bot && slot.kit === kit)
      if (!entry) {
        entry = this.createFollower(bot)
        entry.kit = kit
        this.followers.push(entry)
      }
      entry.bot = bot
      const { model, shadow } = entry
      model.root.visible = true
      model.mesh.material.opacity = alpha * clamp((visibleDistance - meters) / 30, 0, 1)
      model.mesh.castShadow = meters < 42 && alpha > 0.64
      shadow.visible = meters < 44 && alpha > 0.55
      model.update(bot, dt, time)
    }
    this.frameCamera(dt)
    this.atmosphere.update(this.camera, route.at(rider.distance + 9), time)
    this.gl.render(this.scene, this.camera)
  }

  end() {
    this.ride = null
    this.player?.dispose()
    this.runners?.dispose()
    this.runners = null
    for (const { model, shadow } of this.followers ?? []) {
      model.dispose()
      shadow.geometry.dispose()
    }
    this.followers = []
    this.createFollower = null
    this.shadow?.geometry.dispose()
    this.landscape?.dispose()
    this.atmosphere?.dispose()
    this.scene?.clear()
    this.shadow = this.scene = this.aim = this.landscape = this.atmosphere = this.player = null
    this.gl.renderLists.dispose()
    this.gl.clear()
  }

  dispose() {
    this.end()
    this.resize.disconnect()
    this.contact.map.dispose()
    this.contact.dispose()
    this.gl.dispose()
  }
}
