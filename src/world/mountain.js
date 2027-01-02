import { Color, DoubleSide, Float32BufferAttribute, InstancedMesh, Mesh, MeshLambertMaterial, Object3D, SRGBColorSpace, TextureLoader } from 'three'
import { clamp, mix, randomSeed } from '../math.js'
import { measuredRoute } from '../simulation/catalog.js'
import { nearSign } from '../simulation/segments.js'
import { NatureBatch, windMargin } from './nature.js'
import { Batch, point, yaw } from './geometry.js'
import { house, lampPost } from './architecture.js'
import { powerLine } from './roadside.js'
import { stonePine, boulder, clump, cypress } from './vegetation.js'
import { roadMaterials, roadLighting } from './road.js'
import { screeTexture, verge } from './ventoux.js'
import { raceFurniture } from './race.js'
import { raceMaterial } from './raceArt.js'
import { crowdSector } from './crowd.js'

export async function loadMountain(base) {
  async function get(file, type = 'json') {
    const response = await fetch(base + file)
    if (!response.ok) throw Error(file + ' ' + response.status)
    return response[type]()
  }
  const [data, meta] = await Promise.all([get('route.json'), get('terrain.json')])
  const [buffer, map] = await Promise.all([
    get(meta.raster.file, 'arrayBuffer'), new TextureLoader().loadAsync(base + meta.ortho.file),
  ])
  map.colorSpace = SRGBColorSpace
  const route = measuredRoute(data)
  return Object.assign(route, { Terrain: Mountain, map, ground: heightField(meta, buffer, route.path) })
}

// Indexer les segments dans toutes les cellules touchées par leur bande de raccord.
const cell = (x,z) => Math.floor(x/20) + 2048*Math.floor(z/20)
export function heightField(meta, buffer, path) {
  const { width, height, sampleSpacingM: step, metersPerUnit } = meta.raster
  const { worldOrigin: origin, bbox } = meta
  const west = bbox.west-origin.eastingM, north = origin.northingM-bbox.north
  const view = new DataView(buffer)
  if (view.byteLength !== width*height*2) throw Error('MNT incomplet')
  const sample = i => view.getUint16(2*i,true)*metersPerUnit-origin.elevationM
  function raw(x,z) {
    const u = clamp((x-west)/step-.5,0,width-1), v = clamp((z-north)/step-.5,0,height-1)
    const i = Math.min(width-2,Math.floor(u)), j = Math.min(height-2,Math.floor(v))
    const k = i+j*width
    return mix(mix(sample(k),sample(k+1),u-i),mix(sample(k+width),sample(k+width+1),u-i),v-j)
  }
  const cells = new Map()
  for (let i=1; i<path.length; i++) {
    const a = path[i-1], b = path[i]
    const dx = b.x-a.x, dz = b.z-a.z
    const segment = { a,b,dx,dz, inv: 1/(dx*dx+dz*dz) }
    for (let x=Math.floor((a.x-21)/20); x<=Math.floor((a.x+21)/20); x++)
      for (let z=Math.floor((a.z-21)/20); z<=Math.floor((a.z+21)/20); z++) {
        const key = x+2048*z
        if (!cells.has(key)) cells.set(key,[])
        cells.get(key).push(segment)
      }
  }
  function at(x,z) {
    let best = 256, road = 0
    const list = cells.get(cell(x,z))
    if (list) for (const {a,b,dx,dz,inv} of list) {
      const t = clamp(((x-a.x)*dx+(z-a.z)*dz)*inv,0,1)
      const d = (x-a.x-t*dx)**2 + (z-a.z-t*dz)**2
      if (d < best) { best = d; road = mix(a.y,b.y,t) }
    }
    const distance = Math.sqrt(best)
    const t = clamp((distance-6)/10,0,1)
    return { distance, y: mix(road-.18,raw(x,z),t*t*(3-2*t)) }
  }
  return { raw, at, uv: (x,z) => [(x-west)/(width*step),1-(z-north)/(height*step)] }
}

