import {
  BackSide, CanvasTexture, Color, DirectionalLight, FogExp2, HemisphereLight,
  Mesh, PlaneGeometry, RepeatWrapping, ShaderMaterial,
  SphereGeometry, SRGBColorSpace,
} from 'three'
import { clamp, mix, randomSeed, TAU } from '../math.js'

import { applyWeather, atmosphereUniforms, precipitation } from './weather.js'

export function paintedTexture(w, h, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d'), w, h)
  const texture = new CanvasTexture(canvas)
  texture.wrapS = RepeatWrapping
  texture.colorSpace = SRGBColorSpace
  return texture
}

function noiseGrid(width, height, random) {
  const grid = Float32Array.from({ length: width * height }, () => random())
  return (u, v) => {
    const x = u * width, y = v * height
    const ix = Math.floor(x), iy = Math.floor(y)
    let dx = x - ix, dy = y - iy
    dx = dx * dx * (3 - 2 * dx)
    dy = dy * dy * (3 - 2 * dy)
    const a = iy % height * width, b = (iy + 1) % height * width
    const left = ix % width, right = (ix + 1) % width
    return mix(mix(grid[a + left], grid[a + right], dx), mix(grid[b + left], grid[b + right], dx), dy)
  }
}

function cloudTexture() {
  const rand = randomSeed(4235)
  const grids = [1, 2, 4, 8, 16, 32, 64].map(k => noiseGrid(13 * k, 6 * k, rand))
  // Grilles séparées : le canal rouge (formes, chaussée, pluie) reste identique.
  const puffs = [8, 16, 32].map(k => noiseGrid(13 * k, 6 * k, rand))
  const wisps = [1, 2, 4].map(k => noiseGrid(9 * k, 34 * k, rand))
  const bend = noiseGrid(17, 9, rand)
  const texture = paintedTexture(1536, 384, (ctx, w, h) => {
    const image = ctx.createImageData(w, h)
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const u = x / w, v = y / h
        let n = 0
        for (let i = 0; i < grids.length; i++) n += grids[i](u, v) * 0.51 ** i
        const j = (y * w + x) * 4
        image.data[j] = clamp((n - 0.79) * 1.65, 0, 1) * 255
        let puff = 0, wisp = 0
        for (let i = 0; i < 3; i++) {
          puff += Math.abs(puffs[i](u, v) - 0.5) * 2 * 0.56 ** i
          wisp += wisps[i](u, v + bend(u, v) * 0.22) * 0.55 ** i
        }
        image.data[j + 1] = clamp(puff * 0.9, 0, 1) * 255
        image.data[j + 2] = clamp((wisp / 1.85 - 0.48) * 3.2, 0, 1) * 255
        image.data[j + 3] = 255
      }
    }
    ctx.putImageData(image, 0, 0)
  })
  texture.colorSpace = ''
  texture.wrapT = RepeatWrapping
  return texture
}

