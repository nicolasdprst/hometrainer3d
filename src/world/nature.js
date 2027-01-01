import { Uint8BufferAttribute } from 'three'
import { Batch, color, lerp, tint } from './geometry.js'
import { grasses } from './vegetation.js'

// Un octet dans le lot partagé. 0 = décor fixe, 1 = sol, 2 = roche,
// 3 = bois, 4..255 = feuillage et amplitude du vent par pas de 0,5 mm.
// Le worker transfère cet attribut comme les couleurs et les positions.
export const windMargin = .13

export class NatureBatch extends Batch {
  surface = []
  anchors = []

  get count() { return this.vertices.length / 3 }

  ground(a, b, c, d, base, top) {
    this.quad(a, b, c, d, base, top)
    this.mark(this.count - 4, 1)
    // Semer par plaques sur la face exacte du terrain, hors neige, falaises
    // et bandes lointaines. Chaque plaque disparaît avec le dernier LOD.
    const rand = this.tufts
    if (!rand || rand() > (this.lush ? .46 : .28)) return
    const rgb = color(base)
    if (rgb.g < rgb.b*1.52 || rgb.g < rgb.r*.76 || Math.abs(d[1]-a[1]) > 3.1 ||
        (a[0]-d[0])**2 + (a[2]-d[2])**2 > 130) return
    const u = .16+rand()*.63, v = .13+rand()*.74
    const height = .24+.43*rand()
    const shade = tint(rgb,1.12+.6*rand())
    for (let k=0;k<4;k++) {
      const t = u + (k-1.5)*.084, f = v + .11*(rand()-.5)
      const foot = t>f ? lerp(a,lerp(b,c,f/t),t) : lerp(a,lerp(d,c,t/f),f)
      grasses(this,rand,foot,height*(.64+.57*rand()),shade,5)
    }
  }

  mark(start, kind) {
    this.surface.length = this.count
    this.surface.fill(kind, start)
    if (kind === 3) {
      // Pied de tronc frais, bois plus blond sous la couronne.
      const base = this.vertices[3*start+1]
      const span = this.vertices[this.vertices.length-2] - base
      if (!(span > 0)) return
      for (let i = start; i < this.count; i++) {
        const t = Math.min(1, Math.max(0, (this.vertices[3*i+1] - base) / span))
        this.colors[3*i] *= .58 + .73*t
        this.colors[3*i+1] *= .62 + .61*t
        this.colors[3*i+2] *= .85 + .25*t
      }
    }
  }

  leaves(start, base, height, amplitude) {
    for (let i = start; i < this.count; i++) {
      const t = Math.min(1, Math.max(0, (this.vertices[3*i+1] - base) / height))
      this.surface[i] = 4 + Math.round(amplitude * t * t)
    }
  }

  anchor(p, radius) {
    this.anchors.push([p[0], p[1], p[2], 1 / (radius * radius)])
  }

  geometry(options) {
    const g = super.geometry(options)
    this.surface.length = this.count
    g.setAttribute('surface', new Uint8BufferAttribute(this.surface, 1))
    // Grandes touches continues entre secteurs et occlusion aux pieds des
    // masses. Aucun calcul de proximité à refaire pendant la sortie.
    const { color } = g.attributes
    for (let i = 0; i < this.count; i++) {
      if (this.surface[i] !== 1) continue
      const x = this.vertices[3*i], y = this.vertices[3*i+1], z = this.vertices[3*i+2]
      const patch = Math.sin(.042*x + .021*z) * Math.cos(.083*z - .019*x)
      let shade = 0
      for (let j = 0; j < this.anchors.length; j++) {
        const a = this.anchors[j]
        const d = ((x-a[0])**2 + (y-a[1])**2 + (z-a[2])**2) * a[3]
        if (d < 1) shade = Math.max(shade, (1-d)**2)
      }
      color.setXYZ(i, color.getX(i) * (1 + .21*patch - .34*shade),
        color.getY(i) * (1 + .11*patch - .28*shade), color.getZ(i) * (1 - .06*patch - .14*shade))
    }
    return g
  }
}