const size = 120
function tile(ground,x,z,step) {
  const b = new Batch({ uv:true })
  const n = size/step, row = n+1
  for (let j=0; j<=n; j++) for (let i=0; i<=n; i++) {
    let X = x+i*step, Z = z+j*step
    // Décaler les sommets intérieurs pour casser le quadrillage du MNT.
    // Les bords de tuile et l'emprise de la route restent fixes.
    const seed = Math.imul(X+7151,73856093) ^ Math.imul(Z-9381,19349663)
    const fleck = (Math.imul(seed ^ (seed>>>16), 0x45d9f3b) >>> 0) / 4294967296
    if (step === 2 && i && i<n && j && j<n) {
      X += ((seed & 255) / 255 - .5) * .95
      Z += (((seed >>> 8) & 255) / 255 - .5) * .95
    }
    const { y, distance } = ground.at(X,Z)
    const rough = clamp((distance-4.4)/6,0,1) * (.075 + .24*clamp((y-1020)/300,0,1))
    const k = b.vertex([X,y+(fleck-.5)*rough,Z],0xffffff,...ground.uv(X,Z))
    b.colors[k*3] = distance / 16
    b.colors[k*3+1] = fleck
    if (i && j) b.indices.push(k-row-1,k-1,k,k-row-1,k,k-row)
  }
  // Jupes aux frontières entre résolutions différentes.
  for (const [first,stride] of [[0,1],[n*row,1],[0,row],[n,row]]) {
    for (let i=0; i<=n; i++) {
      const k = first+i*stride
      const p = b.vertices.slice(3*k,3*k+3)
      p[1] -= 18
      const lower = b.vertex(p,0xffffff,...ground.uv(p[0],p[2]))
      b.colors[lower*3] = b.colors[k*3]
      b.colors[lower*3+1] = b.colors[k*3+1]
      if (i) b.indices.push(k-stride,k,lower,k-stride,lower,lower-1)
    }
  }
  return b.geometry({smooth:false})
}

function templates() {
  const rand = randomSeed(174)
  function shape(draw) {
    const b = new NatureBatch()
    draw(b,rand,[0,0,0])
    return b.geometry()
  }
  return {
    distantPine: shape(b => {
      b.tube([0,-3,0],[0,6,0],.28,0x714e39,4,.18)
      b.mark(0,3)
      clump(b,rand,[0,6.98,0],4.05,1.98,4.11,0x4d7947,5)
    }),
    pine: shape((...args) => stonePine(...args,9,false)),
    cypress: shape((...args) => cypress(...args,7)),
    rock: shape((...args) => boulder(...args,1.1,0xded7c7)),
    vine: shape(b => {
      b.box([0,.48,0],.09,1.4,.09,0x765034)
      clump(b,rand,[0,.92,0],.54,.48,1.28,0x738a32)
    }),
  }
}

const villageLights = Array.from({length:14},(_,i) => [15+i*29,-1])
function landmarks(route) {
  const b = new Batch(), rand = randomSeed(21)
  for (const [s,side] of villageLights) lampPost(b,route.at(s),side,4.35,-.18)
  for (let s=26;s<=506;s+=32) powerLine(b,route,s,s+32,1,s===506)
  const chalet = route.landmarks[2].distanceM
  for (const s of [16,54,94,142,192,246,320,405,chalet]) {
    const p = route.at(s)
    for (const side of [-1,1]) {
      const offset = side*15
      const [x,,z] = point(p,offset)
      const {y,distance} = route.ground.at(x,z)
      if (distance < 12) continue
      house(b,rand,p,offset,y-p.y,s === chalet ? 'chalet' : 'villa')
      if (s === chalet) break
    }
  }
  const p = route.at(route.length)
  const [x,,z] = point(p,-25,0,12)
  const y = route.ground.at(x,z).y
  const axis = h => [x,y+h,z]
  b.box(axis(2),18,13,13,0xe6ded0,yaw(p))
  b.tube(axis(6),axis(27),5,0xf6f2e8,12,3.8)
  b.tube(axis(24),axis(28),5,0x364557,12)
  b.tube(axis(28),axis(30),5,0xf4eee1,12)
  for (let i=0; i<9; i++) b.tube(axis(30+i*3),axis(33+i*3),.75-i*.07,i%2 ? 0xffffff : 0xe94a36,8)
  return b.geometry()
}

export class Mountain {
  constructor(scene,route,quality,anisotropy) {
    this.scene = scene
    this.route = route
    route.map.anisotropy = anisotropy
    this.materials = roadMaterials(anisotropy)
    this.materials.race = raceMaterial(route, anisotropy)
    this.materials.ground = new MeshLambertMaterial({ map:route.map,side:DoubleSide,vertexColors:true,flatShading:true })
    this.materials.ground.userData.scree = screeTexture()
    this.shapes = templates()
    this.chunks = new Map()
    this.quality(quality)
    this.add('buildings',landmarks(route),'solid')
  }