// Silhouette panoramique de quatre chaînes à différentes distances.
// La subdivision des crêtes et la couleur des versants sont calculées
// une seule fois à la création du ciel.
function alps() {
  const rand = randomSeed(14992)
  return paintedTexture(4096, 640, (ctx, w, h) => {
    const bands = [
      ['#96adc8', '#c4d2e0', '#cbdaec', '#fffdf8'],
      ['#627e9e', '#abaeb4', '#98b4d2', '#fdfbf4'],
      ['#41647c', '#919293', '#82a5bd', '#d2e0eb'],
      ['#2e555d', '#6c8675', '#637e84', '#a8b7b7'],
    ]
    const polygon = (a, b, c, d, fill) => {
      ctx.fillStyle = fill
      ctx.beginPath()
      ctx.moveTo(a.x, a.y)
      ctx.lineTo(b.x, b.y)
      ctx.lineTo(c.x, c.y)
      ctx.lineTo(d.x, d.y)
      ctx.fill()
    }
    for (let layer = 0; layer < bands.length; layer++) {
      const [shadow, light, blue, snow] = bands[layer].map(x => new Color(x))
      const valleys = [306, 366, 434, 559]
      const base = valleys[layer]
      const points = []
      const split = (a, b) => {
        if (b.x - a.x < 9) { points.push(a); return }
        const t = .38 + .24 * rand()
        const middle = {
          x: mix(a.x, b.x, t),
          y: mix(a.y, b.y, t) + (rand() - .5) * (b.x - a.x) * (.5 - .07 * layer),
        }
        split(a, middle)
        split(middle, b)
      }
      const n = [19, 13, 10, 9][layer]
      let valley = { x: 0, y: base }
      for (let i = 0; i < n; i++) {
        const peak = { x: (i + .24 + rand() * .52) * w / n, y: base - 64 - rand() * 121 }
        const next = { x: (i + 1) * w / n, y: i + 1 === n ? base : base - 55 * rand() }
        split(valley, peak)
        split(peak, next)
        valley = next
      }
      points.push(valley)
      const rows = 18
      ctx.beginPath()
      ctx.moveTo(0, h)
      for (const p of points) ctx.lineTo(p.x, p.y)
      ctx.lineTo(w, h)
      ctx.fillStyle = shadow.clone().lerp(light, .4).getStyle()
      ctx.fill()
      let prev = points
      for (let row = 1; row <= rows; row++) {
        const k = row / rows
        const current = []
        for (let i = 0; i < points.length; i++) {
          const peak = points[i]
          const u = peak.x * TAU / w
          const waviness = Math.sin(k * Math.PI)
          const offset = (Math.sin(7 * u) * 29 + Math.sin(24 * u) * 15) * waviness
          const p = {
            x: peak.x + offset,
            y: mix(peak.y, Math.max(h, base + 228), k) + waviness * (14 * Math.sin(52 * u + k * 7) + 10 * rand()),
          }
          current.push(p)
          if (i === 0) continue
          const left = current[i - 1]
          const distance = Math.min(points.length - 1, i + 3)
          const slope = (points[Math.max(0, i - 4)].y - points[distance].y) / 39
          const fine = (left.y - p.y) / Math.max(2, p.x - left.x)
          const lit = clamp(.45 + slope * .43 + fine * .24 + (rand() - .5) * .22, 0, 1)
          const snowline = base - 23 - 44 * layer + Math.sin(u * 29) * 12 - Math.abs(fine) * 13 + 19 * rand()
          const white = layer < 3 && (p.y + prev[i].y) * .5 < snowline
          const shade = white ? blue.clone().lerp(snow, lit) : shadow.clone().lerp(light, lit)
          polygon(prev[i - 1], prev[i], p, left, shade.getStyle())
        }
        prev = current
      }
    }
  })
}

function horizonTexture(alpine) {
  if (alpine) return alps()
  const rand = randomSeed(29844)
  return paintedTexture(4096, 400, (ctx, w, h) => {
    for (let layer = 0; layer < 4; layer++) {
      const field = [5, 10, 23, 50, 100, 210, 390, 870].map(k => noiseGrid(k, 1, rand))
      const colors = ['#9bb2d1', '#7b99bb', '#6087ad', '#497399']
      const height = [0.79, 0.58, 0.42, 0.26][layer]
      const grad = ctx.createLinearGradient(0, 0, 0, h)
      grad.addColorStop(0.13, colors[layer])
      grad.addColorStop(1, ['#c5d7e5', '#b0c9de', '#90b2d1', '#80a6c3'][layer])
      ctx.fillStyle = grad
      ctx.beginPath()
      ctx.moveTo(0, h)
      for (let x = 0; x <= w; x++) {
        const u = x / w
        let n = 0
        for (let i = 0; i < field.length; i++) n += (field[i](u, 0) - 0.42) * 0.64 ** i
        n = clamp(n + 0.45, 0.03, 1)
        const sea = 1 - 0.79 * Math.max(0, Math.sin(u * TAU + 0.63)) ** 4
        ctx.lineTo(x, h * (1 - n * height * sea))
      }
      ctx.lineTo(w, h)
      ctx.fill()
    }
  })
}

