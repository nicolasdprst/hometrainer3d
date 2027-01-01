import {
  CircleGeometry, DirectionalLight, HemisphereLight, Mesh, MeshStandardMaterial,
  PCFShadowMap, PerspectiveCamera, Scene, Vector3, WebGLRenderer,
} from 'three'
import { Cyclist } from './cyclist.js'

const preview = {
  road: { x: 0, y: 0, z: 0, dx: 0, dz: -1, grade: 0, curve: 0 },
  crank: Math.PI / 2, wheel: 0, speed: 0, cadence: 66, watts: 145, body: 75, mass: 84,
}

export class Showroom {
  constructor(canvas) {
    this.canvas = canvas
    this.gl = new WebGLRenderer({ canvas, antialias: true, alpha: true })
    this.gl.shadowMap.enabled = true
    this.gl.shadowMap.type = PCFShadowMap
    this.scene = new Scene()
    this.camera = new PerspectiveCamera(30, 1, 0.1, 30)
    const sun = new DirectionalLight(0xfff0d8, 2.6)
    sun.position.set(2, 4, 2)
    sun.castShadow = true
    sun.shadow.normalBias = .008
    sun.shadow.bias = -.0002
    this.floor = new Mesh(new CircleGeometry(1.05, 64), new MeshStandardMaterial({ color: 0x29443f }))
    this.floor.rotation.x = -Math.PI / 2
    this.floor.receiveShadow = true
    this.scene.add(new HemisphereLight(0xdcebff, 0x4a3b2c, 2), sun, this.floor)
    this.angle = this.fullAngle = -1.15
    this.focus = new Vector3()
    canvas.onpointerdown = e => canvas.setPointerCapture(e.pointerId)
    canvas.onpointermove = e => { if (canvas.hasPointerCapture(e.pointerId)) this.turn(e.movementX * 0.01) }
    canvas.onkeydown = e => {
      if (e.key === 'ArrowLeft') this.turn(-0.2)
      if (e.key === 'ArrowRight') this.turn(0.2)
    }
    this.pedalling = { ...preview }
    this.time = 3
    this.motion = matchMedia('(prefers-reduced-motion: reduce)')
    this.sync = () => {
      cancelAnimationFrame(this.frame)
      this.last = undefined
      if (this.visible && !document.hidden && !this.motion.matches && this.rider?.root.parent) {
        this.frame = requestAnimationFrame(this.tick)
      }
    }
    this.tick = now => {
      this.frame = requestAnimationFrame(this.tick)
      this.last ??= now
      if (now - this.last < 1000 / 30 - 1) return
      const dt = Math.min(.08, (now - this.last) / 1000)
      this.last = now
      this.time += dt
      const delta = dt * this.pedalling.cadence * Math.PI / 30
      this.pedalling.crank += delta
      this.pedalling.wheel += delta * 2.5
      this.rider.update(this.pedalling, dt, this.time)
      this.turn(0)
    }
    this.visibility = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting
      this.sync()
    })
    this.visibility.observe(canvas)
    this.motion.addEventListener('change', this.sync)
    document.addEventListener('visibilitychange', this.sync)
    this.observer = new ResizeObserver(() => this.draw())
    this.observer.observe(canvas)
  }

  setWeight(kg) {
    this.pedalling.body = kg
    if (!this.rider) return
    // Actualiser aussi quand l'animation du menu est désactivée.
    this.rider.update(this.pedalling, 0, this.time)
    this.turn(0)
  }

  setKit(kit) {
    if (this.rider) {
      this.rider.setKit(kit)
      this.draw()
      return
    }
    const current = this.rider = new Cyclist(kit)
    current.update(this.pedalling, 1, this.time)
    current.ready.then(() => {
      if (this.rider !== current) return
      this.scene.add(current.root)
      this.sync()
      this.turn(0)
    })
  }

  setView(view) {
    if (!this.closeUp) this.fullAngle = this.angle
    this.closeUp = view !== 'full'
    this.pedalling.portrait = this.closeUp
    this.rider?.update(this.pedalling, 0, this.time)
    const angles = { front: Math.PI, side: 1.57, rear: 0, portrait: 2.66, hair: .98 }
    this.angle = angles[view] ?? this.fullAngle
    this.turn(0)
  }

  turn(delta) {
    this.angle += delta
    if (this.rider) this.rider.root.rotation.y = this.angle
    this.draw()
  }

  draw() {
    const { clientWidth: w, clientHeight: h } = this.canvas
    if (!w || !h || !this.rider?.root.parent) return
    const ratio = Math.min(devicePixelRatio, 2)
    if (this.width !== w || this.height !== h || this.gl.getPixelRatio() !== ratio) {
      this.width = w
      this.height = h
      this.gl.setPixelRatio(ratio)
      this.gl.setSize(w, h, false)
      this.camera.aspect = w / h
      this.camera.updateProjectionMatrix()
    }
    if (this.closeUp) {
      this.rider.mesh.skeleton.bones[11].getWorldPosition(this.focus)
      const distance = .77 * Math.max(1, .95 / this.camera.aspect)
      this.camera.position.copy(this.focus)
      this.camera.position.z += distance
      this.camera.position.y += .06
      this.focus.y += Math.max(0, 260 - h) * .00029
      this.camera.lookAt(this.focus)
    } else {
      // Reculer sur écran étroit pour garder le vélo entier.
      const distance = 4.4 * Math.max(1, 1.1 / this.camera.aspect)
      this.camera.position.set(0, 1.35, distance)
      this.camera.lookAt(0, 0.78, 0)
    }
    this.gl.render(this.scene, this.camera)
  }

  dispose() {
    cancelAnimationFrame(this.frame)
    this.visibility.disconnect()
    this.motion.removeEventListener('change', this.sync)
    document.removeEventListener('visibilitychange', this.sync)
    this.observer.disconnect()
    this.rider?.dispose()
    this.rider = null
    this.floor.geometry.dispose()
    this.floor.material.dispose()
    this.gl.dispose()
    this.gl.forceContextLoss()
  }
}