  quality(q) {
    this.high = q === 'high'
    this.radius = q === 'high' ? 600 : q === 'medium' ? 480 : 360
    this.last = null
  }

  add(key,geometry,kind,matrices) {
    const mat = this.materials[kind]
    const mesh = matrices ? new InstancedMesh(geometry,mat,matrices.length) : new Mesh(geometry,mat)
    if (matrices) {
      const color = new Color()
      const pine = geometry === this.shapes.pine
      matrices.forEach((m,i) => {
        mesh.setMatrixAt(i,m)
        const hue = Math.sin(.47*m.elements[12] + .23*m.elements[14])
        if (pine) {
          const light = 1 + .14*Math.sin(m.elements[12]*1.18-m.elements[14]*3.1)
          color.setRGB(1.19+.44*hue,1+.11*hue,.91-.21*hue).multiplyScalar(light)
        } else color.setRGB(1+.15*hue,1+.08*hue,1-.09*hue)
        mesh.setColorAt(i,color)
      })
      mesh.customDepthMaterial = this.windDepth
      mesh.computeBoundingSphere()
      mesh.boundingSphere.radius += windMargin
    }
    mesh.receiveShadow = true
    mesh.castShadow = kind === 'solid' || !!matrices
    this.scene.add(mesh)
    this.chunks.set(key,mesh)
  }

  remove(key) {
    const mesh = this.chunks.get(key)
    this.scene.remove(mesh)
    if (mesh.isInstancedMesh) mesh.dispose()
    else mesh.geometry.dispose()
    this.chunks.delete(key)
  }

  road(from,to) {
    const {route} = this, w = route.routeWidthM/2
    const b = new Batch({uv:true})
    // Chaque sommet IGN est conservé. Les accotements descendent dans le MNT.
    // Prolongement visuel du sas sous la caméra et de l'aire après la
    // ligne. La mesure, le chronomètre et la pente s'arrêtent aux bornes.
    const rows = [from,...route.path.filter(p => p.s>from && p.s<to).map(p=>p.s),to]
    if (!from) rows.unshift(-9)
    if (to === route.length) rows.push(to+12)
    for (const s of rows) {
      const p = route.at(s)
      const over = s - clamp(s,0,route.length)
      p.x += over*p.dx
      p.z += over*p.dz
      p.y += over*p.grade*.01
      const k = b.vertices.length/3
      for (const [l,h,u] of [[-w-.65,-.65,0],[-w,0,0],[w,0,1],[w+.65,-.65,1]])
        b.vertex(point(p,l,h),h ? 0x9a8d7e : 0xffffff,u,s/16)
      if (s < 440) roadLighting(b,k,4,s,null,villageLights)
      else for (const i of [k,k+3]) b.colors[3*i+1] = b.colors[3*i+2] = 1
      if (k) for (let j=k; j<k+3; j++) b.indices.push(j-4,j-3,j+1,j-4,j+1,j)
    }
    return b.geometry()
  }

  populate(key,from,to) {
    const {route} = this
    const forest = route.landmarks[1].distanceM, chalet = route.landmarks[2].distanceM
    const rand = randomSeed(from+19), obj = new Object3D(), sets = {}
    for (let s=from; s<to; s+=2) {
      const p = route.at(s)
      const vineyard = s>450 && s<forest
      const mineral = p.altitude + Math.sin(s*.081)*26 > 1580
      if (Math.abs(s-chalet)<16 || s>route.length-36) continue
      for (const side of [-1,1]) {
        const rows = vineyard ? 6 : 4
        for (let i=0; i<rows; i++) {
          const vine = vineyard && s%260<190
          if (!vine && rand() > (s<forest ? .09 : mineral ? .48 : s<chalet ? .48 : .19)) continue
          const type = vine ? 'vine' : mineral ? 'rock' : s<forest ? 'cypress' : 'pine'
          const lateral = vine ? 7+i*3 : 5+i*6+rand()*5
          const [x,,z] = point(p,side*lateral,0,vine ? 0 : rand()*2)
          const {distance,y} = route.ground.at(x,z)
          if (distance < (type==='pine' ? 7 : 5)) continue
          obj.position.set(x,y-.13,z)
          obj.rotation.y = vine ? yaw(p) : rand()*6.28
          if (mineral) {
            const scale = .16+rand()**2*(1.17+.59*Math.sin(s*.14))
            obj.scale.set(scale*(1+rand()),scale*(.48+rand()*.51),scale)
          } else if (type === 'pine') {
            const h = .60+rand()*.92
            const spread = .38+.62*h, shape = Math.sin(x+z*.37)*.15
            obj.scale.set(spread*(1+shape),h,spread*(1-shape))
          } else obj.scale.setScalar(.78+rand()*.45)
          if (side > 0 && !i && nearSign(route,s)) continue
          obj.updateMatrix()
          ;(sets[type] ??= []).push(obj.matrix.clone())
        }
      }
    }
    for (const [type,list] of Object.entries(sets)) this.add(key+type,this.shapes[type],'nature',list)
    return Object.keys(sets)
  }