function skyDome(u, horizon, alpine) {
  const material = new ShaderMaterial({
    side: BackSide, depthWrite: false, depthTest: true,
    uniforms: { ...u, peaks: { value: horizon }, alpine: { value: alpine } },
    vertexShader: `
      varying vec3 direction;
      void main() {
        direction = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
        gl_Position.z = gl_Position.w;
      }
    `,
    fragmentShader: `
      varying vec3 direction;
      uniform sampler2D uNoise, peaks;
      uniform bool alpine;
      uniform float uClock, uOvercast, uNight, uHaze;
      uniform vec3 uSun, uSkyLow, uSkyHigh, uSkyTop, uMist, uCloudColor, uHalo, uRock;

      void main() {
        vec3 d = normalize(direction);
        float h = max(0., d.y);
        // Sans couture : on garde la coordonnée dont la dérivée ne saute pas.
        float u1 = atan(d.z,d.x) / 6.2831853 + .5, u2 = fract(u1 + .5) - .5;
        float u = fwidth(u1) <= fwidth(u2) + 1e-5 ? u1 : u2;
        float v = asin(h) * .63662;
        vec3 sky = mix(uSkyLow,uSkyHigh,smoothstep(.0,.42,h));
        sky = mix(sky,uSkyTop,smoothstep(.27,.93,h));
        float a = max(dot(d,uSun),0.);
        float glow = pow(a,9.) * (1.-.84*uOvercast);
        sky += uHalo*glow*mix(.24,.09,uNight);
        if(uNight>.01) {
          vec2 pos = vec2(u*800.,v*405.);
          float seed = fract(sin(dot(floor(pos),vec2(67.23,153.51))) * 917.19);
          float star = 1.-smoothstep(.0,.22,length(fract(pos)-.5));
          sky += smoothstep(.3,1.,uNight)*step(.978,seed)*star*smoothstep(.035,.19,h)*.79;
        }
        float dusk = (1.-smoothstep(.08,.45,uSun.y)) * (1.-uNight) * (1.-.75*uOvercast);
        // Côté soleil : horizon doré. À l'opposé : bande rosée (ceinture de Vénus).
        float facing = dot(normalize(d.xz+1e-4), normalize(uSun.xz+1e-4))*.5+.5;
        float low = 1.-smoothstep(.0,.3,h);
        sky += vec3(.16,.06,-.03)*dusk*low*pow(facing,4.);
        sky = mix(sky, vec3(.66,.52,.68), dusk*(1.-facing)*.3*smoothstep(.02,.1,h)*low);

        vec2 st = vec2(u + uClock * .00029, pow(v,.69) + .21);
        vec4 base = texture2D(uNoise, st);
        // Second échantillon décalé vers le soleil : faces éclairées et ombrées.
        float su = atan(uSun.z,uSun.x) / 6.2831853 + .5;
        vec2 toSun = vec2((fract(su-u+.5)-.5)*3., asin(clamp(uSun.y,0.,1.))*.63662 - v + .12);
        vec4 lit = texture2D(uNoise, st + normalize(toSun)*vec2(.0045,.02));

        // Cirrus en altitude, visibles surtout par ciel dégagé.
        float cirrus = lit.b * smoothstep(.1,.3,h) * (1.-smoothstep(.6,.95,h)) * (1.-uOvercast);
        vec3 highCloud = mix(uCloudColor, uHalo, dusk*.6);
        sky = mix(sky, highCloud, cirrus*mix(.24,.08,uNight));

        // Contours bourgeonnants : le détail ronge les bords, pas le cœur.
        float cover = base.r + .4*uOvercast;
        float shape = cover + (base.g-.42)*.22*(1.-smoothstep(.58,.8,cover));
        float density = smoothstep(.47,.66,shape);
        float shade = clamp((base.r - lit.r)*2.6 + (base.g - lit.g)*.35 + .55, 0., 1.);
        vec3 shadowed = mix(uSkyLow*.86, uSkyHigh, .3);
        vec3 bright = mix(uCloudColor, uHalo, dusk*facing*.55);
        vec3 cloud = mix(shadowed, bright, shade);
        cloud *= 1. - .16*smoothstep(.65,.95,shape);
        // Liseré lumineux des bords minces face au soleil.
        cloud += uHalo * pow(a,14.) * (1.-density) * (1.-uOvercast) * mix(.75,.2,uNight);
        cloud *= 1.-uOvercast*(.36-.36*base.r);
        float fade = smoothstep(.022,.115,h)*(1.-smoothstep(.73,1.,h));
        sky = mix(sky, cloud, fade*(.9*density + .14*base.r));
        sky += (uHalo*(.23*pow(a,48.)+.37*pow(a,620.)) + vec3(1.,.98,.93)*smoothstep(.99967,.99987,a))
          * (1.-smoothstep(.18,.91,uOvercast));
        float my = alpine ? (d.y+.27)/.78 : d.y*3.125;
        if (my < 1.) {
          vec4 mountain = texture2D(peaks, vec2(u,max(0.,my)));
          vec3 farColor = pow(mountain.rgb,vec3(.4545))*uRock;
          farColor = mix(farColor,uMist,clamp(uHaze+.13+.18*(1.-smoothstep(.0,.14,h)),.0,1.));
          sky = mix(sky,farColor,mountain.a);
        }
        sky = mix(sky,uMist,uHaze*(1.-smoothstep(.0,.29,h)));
        gl_FragColor = vec4(sky,1.);
      }
    `,
  })
  const mesh = new Mesh(new SphereGeometry(780, 48, 24), material)
  mesh.frustumCulled = false
  mesh.renderOrder = 20
  return mesh
}

