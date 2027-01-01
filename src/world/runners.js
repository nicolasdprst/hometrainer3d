// Supporters qui courent au bord de la chaussée à l'approche du joueur.
// Leur position dépend seulement de la distance : ils s'arrêtent avec lui.
import { DoubleSide, Group, Mesh, MeshLambertMaterial } from 'three'
import { clamp, mod } from '../math.js'
import { Batch } from './geometry.js'
import { CROWD_ZONES } from './crowd.js'

const kits = [0xe8b948, 0xc8323c, 0xf4f4f4, 0x2f8a6c, 0x6b3f8f, 0x1f6f99]

export class Runners {
  constructor(scene, route) {
    this.route = route
    this.point = {}
    this.material = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide })
    this.geometries = []
    this.list = (CROWD_ZONES[route.id] ?? []).flatMap(([at, length], z) => [-0.3, 0, 0.25].map((o, i) => {
      const runner = this.figure(kits[(z * 3 + i) % kits.length], (z + i) % 3 === 0)
      runner.start = mod(at * route.length + o * length, route.length)
      runner.side = (z + i) % 2 ? 1 : -1
      scene.add(runner.root)
      return runner
    }))
  }

  mesh(parent, draw, x = 0, y = 0) {
    const b = new Batch()
    draw(b)
    const geometry = b.geometry()
    this.geometries.push(geometry)
    const group = new Group()
    group.position.set(x, y, 0)
    group.add(new Mesh(geometry, this.material))
    parent.add(group)
    return group
  }

  // Le personnage regarde vers -Z, comme les cyclistes.
  figure(shirt, flag) {
    const root = new Group(), skin = 0xd6956a, dark = 0x22304a
    this.mesh(root, b => {
      b.loft([0, 0.9, 0], [0, 1.52, -0.08], [[0, 0.14, 0.1], [0.4, 0.13, 0.09], [0.8, 0.2, 0.12], [1, 0.06]], shirt, 10)
      b.oval([0, 1.68, -0.11], [0.1, 0.125, 0.11], skin, 10, 6)
      b.oval([0, 1.75, -0.09], [0.108, 0.075, 0.116], 0x3a271c, 10)
    })
    const legs = [], arms = []
    for (const s of [-1, 1]) {
      const hip = this.mesh(root, b => b.tube([0, 0, 0], [0, -0.45, 0], 0.085, dark, 7, 0.062), s * 0.09, 0.92)
      const knee = this.mesh(hip, b => {
        b.tube([0, 0, 0], [0, -0.43, 0], 0.055, skin, 7, 0.038)
        b.box([0, -0.45, -0.05], 0.1, 0.08, 0.24, 0xf4f4f4)
      }, 0, -0.45)
      const arm = this.mesh(root, b => {
        b.tube([0, 0, 0], [s * 0.08, -0.27, 0], 0.055, shirt, 6, 0.04)
        b.tube([s * 0.08, -0.27, 0], [s * 0.1, -0.33, -0.26], 0.036, skin, 6, 0.027)
        if (flag && s === 1) {
          b.tube([0.1, -0.33, -0.26], [0.1, 0.55, -0.26], 0.016, 0xd9dde2, 5)
          ;[0x0055a4, 0xf4f4f4, 0xef4135].forEach((c, i) => b.quad(
            [0.1, 0.18, -0.26 + i * 0.18], [0.1, 0.18, -0.08 + i * 0.18],
            [0.1, 0.55, -0.08 + i * 0.18], [0.1, 0.55, -0.26 + i * 0.18], c))
        }
      }, s * 0.21, 1.42)
      legs.push({ hip, knee })
      arms.push(arm)
    }
    return { root, legs, arms }
  }

  update(distance, time) {
    const { length } = this.route
    for (const r of this.list) {
      // Distance signée : négative tant que le joueur n'a pas atteint le point.
      const past = mod(distance - r.start + length / 2, length) - length / 2
      r.root.visible = past > -130 && past < 45
      if (!r.root.visible) continue
      // Départ 16 m avant ; il court à 55 % de la vitesse du joueur.
      const run = clamp((past + 16) * 0.55, 0, 28)
      const running = run > 0 && run < 28
      const s = r.start + run
      const p = this.route.at(s, r.side * 3.15, this.point)
      r.root.position.set(p.x, p.y, p.z)
      // Debout : tourné vers la route. En course : dans le sens de la marche.
      const heading = Math.atan2(-p.dx, -p.dz)
      r.root.rotation.y = heading + (running ? 0 : r.side * Math.PI / 2)
      const stride = run * 2.6
      for (let i = 0; i < r.legs.length; i++) {
        const { hip, knee } = r.legs[i]
        const a = stride + i * Math.PI
        hip.rotation.x = running ? Math.sin(a) * 0.75 : 0
        knee.rotation.x = running ? -0.2 - Math.max(0, Math.cos(a)) * 1.3 : 0
      }
      for (let i = 0; i < r.arms.length; i++) {
        const raised = i === 1 || !running
        r.arms[i].rotation.x = raised ? 2.5 + Math.sin(time * 9 + i) * 0.35 : Math.sin(stride) * 0.8
      }
    }
  }

  dispose() {
    for (const { root } of this.list) root.removeFromParent()
    for (const g of this.geometries) g.dispose()
    this.material.dispose()
  }
}