  update(s) {
    if (this.last != null && Math.abs(s-this.last)<12) return
    this.last = s
    const p = this.route.at(s), radius = this.radius
    const keep = new Set(['buildings'])
    for (let i=Math.floor((p.x-radius)/size); i<=Math.floor((p.x+radius)/size); i++)
      for (let j=Math.floor((p.z-radius)/size); j<=Math.floor((p.z+radius)/size); j++) {
        const x=i*size,z=j*size
        const d = Math.hypot(p.x-clamp(p.x,x,x+size),p.z-clamp(p.z,z,z+size))
        if (d>radius) continue
        const step = d<100 ? 2 : d<300 ? 10 : 20
        const key = [i,j,step].join(',')
        keep.add(key)
        if (!this.chunks.has(key)) this.add(key,tile(this.route.ground,x,z,step),'ground')
      }
    for (let a=Math.max(0,Math.floor((s-radius)/size)*size); a<Math.min(this.route.length,s+radius); a+=size) {
      const end = Math.min(a+size,this.route.length)
      keep.add(a)
      if (!this.chunks.has(a)) {
        this.add(a,this.road(a,end),'asphalt')
        const race = raceFurniture(this.route,a,end)
        if (race) {
          this.add('race'+a,race.geometry(),'race')
          this.chunks.get('race'+a).userData.gates = race.gates
        }
      }
      const event = this.chunks.get('race'+a)
      if (event) {
        keep.add('race'+a)
        event.castShadow = Math.abs(a+size/2-s) < 154
        // Ne charger le public qu'à proximité. Un changement de qualité
        // renouvelle ce lot sans reconstruire la chaussée ni le portique.
        if (Math.abs(a+size/2-s) < 240) {
          const key = 'fans'+a+this.high
          keep.add(key)
          if (!this.chunks.has(key)) {
            const crowd = new Batch()
            const wave = crowdSector({route:this.route,high:this.high,crowd,gates:event.userData.gates,onlyGates:true})
            const g = crowd.geometry()
            g.setAttribute('wave', new Float32BufferAttribute(wave,4))
            this.add(key,g,'crowd')
          }
          const fans = this.chunks.get(key)
          fans.castShadow = event.castShadow
          fans.geometry.setDrawRange(0,fans.geometry.userData.ranges[event.castShadow ? 1 : 0])
        }
      }
      if (Math.abs(a+size/2-s)>radius*.35+size/2) continue
      const key = 'decor'+a
      const range = a>s ? a-s : s>end ? s-end : 0
      if (range < 106) {
        const vergeKey = 'verge'+a+this.high
        keep.add(vergeKey)
        if (!this.chunks.has(vergeKey)) this.add(vergeKey,verge(this.route,a,end,this.high),'nature')
        const g = this.chunks.get(vergeKey).geometry
        g.setDrawRange(0, g.userData.ranges[range < 53 ? 2 : 1])
      }
      const road = this.chunks.get(a)
      if (!road.types || road.types.some(type=>!this.chunks.has(key+type))) road.types = this.populate(key,a,end)
      for (const type of road.types) {
        keep.add(key+type)
        const mesh = this.chunks.get(key+type)
        const near = Math.abs(a+size/2-s) < 125
        mesh.castShadow = near
        if (type === 'pine') {
          const geometry = near ? this.shapes.pine : this.shapes.distantPine
          if (geometry !== mesh.geometry) {
            mesh.geometry = geometry
            mesh.computeBoundingSphere()
            mesh.boundingSphere.radius += windMargin
          }
        }
      }
    }
    for (const key of this.chunks.keys()) if (!keep.has(key)) this.remove(key)
  }

  dispose() {
    for (const key of this.chunks.keys()) this.remove(key)
    for (const g of Object.values(this.shapes)) g.dispose()
    this.materials.ground.userData.scree.dispose()
    for (const m of Object.values(this.materials)) { m.map?.dispose(); m.dispose() }
  }
}
