import {
  Mesh, PCFShadowMap, PerspectiveCamera, Scene,
  Vector3, WebGLRenderer,
} from 'three'
import { packDebug } from './packDebug.js'
import { TICK } from '../simulation/ride.js'
import { gap } from '../simulation/peloton.js'
import { clamp, damp } from '../math.js'
import { Cyclist } from './cyclist.js'
import { resolveKit } from '../customization/catalog.js'
import { loadLook } from '../customization/inventory.js'
import { lakeLevel, shoreSpan, shoreTexture } from './shore.js'
import { prepareWindDepth, windDepth } from './wind.js'
import { finishMaterial } from './finish.js'
import { Landscape } from './landscape.js'
import { landmarks, shelterAt } from './landmarks.js'
import { Runners } from './runners.js'
import { contactMaterial, contactPlane } from './contact.js'
import { Atmosphere } from './sky.js'

const views = [
  { label: 'Poursuite', height: 1.94, distance: 4.12, offset: -0.85, ahead: 6.4, aim: 0.53, fov: 55 },
  { label: 'Panoramique', height: 3.04, distance: 6.52, offset: 0, ahead: 8.86, aim: 0.29, fov: 56 },
  { label: 'Profil', height: 1.32, distance: 1.27, offset: -2.95, ahead: .07, aim: .87, fov: 47, side: true },
  { label: 'Roue libre', height: 1.27, distance: 3.09, offset: -1.02, ahead: 4.4, aim: 0.73, fov: 60 },
]

function extend(point, delta) {
  point.x += delta * point.dx
  point.z += delta * point.dz
  point.y += delta * point.grade / 100
}