function seaSurface(uniforms) {
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: `
      varying vec3 pos;
      void main() {
        pos = (modelMatrix * vec4(position, 1.)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(pos,1.);
      }`,
    fragmentShader: `
      varying vec3 pos;
      uniform sampler2D uNoise;
      uniform float uClock, uNight, uOvercast, uHaze;
      uniform vec3 uSun, uWater, uHalo, uMist;
      void main() {
        vec3 d = pos - cameraPosition;
        float dist = length(d);
        vec2 st = pos.xz;
        float n = texture2D(uNoise, st * vec2(.047,.23) + uClock * .009).r;
        float m = texture2D(uNoise, st.yx * vec2(.19,.035) - uClock * .013).r;
        float reflection = pow(max(0.,dot(normalize(d.xz), normalize(uSun.xz))), 12.);
        float grain = texture2D(uNoise, st * vec2(.15,.37) + vec2(.03,.015) * uClock).r;
        float crest = .43*n + .33*m + .24*grain;
        vec3 color = uWater + vec3(0.,.32,.11)*(1.-smoothstep(8.,85.,dist+24.*m))*(1.-uNight)*(1.-uOvercast);
        color += (crest - .39) * mix(.33,.061,uNight);
        color += uHalo*reflection*(1.-uOvercast)*(.12+.26*(1.-uSun.y));
        color += smoothstep(.73-.13*reflection,.79-.065*reflection,crest)*uHalo*(.46+.78*reflection)*(1.-uOvercast);
        color = mix(color, uMist,smoothstep(30.,mix(710.,128.,uHaze),dist));
        gl_FragColor = vec4(color,1.);
      }
    `,
  })
  const mesh = new Mesh(new PlaneGeometry(1600, 1600), material)
  mesh.renderOrder = 10
  mesh.rotation.x = -Math.PI * 0.5
  return mesh
}

export class Atmosphere {
  constructor(scene, quality, biome) {
    this.biome = biome
    this.scene = scene
    this.fog = new Color()
    this.skyTint = new Color()
    this.clouds = cloudTexture()
    this.uniforms = atmosphereUniforms(this.clouds)
    this.horizon = horizonTexture(biome === 'alpine')
    this.sky = skyDome(this.uniforms, this.horizon, biome === 'alpine')
    this.sea = seaSurface(this.uniforms)
    this.sea.visible = biome !== 'alpine'
    this.fall = precipitation(this.uniforms)
    this.sun = new DirectionalLight()
    this.ambient = new HemisphereLight()
    this.sun.castShadow = true
    const shadow = this.sun.shadow
    shadow.bias = -0.00022
    shadow.normalBias = 0.019
    Object.assign(shadow.camera, { near: 0.5, far: 145 })
    scene.add(this.sky, this.sea, this.sun, this.sun.target, this.ambient, this.fall)
    scene.background = new Color(0xc5deef)
    scene.fog = new FogExp2()
    this.quality(quality)
  }

  quality(quality) {
    this.high = quality === 'high'
    this.fall.geometry.instanceCount = this.high ? 4200 : 2400
    // Résolution stable même pendant une transition météo. La douceur des
    // ombres est ajustée par la couverture nuageuse sans réallouer la carte.
    const shadow = this.sun.shadow
    const size = this.high ? (this.biome === 'forest' ? 1536 : 1792) : 1024
    if (shadow.map && shadow.map.width !== size) {
      shadow.map.dispose()
      shadow.map = null
    }
    const r = this.high ? 22 : 18
    shadow.mapSize.set(size, size)
    Object.assign(shadow.camera, { left: -r, right: r, top: r, bottom: -r })
    shadow.camera.updateProjectionMatrix()
  }

  setSky(sky) { applyWeather(this, sky) }

  update(camera, target, time) {
    this.sky.position.copy(camera.position)
    this.sea.position.set(camera.position.x, this.biome === 'forest' ? 314.6 : 0, camera.position.z)
    this.uniforms.uClock.value = time
    this.sun.target.position.set(target.x, target.y, target.z)
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.uniforms.uSun.value, 65)
  }

  dispose() {
    this.sun.shadow.dispose()
    this.clouds.dispose()
    this.horizon.dispose()
    for (const mesh of [this.sky, this.sea, this.fall]) {
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
  }
}
