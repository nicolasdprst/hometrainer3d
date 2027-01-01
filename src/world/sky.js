import { mountain, regions } from './palettes.js'
import {
  BackSide, CanvasTexture, Color, DirectionalLight, FogExp2, HemisphereLight,
  Mesh, PlaneGeometry, RepeatWrapping, ShaderMaterial,
  SphereGeometry, SRGBColorSpace, Vector3,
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
  // Les poids sont constants pour les 589 824 texels du bruit partagé.
  const weights = grids.map((_, i) => .51 ** i)
  const puffWeights = puffs.map((_, i) => 2 * .56 ** i)
  const wispWeights = wisps.map((_, i) => .55 ** i)
  const texture = paintedTexture(1536, 384, (ctx, w, h) => {
    const image = ctx.createImageData(w, h)
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const u = x / w, v = y / h
        let n = 0
        for (let i = 0; i < grids.length; i++) n += grids[i](u, v) * weights[i]
        const j = (y * w + x) * 4
        image.data[j] = clamp((n - 0.79) * 1.65, 0, 1) * 255
        const bent = v + bend(u, v) * .22
        let puff = 0, wisp = 0
        for (let i = 0; i < 3; i++) {
          puff += Math.abs(puffs[i](u, v) - .5) * puffWeights[i]
          wisp += wisps[i](u, bent) * wispWeights[i]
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

// Quatre chaînes à l'horizon. Les arêtes relient des lignes brisées de
// densités différentes pour former des pans de roche et des langues de
// neige. Ces facettes sont peintes une fois, hors de la boucle de rendu.
function alps() {
  const rand = randomSeed(14992)
  return paintedTexture(4096, 640, (ctx, w, h) => {
    ctx.lineJoin = 'round'
    ctx.lineWidth = 1.25
    function polygon(points, color) {
      ctx.fillStyle = ctx.strokeStyle = color
      ctx.beginPath()
      for (const p of points) ctx.lineTo(p.x, p.y)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
    }
    for (let layer = 0; layer < mountain.bands.length; layer++) {
      const [shadow, light, blue, snow] = mountain.bands[layer].map(x => new Color(x))
      const base = [343, 396, 453, 535][layer]
      const count = [17, 12, 9, 7][layer], step = w / count
      const snowline = [284, 277, 238, 0][layer]
      const wash = new Color()
      // Chaque sommet, chaque col et son contrefort sont partagés
      // par les deux versants. La première et la dernière coupe coïncident.
      function spur(x, y, dx) {
        const foot = base + 83 + rand()*55
        return [{x, y}, ...[.28, .61, 1].map(t => ({
          x: x + dx*t + (dx ? (rand()-.5)*step*.09 : 0),
          y: mix(y, foot, t) + 22*(rand()-.5),
        }))]
      }
      const first = spur(0, base, 0)
      let left = first
      function flank(a, b, side) {
        const facing = side * (.25 + .16*rand())
        const lit = clamp(.47 + facing, .05, .95)
        const tone = t => wash.copy(shadow).lerp(light,t).getStyle()
        const floor = p => ({ x: p.at(-1).x, y: h + 1 })
        function facet(p, q, r) {
          const slope = (p.y-q.y) / Math.max(12, q.x-p.x)
          const strength = clamp(lit + .19*slope - .11*side + .22*(rand()-.5), 0, 1)
          const y = (p.y+q.y+r.y)/3
          const x = (p.x+q.x+r.x)/3
          const cap = snowline + 15*Math.sin(TAU*23*x/w) + 28*(rand()-.5)
          const white = y < cap || Math.min(p.y,q.y,r.y) < cap-73
          const color = white ? wash.copy(blue).lerp(snow,strength).getStyle() : tone(strength)
          polygon([p,q,r], color)
        }
        let prev
        for (let row = 0; row < a.length; row++) {
          const start = a[row], end = b[row]
          const n = Math.max(2, Math.round((end.x-start.x) / [14, 26, 48, 85][row]))
          const line = [start]
          for (let i=1; i<n; i++) {
            const t = (i + .6*(rand()-.5)) / n
            line.push({
              x: mix(start.x, end.x, t),
              y: mix(start.y, end.y, t) + (rand()-.5)*(row ? 43 : 32),
            })
          }
          line.push(end)
          if (!prev) {
            polygon([...a, floor(a), floor(b), ...b.slice().reverse(), ...line.slice(1,-1).reverse()], tone(lit))
          } else {
            let i = 0, j = 0
            while (i+1 < prev.length || j+1 < line.length) {
              if (j === n || (i+1 < prev.length && (i+.5)/(prev.length-1) < (j+.5)/n)) {
                facet(prev[i], prev[i+1], line[j])
                i++
              } else {
                facet(line[j], line[j+1], prev[i])
                j++
              }
            }
          }
          prev = line
        }
      }
      for (let i = 0; i < count; i++) {
        const peak = spur(step*(i+.28+.44*rand()), base - 71 - (157-15*layer)*rand(),
          step * (rand() < .5 ? -.2 : .2))
        const next = i === count-1 ? first.map(p => ({x: w, y: p.y}))
          : spur(step*(i+1), base-47*rand(), step*(rand()-.5)*.23)
        flank(left, peak, 1)
        flank(peak, next, -1)
        left = next
      }
    }
  })
}

function horizonTexture(biome) {
  if (biome === 'alpine') return alps()
  const { ridges, valleys } = regions[biome] ?? regions.riviera
  const rand = randomSeed(29844)
  return paintedTexture(4096, 400, (ctx, w, h) => {
    for (let layer = 0; layer < 4; layer++) {
      const field = [5, 10, 23, 50, 100, 210, 390, 870].map(k => noiseGrid(k, 1, rand))
      const height = [0.84, 0.60, 0.39, 0.23][layer]
      const grad = ctx.createLinearGradient(0, 0, 0, h)
      grad.addColorStop(1-height, ridges[layer])
      grad.addColorStop(1, valleys[layer])
      ctx.fillStyle = grad
      ctx.beginPath()
      ctx.moveTo(0, h)
      for (let x = 0; x <= w; x++) {
        const u = x / w
        let n = 0
        for (let i = 0; i < field.length; i++) n += (field[i](u, 0) - 0.42) * 0.64 ** i
        // Éviter les sommets tronqués par une saturation dure.
        n = .52 + .42 * Math.tanh(1.37*n) + .065 * Math.sin(TAU*(u*15 + layer))
        const sea = biome === 'riviera' ? 1 - .86 * Math.max(0, Math.sin(u * TAU + .63)) ** 4 : 1
        ctx.lineTo(x, h * (1 - n * height * sea))
      }
      ctx.lineTo(w, h)
      ctx.fill()
    }
  })
}

// Panoramas partagés par le ciel et son reflet. Choisir la coordonnée
// continue sur le bloc de pixels utilisé pour déterminer le mipmap.
const panorama = `
  uniform sampler2D peaks;
  uniform vec3 uRock, uWaterline;
  float longitude(vec3 d) {
    float u1 = atan(d.z,d.x) / 6.2831853 + .5;
    float u2 = fract(u1 + .5) - .5;
    return fwidth(u1) <= fwidth(u2) + 1e-5 ? u1 : u2;
  }
  vec4 relief(float u, float v) {
    vec4 c = texture2D(peaks, vec2(u, max(0., v)));
    c.rgb = sRGBTransferOETF(vec4(c.rgb / max(.001, c.a), 1.)).rgb * uRock;
    return c;
  }
`

function skyDome(u, alpine, ventoux) {
  const material = new ShaderMaterial({
    side: BackSide, depthWrite: false, depthTest: true,
    uniforms: { ...u, alpine: { value: alpine }, ventoux: { value: ventoux } },
    vertexShader: `
      varying vec3 direction;
      void main() {
        direction = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
        gl_Position.z = .999998 * gl_Position.w;
      }
    `,
    fragmentShader: panorama + `
      varying vec3 direction;
      uniform sampler2D uNoise;
      uniform bool alpine, ventoux;
      uniform float uClock, uOvercast, uNight, uHaze, uDetail;
      uniform vec3 uSun, uSkyLow, uSkyHigh, uSkyTop, uMist, uCloudColor, uHalo;

      void main() {
        vec3 d = normalize(direction);
        float h = max(0., d.y);
        float u = longitude(d);
        float v = asin(h) * .63662;
        vec3 sky = mix(uSkyLow,uSkyHigh,smoothstep(-.032,.37,h));
        sky = mix(sky,uSkyTop,smoothstep(.22,.85,h));
        float a = max(dot(d,uSun),0.);
        float clear = 1.-smoothstep(.16,.91,uOvercast);
        float glow = pow(a,9.) * clear;
        sky = mix(sky, uHalo, glow * mix(.40,.1,uNight));
        if(uNight>.01) {
          vec2 pos = vec2(u*800.,v*405.);
          float seed = fract(sin(dot(floor(mod(pos,800.)),vec2(67.23,153.51))) * 917.19);
          float star = 1.-smoothstep(.0,.22,length(fract(pos)-.5));
          sky += smoothstep(.3,1.,uNight)*step(.978,seed)*star*smoothstep(.035,.19,h)*.79;
        }
        float dusk = (1.-smoothstep(.08,.45,uSun.y)) * (1.-uNight) * (1.-.75*uOvercast);
        // Côté soleil : horizon doré. À l'opposé : bande rosée (ceinture de Vénus).
        float facing = dot(normalize(d.xz+1e-4), normalize(uSun.xz+1e-4))*.5+.5;
        float low = 1.-smoothstep(.0,.3,h);
        sky = mix(sky,vec3(1.,.674,.41),dusk*low*pow(facing,4.)*.52);
        sky = mix(sky, vec3(.66,.52,.68), dusk*(1.-facing)*.3*smoothstep(.02,.1,h)*low);

        vec2 st = vec2(u + uClock * .00029, pow(v,.69) + .21);
        vec4 base = texture2D(uNoise, st);
        // Second échantillon décalé vers le soleil : faces éclairées et ombrées.
        // La composante tangentielle est continue à l'opposé du soleil.
        vec2 toSun = vec2(dot(d.xz,vec2(uSun.z,-uSun.x)), uSun.y-h+.12);
        vec2 offset = toSun * inversesqrt(.015 + dot(toSun,toSun));
        vec4 lit = texture2D(uNoise, st + offset*vec2(.0045,.02));

        // Cirrus en altitude, visibles surtout par ciel dégagé.
        float cirrus = lit.b * smoothstep(.1,.3,h) * (1.-smoothstep(.6,.95,h)) * (1.-uOvercast);
        vec3 highCloud = mix(uCloudColor, uHalo, dusk*.6);
        sky = mix(sky, highCloud, cirrus*mix(.24,.08,uNight));

        // Contours bourgeonnants : le détail ronge les bords, pas le cœur.
        float cover = base.r + .4*uOvercast;
        float shape = cover + (base.g-.42)*.22*(1.-smoothstep(.58,.8,cover));
        float density = smoothstep(.51,.605,shape);
        float shade = clamp((base.r - lit.r)*2.6 + (base.g - lit.g)*.35 + .55, 0., 1.);
        vec3 shadowed = mix(uSkyLow*vec3(.76,.81,.94), uSkyHigh, .27);
        vec3 bright = mix(uCloudColor, uHalo, dusk*facing*.55);
        // Deux masses de lumière et une arête fine pour les cumulus.
        float sculpt = .64*smoothstep(.22,.57,shade) + .36*smoothstep(.64,.83,shade);
        vec3 cloud = mix(shadowed, bright, mix(shade,sculpt,.72));
        if (uDetail > .5) {
          float upper = texture2D(uNoise, st + vec2(.0,.035)).r;
          cloud = mix(cloud,bright,.39*smoothstep(.08,.46,base.r-upper));
        }
        cloud *= 1. - .085*smoothstep(.65,.95,shape);
        // Liseré lumineux des bords minces face au soleil.
        cloud = mix(cloud, uHalo, glow * (1.-density) * mix(.65,.2,uNight));
        cloud *= 1.-uOvercast*(.36-.36*base.r);
        float fade = smoothstep(.022,.115,h)*(1.-smoothstep(.73,1.,h));
        sky = mix(sky, cloud, fade*(.94*density + .055*base.r));
        // Diffusion analytique autour du disque. Le noyau large et la
        // couronne serrée restent sous le blanc du disque même au couchant.
        float radius = 1. - a;
        // Un disque circulaire également en bord d'écran grand-angle.
        vec3 eye = mat3(viewMatrix)*d, sun = mat3(viewMatrix)*uSun;
        float r = length(eye.xy*sun.z - sun.xy*eye.z) / max(.001,eye.z*sun.z);
        float aa = max(.0001,fwidth(r)*.55);
        float disc = step(.95,a)*(1.-smoothstep(.032-aa,.032+aa,r));
        float bloom = .43*exp(-radius*38.) + (.30+.14*uDetail)*exp(-radius*500.);
        vec3 core = mix(vec3(1.,.992,.903),vec3(.86,.92,1.),uNight);
        sky = mix(sky, mix(uHalo,core,.63), clear * bloom * (1.-.68*uNight));
        sky += vec3(.061,.041,.016)*glow*(1.-uNight)*exp(-radius*17.);
        sky = mix(sky,core,disc*clear);
        // Les crêtes du Ventoux révèlent les vallées sous la ligne d'horizon.
        float basin = ventoux ? smoothstep(350.,1450.,cameraPosition.y) : 0.;
        float my = alpine ? (d.y+.27)/.78 : (d.y + .176*basin) * mix(3.125,2.4,basin);
        // Le bord haut de la texture est transparent. Garder la lecture
        // hors d'un branchement variable pour des dérivées de mipmap valides
        // sur les pixels qui chevauchent la limite du panorama.
        vec4 mountain = relief(u,my);
        vec3 farColor = mix(mountain.rgb,uHalo,.18*glow*(1.-uNight));
        float valleyMist = .36*(1.-smoothstep(-.012,.084,d.y));
        farColor = mix(farColor,uMist,min(1.,uHaze+.09+valleyMist));
        if (ventoux) {
          vec4 ridge = relief(u+.367, (d.y+.49)*1.61);
          vec3 valley = mix(ridge.rgb*vec3(.63,.86,.87),uMist,.24+.67*uHaze);
          float depth = smoothstep(.005,.235,-d.y);
          farColor = mix(farColor,valley,basin*ridge.a*depth);
        } else if (!alpine) farColor = mix(uWaterline,farColor,smoothstep(.0,.022,h));
        sky = mix(sky,farColor,mountain.a);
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
    uniforms: { ...uniforms },
    vertexShader: `
      varying vec3 pos;
      void main() {
        pos = (modelMatrix * vec4(position, 1.)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(pos,1.);
      }`,
    fragmentShader: panorama + `
      varying vec3 pos;
      uniform sampler2D uNoise, uShore;
      uniform float uClock, uNight, uOvercast, uHaze, uDetail, uShoreSpan;
      uniform vec3 uSun, uWater, uLagoon, uHalo, uMist, uSkyLow;
      void main() {
        vec3 d = pos - cameraPosition;
        float dist = length(d);
        vec3 ray = d / dist;
        vec2 st = pos.xz;
        float shore = texture2D(uShore,.5 + st/uShoreSpan).r;
        vec2 p = mat2(.8,.6,-.6,.8)*st;
        float n = texture2D(uNoise,p*vec2(.021,.164) + vec2(.004,.024)*uClock).r;
        float m = texture2D(uNoise,st*vec2(.017,.116) - vec2(.006,.016)*uClock).r;
        float crest = .61*n + .39*m;
        float shallow = smoothstep(.04,.93,shore + .12*(m-.5));
        vec3 color = mix(uWater,uLagoon,shallow);
        float fresnel = pow(1.-clamp(-ray.y,0.,1.),4.);
        color = mix(color,uSkyLow,(.125+.24*uOvercast)*fresnel);
        color += (crest-.45)*mix(.14,.032,uNight);
        float sunPath = pow(max(0.,dot(normalize(d.xz), normalize(uSun.xz))), 24.);
        float glint = sunPath*(1.-smoothstep(.04,.48,abs(-ray.y-uSun.y)));
        float daylight = (1.-.88*uNight)*(1.-uOvercast);
        float reflection = (.08*sunPath+.26*glint)*daylight;
        color = mix(color,uHalo,reflection);
        float spark = smoothstep(.81-.26*glint,.94-.26*glint,crest);
        float near = 1.-smoothstep(80.,290.,dist);
        vec3 pearl = mix(uHalo,vec3(1.),.73);
        color = mix(color,pearl,spark*daylight*(.32+.65*glint)*near);
        if (uDetail > .5) {
          float ripple = texture2D(uNoise, p*vec2(.028,.24) + vec2(.009,-.018)*uClock).r;
          // Reprendre les couleurs des crêtes opposées sous les vaguelettes.
          float y = -ray.y*3.125 + .14*(ripple-.5) + .05*(n-.5);
          vec4 mirrored = relief(longitude(ray),y);
          color = mix(color, mirrored.rgb, mirrored.a*fresnel*(1.-uHaze)*.31);
          float foam = smoothstep(.927,.99,shore + .12*(ripple-.46));
          color = mix(color,pearl,foam*(.14+.49*crest)*(1.-uNight));
          float glitter = smoothstep(.62,.85,.58*ripple+.42*crest);
          color = mix(color,pearl,near*daylight*(.28+.67*sunPath)*glitter);
          color = mix(color,pearl,reflection*near*smoothstep(.40,.81,crest+.09*ripple)*.65);
        }
        color = mix(color, uWaterline,smoothstep(58.,mix(760.,128.,uHaze),dist));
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
    this.uniforms = atmosphereUniforms(this.clouds, biome, quality === 'high')
    this.horizon = horizonTexture(biome)
    this.uniforms.peaks = { value: this.horizon }
    this.sky = skyDome(this.uniforms, biome === 'alpine', biome === 'mont-ventoux-bedoin')
    this.sea = seaSurface(this.uniforms)
    this.fall = precipitation(this.uniforms)
    this.shadowRight = new Vector3()
    this.shadowUp = new Vector3()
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
    this.uniforms.uDetail.value = Number(this.high)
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
    this.sea.position.x = camera.position.x
    this.sea.position.z = camera.position.z
    this.uniforms.uClock.value = time
    this.uniforms.uObserver.value.copy(camera.position)
    // Centrer les texels dans le plan orthogonal au soleil. La translation
    // de la caméra ne fait plus ramper les ombres sur les lignes blanches.
    const dir = this.uniforms.uSun.value
    const { shadow } = this.sun
    const step = 2 * shadow.camera.right / shadow.mapSize.x
    const right = this.shadowRight.set(dir.z, 0, -dir.x).normalize()
    const up = this.shadowUp.crossVectors(dir, right)
    const center = this.sun.target.position.copy(target)
    const x = center.dot(right), y = center.dot(up)
    center.addScaledVector(right, Math.round(x / step) * step - x)
      .addScaledVector(up, Math.round(y / step) * step - y)
    this.sun.position.copy(center).addScaledVector(dir, 65)
  }

  dispose() {
    this.sun.shadow.dispose()
    this.clouds.dispose()
    this.horizon.dispose()
    this.sea.material.uniforms.uShore?.value.dispose()
    for (const mesh of [this.sky, this.sea, this.fall]) {
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
  }
}