export class RideRenderer {
  constructor(canvas, quality) {
    this.gl = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false })
    const gl = this.gl.getContext()
    this.multisampled = gl.getParameter(gl.SAMPLES) > 1
    this.gl.shadowMap.enabled = true
    this.gl.shadowMap.type = PCFShadowMap
    this.resetResolution()
    this.quality = quality
    this.canvas = canvas
    this.resize = new ResizeObserver(() => this.fit())
    this.resize.observe(canvas)
    this.camera = new PerspectiveCamera(55, 1, 0.08, 910)
    this.focus = new Vector3()
    this.location = new Vector3()
    this.previous = new Vector3()
    this.travel = new Vector3()
    this.lookPoint = {}
    this.cameraPoint = {}
    this.skyPoint = {}
    this.viewIndex = 0
    this.contact = contactMaterial()
  }

  fit(redraw = true) {
    const { clientWidth: w, clientHeight: h } = this.canvas
    if (!w || !h) return
    const limit = this.quality === 'high' ? 2400000 : 1250000
    const ratio = Math.min(window.devicePixelRatio || 1, Math.sqrt(limit / (w * h)))
    if (this.gl.getPixelRatio() !== ratio * this.resolution) this.gl.setPixelRatio(ratio * this.resolution)
    this.gl.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    if (this.ride && redraw) this.draw(0)
  }

  setQuality(quality) {
    if (quality === this.quality) return
    this.resetResolution()
    this.quality = quality
    this.atmosphere?.quality(quality)
    this.landscape?.quality(quality)
    this.fit()
  }

  start(ride) {
    this.resetResolution()
    this.scene = new Scene()
    this.ride = ride
    if (new URLSearchParams(location.search).has('debugPack')) this.debug = packDebug(ride)
    this.atmosphere = new Atmosphere(this.scene, this.quality, ride.route.id)
    const { sea } = this.atmosphere
    sea.visible = ride.route.id === 'riviera' || ride.route.id === 'forest'
    if (sea.visible) {
      sea.position.y = ride.route.id === 'forest' ? lakeLevel : 0
      sea.material.uniforms.uShore = { value: shoreTexture(ride.route) }
      sea.material.uniforms.uShoreSpan = { value: shoreSpan }
    }
    const Terrain = ride.route.Terrain ?? Landscape
    this.plan = ride.route.Terrain ? null : landmarks(ride.route)
    this.landscape = new Terrain(this.scene, ride.route, this.quality, Math.min(8, this.gl.capabilities.getMaxAnisotropy()))
    const { uniforms } = this.atmosphere
    this.landscape.windDepth = windDepth(uniforms)
    if (this.landscape.assets) {
      if (this.gl.extensions.has('KHR_parallel_shader_compile')) {
        this.landscape.assets.precompile = object => this.gl.compileAsync(object, this.camera, this.scene)
      } else {
        // Sans compilation parallèle, lier les arbres déjà préchargés
        // pendant le départ, avant que le premier lot entre dans le fondu.
        // Ne pas bloquer le pédalage pour les GLB chargés en cours de route.
        this.landscape.assets.precompile = object => {
          if (object.isInstancedMesh && object.geometry.attributes.surface && (ride.rider.distance < 2 || ride.paused)) {
            this.gl.compile(object, this.camera, this.scene)
          }
        }
      }
      this.landscape.assets.warmDepth = mesh => prepareWindDepth(this.gl, this.scene, this.atmosphere.sun.shadow, mesh)
      this.landscape.assets.windDepth = this.landscape.windDepth
      this.landscape.assets.uniforms = uniforms
      this.landscape.assets.actors.contact = this.contact
    }
    uniforms.uMultisampled = { value: this.multisampled }
    for (const [kind, mat] of Object.entries(this.landscape.materials)) {
      if (ride.route.id === 'riviera' && (kind === 'nature' || kind === 'crowd')) {
        mat.defines = { ...mat.defines, SECTOR_TIERS: 1 }
      }
      finishMaterial(mat, kind, uniforms)
    }
    this.runners = new Runners(this.scene, ride.route)
    finishMaterial(this.runners.material, 'runner', uniforms)
    this.player = new Cyclist(resolveKit(loadLook()))
    finishMaterial(this.player.mesh.material, 'cyclist', uniforms)
    const bikeContact = contactPlane(true)
    this.followers = []
    this.byKit = Array.from({ length: 20 }, () => ({ slots: [], used: 0 }))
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
      const shadow = new Mesh(bikeContact, this.contact)
      shadow.rotation.x = -Math.PI / 2
      model.root.add(shadow)
      this.scene.add(model.root)
      // L'affectation du bot et son horodatage se font ensemble après la première pose.
      return { bot: null, animated: 0, model, shadow }
    }
    this.shadow = new Mesh(bikeContact, this.contact)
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

  frameCamera(dt, rider = this.ride.rider) {
    const { route } = this.ride
    const view = views[this.viewIndex]
    const { camera } = this
    const look = route.at(rider.distance + view.ahead, view.side ? rider.lane : rider.lane * 0.61, this.lookPoint)
    const offset = view.side ? view.offset * (this.side ?? 1) : view.offset
    const position = route.at(rider.distance - view.distance, rider.lane + offset, this.cameraPoint)
    if (route.isLoop === false) {
      // Prolonger seulement la visée aux extrémités, jamais le parcours.
      extend(position, Math.min(0, rider.distance - view.distance))
      extend(look, Math.max(0, rider.distance + view.ahead - route.length))
    }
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

  resetResolution() {
    this.resolution = 1
    this.samples = this.frameTime = this.hold = 0
    this.raised = false
  }

  // Fenêtres de 120 images (40 sur le MNT), avec écrêtage des à-coups.
  // Une remontée immédiatement suivie d’une surcharge suspend les
  // remontées suivantes pour éviter de redimensionner en boucle.
  adaptResolution(dt) {
    const mountain = !!this.ride.route.Terrain
    if (!(dt > 0) || dt > (mountain ? 1 : .25)) return
    this.frameTime += Math.min(dt, .065)
    if (++this.samples < (mountain ? 40 : 120)) return
    const ms = this.frameTime * 1000 / this.samples
    this.samples = this.frameTime = 0
    if (this.raised && ms > 20) this.hold = mountain ? 12 : 4
    this.raised = false
    const delta = ms > 20 ? -.1 : ms < 17 && !this.hold ? .05 : 0
    if (this.hold) this.hold--
    const scale = clamp(Math.round((this.resolution + delta) * 100) / 100, .75, 1)
    if (Math.abs(scale - this.resolution) < .01) return
    this.raised = delta > 0
    this.resolution = scale
    this.fit(false)
  }

  draw(dt) {
    this.adaptResolution(dt)
    const { rider, route, time } = this.ride
    this.atmosphere.setSky(this.ride.climate)
    this.landscape.update(rider.distance, dt)
    const alphaPose = dt && !this.ride.finished && !this.ride.paused ? this.ride.remainder / TICK : 1
    const pose = this.interpolate(rider, alphaPose)
    this.player.mesh.material.userData.cover.value = shelterAt(this.plan,pose.distance)
    this.player.update(pose, dt, time)
    this.runners.update(rider.distance, time)
    const visibleDistance = Math.min(240, 2.2 / this.scene.fog.density)
    for (const pool of this.byKit) pool.used = 0
    for (const entry of this.followers) entry.model.root.visible = false
    for (const bot of this.ride.bots) {
      if (bot.finished) continue
      const meters = gap(rider.distance, bot.distance, route.isLoop ? route.length : Infinity)
      if (meters <= -3.2 || meters >= visibleDistance) continue
      // Effacer progressivement les vélos qui passeraient entre le joueur
      // et l'objectif, sans modifier leur position physique.
      const close = Math.abs(rider.lane - bot.lane) < 0.82
      const alpha = clamp((meters + (close ? 1.94 : 3.2)) / 1.76, 0, 1)
      if (alpha <= .02) continue
      // Les couleurs du maillot, du casque et de la peau se répètent tous les 20 vélos.
      const pool = this.byKit[bot.index % 20]
      let entry = pool.slots[pool.used++]
      if (!entry) {
        entry = this.createFollower(bot)
        pool.slots.push(entry)
        this.followers.push(entry)
      }
      const { model, shadow } = entry
      model.root.visible = true
      model.mesh.material.userData.cover.value = shelterAt(this.plan,bot.distance)
      model.mesh.material.opacity = alpha * clamp((visibleDistance - meters) / 30, 0, 1)
      model.mesh.castShadow = meters < 42 && alpha > 0.64
      shadow.visible = meters < 44 && alpha > 0.55
      const visual = this.interpolate(bot, alphaPose)
      const interval = bot.simulationLevel === 'near' ? 0 : bot.simulationLevel === 'mid' ? 1 / 30 : 1 / 12
      // Conserver la translation à chaque image, espacer seulement la pose du squelette.
      if (dt && entry.bot === bot && time - entry.animated < interval) model.place(visual)
      else {
        const elapsed = entry.bot === bot && dt ? Math.min(.1, time - entry.animated) : dt
        model.update(visual, elapsed, time)
        entry.animated = time
        entry.bot = bot
      }
    }
    this.frameCamera(dt, pose)
    this.atmosphere.uniforms.uRoof.value = shelterAt(this.plan,pose.distance - views[this.viewIndex].distance + 4)

    this.atmosphere.update(this.camera, route.at(rider.distance + 9, 0, this.skyPoint), time)
    this.gl.render(this.scene, this.camera)
    this.debug?.draw(this.gl.info.render.calls)
  }

  interpolate(rider, fraction) {
    if (fraction >= 1 || rider.previousLane == null) return rider
    const pose = rider.visual ??= { road: {}, index: rider.index, body: rider.body, phase: rider.phase }
    pose.speed = rider.speed
    pose.sideSpeed = rider.sideSpeed
    pose.cadence = rider.cadence
    pose.watts = rider.watts
    pose.wheel = rider.wheel
    pose.crank = rider.crank
    pose.distance = rider.previous + (rider.distance - rider.previous) * fraction
    pose.lane = rider.previousLane + (rider.lane - rider.previousLane) * fraction
    this.ride.route.at(pose.distance, pose.lane, pose.road)
    return pose
  }

  end() {
    this.debug?.dispose()
    this.debug = null
    this.plan = this.ride = null
    this.player?.dispose()
    this.runners?.dispose()
    this.runners = null
    for (const { model } of this.followers ?? []) model.dispose()
    this.followers = []
    this.byKit = null
    this.createFollower = null
    this.shadow?.geometry.dispose()
    this.landscape?.windDepth?.dispose()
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
