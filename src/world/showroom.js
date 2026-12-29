// Avatar à l'arrêt. Rendu à la demande uniquement, pour ménager la batterie.
import {
  CircleGeometry, DirectionalLight, HemisphereLight, Mesh, MeshStandardMaterial,
  PCFShadowMap, PerspectiveCamera, Scene, WebGLRenderer,
} from 'three'
import { Cyclist } from './cyclist.js'

const still = {
  road: { x: 0, y: 0, z: 0, dx: 0, dz: -1, grade: 0, curve: 0 },
  crank: 0.9, wheel: 0, speed: 0, cadence: 0, watts: 0, body: 75, mass: 84,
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
    this.floor = new Mesh(new CircleGeometry(1.05, 64), new MeshStandardMaterial({ color: 0x29443f }))
    this.floor.rotation.x = -Math.PI / 2
    this.floor.receiveShadow = true
    this.scene.add(new HemisphereLight(0xdcebff, 0x4a3b2c, 2), sun, this.floor)
    this.angle = -1.15
    canvas.onpointerdown = e => canvas.setPointerCapture(e.pointerId)
    canvas.onpointermove = e => { if (canvas.hasPointerCapture(e.pointerId)) this.turn(e.movementX * 0.01) }
    canvas.onkeydown = e => {
      if (e.key === 'ArrowLeft') this.turn(-0.2)
      if (e.key === 'ArrowRight') this.turn(0.2)
    }
    this.observer = new ResizeObserver(() => this.draw())
    this.observer.observe(canvas)
  }

  setKit(kit) {
    this.rider?.root.removeFromParent()
    this.rider?.dispose()
    this.rider = new Cyclist(kit)
    this.rider.update(still, 10)
    this.scene.add(this.rider.root)
    this.turn(0)
  }

  turn(delta) {
    this.angle += delta
    if (this.rider) this.rider.root.rotation.y = this.angle
    this.draw()
  }

  draw() {
    const { clientWidth: w, clientHeight: h } = this.canvas
    if (!w || !h || !this.rider) return
    this.gl.setPixelRatio(Math.min(devicePixelRatio, 2))
    this.gl.setSize(w, h, false)
    this.camera.aspect = w / h
    // Reculer sur écran étroit pour garder le vélo entier.
    const distance = 4.4 * Math.max(1, 1.1 / this.camera.aspect)
    this.camera.position.set(0, 1.35, distance)
    this.camera.lookAt(0, 0.78, 0)
    this.camera.updateProjectionMatrix()
    this.gl.render(this.scene, this.camera)
  }

  dispose() {
    this.observer.disconnect()
    this.rider?.dispose()
    this.floor.geometry.dispose()
    this.floor.material.dispose()
    this.gl.dispose()
    this.gl.forceContextLoss()
  }
}
