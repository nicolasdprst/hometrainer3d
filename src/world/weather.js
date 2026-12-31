import {
  Color, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial,
  Vector2, Vector3,
} from 'three'
import { mix, randomSeed, TAU } from '../math.js'

const times = {
  day: {
    light: 0xffecd4, ambient: 0xe1efff, ground: 0xcdc0b9,
    direct: 3.03, indirect: 1.48, fog: 0xb5cfea,
    low: 0xd3e9f6, high: 0x238bdf, top: 0x183f9e, cloud: 0xfff9ed,
    peaks: 0xffffff, water: 0x087db5, halo: 0xffdd9b,
  },
  dawn: {
    light: 0xffcc98, ambient: 0xb2c5ef, ground: 0xcaa7aa,
    direct: 3.36, indirect: 1.83, fog: 0xd4c4d2,
    low: 0xffdbc3, high: 0x809ed9, top: 0x5266ae, cloud: 0xffd5cd,
    peaks: 0xdac6ed, water: 0x476c9c, halo: 0xffb266,
  },
  dusk: {
    light: 0xffaa66, ambient: 0xc1b8ed, ground: 0xe2a792,
    direct: 3.94, indirect: 1.39, fog: 0xecad91,
    low: 0xffb066, high: 0x966f99, top: 0x343b78, cloud: 0xffac7c,
    peaks: 0xffb09c, water: 0x5d5a91, halo: 0xff8a4c,
  },
  night: {
    light: 0x91bbff, ambient: 0x97aff4, ground: 0x766c9d,
    direct: 0.96, indirect: 0.67, fog: 0x273b62,
    low: 0x3c5781, high: 0x0d1d46, top: 0x060b21, cloud: 0x4a5f83,
    peaks: 0x3a537d, water: 0x102040, halo: 0x648bcc,
  },
}

// Palettes en espace linéaire pour les éclairages et en sRGB pour le ciel.
// Les conversions sont faites une seule fois.
const linear = new Map(), display = new Map()
function palette(value, encoded = false) {
  const map = encoded ? display : linear
  if (!map.has(value)) {
    const color = new Color(value)
    map.set(value, encoded ? color.convertLinearToSRGB() : color)
  }
  return map.get(value)
}

const param = value => ({ value })

export function atmosphereUniforms(clouds) {
  return {
    uSkyLow: param(new Color()), uSkyHigh: param(new Color()), uSkyTop: param(new Color()),
    uMist: param(new Color()), uCloudColor: param(new Color()), uRock: param(new Color()),
    uWater: param(new Color()), uHalo: param(new Color()), uSun: param(new Vector3()),
    uClock: param(0), uOvercast: param(0), uNight: param(0), uRain: param(0),
    uSnow: param(0), uHaze: param(0), uNoise: param(clouds), uPixel: param(new Vector2()),
  }
}

export function applyWeather(atmosphere, sky) {
  const { biome, uniforms: u, ambient, sun, scene, high } = atmosphere
  const { hour, light, night, day, cover, direct, bounce, density, haze, rain, snow } = sky
  const a = times[light.from], b = times[light.to]
  const forest = biome === 'forest', alpine = biome === 'alpine'
  const color = (target, key, encoded = false) =>
    target.copy(palette(a[key], encoded)).lerp(palette(b[key], encoded), light.t)
  const scalar = key => mix(a[key], b[key], light.t)
  color(sun.color, 'light')
  if (forest || alpine) sun.color.lerp(palette(forest ? 0xffda98 : 0xfff4e3), day)
  sun.color.lerp(palette(0xe1ebff), cover * .78 * (1 - night))
  sun.intensity = scalar('direct') * direct * (forest ? 1.16 : 1)
  color(ambient.color, 'ambient').lerp(palette(0xd4e5f7), cover * .58 * (1 - night))
  color(ambient.groundColor, 'ground')
  ambient.intensity = scalar('indirect') * bounce * (forest ? 1.11 : 1)
  if (biome === 'riviera') {
    const clear = day * (1 - cover)
    sun.color.lerp(palette(0xffe6c6), .28 * clear)
    sun.intensity *= 1 + .11 * clear
    ambient.color.lerp(palette(0xc5deff), .42 * clear)
    ambient.groundColor.lerp(palette(0xd0ab83), .38 * clear)
    ambient.intensity *= 1 + .1 * clear
  }
  // Trajectoire continue au passage de minuit. Les astres rasent
  // l'horizon matin et soir, les ombres s'allongent progressivement.
  const azimuth = TAU * (hour - 18.5) / 24 - .34
  const elevation = .148 + .84 * Math.sin(TAU * (hour - 6.15) / 24) ** 2
  u.uSun.value.set(Math.sin(azimuth), elevation, -Math.cos(azimuth)).normalize()
  u.uOvercast.value = cover
  u.uNight.value = night
  u.uRain.value = rain
  u.uSnow.value = snow
  u.uHaze.value = haze
  const { fog, skyTint } = atmosphere
  fog.copy(palette(0xd6e0e6)).lerp(palette(0xc7d6e5), snow)
    .lerp(palette(0x8c9fad), rain).lerp(palette(0x2a3956), night)
  color(scene.fog.color, 'fog')
  if (biome === 'riviera') scene.fog.color.lerp(palette(0xacc9dc), .37 * day)
  if (forest) scene.fog.color.lerp(palette(0xf3dbb6), day)
  scene.fog.color.lerp(fog, Math.max(haze * .91, cover))
  scene.fog.density = Math.max(density, (forest ? .008 : .0043) * (high ? 1 : 1.41))
  u.uMist.value.copy(scene.fog.color).convertLinearToSRGB()
  fog.convertLinearToSRGB()
  skyTint.copy(palette(0xb4c9d7, true)).lerp(palette(0x738da3, true), rain)
    .lerp(palette(0x283450, true), night)
  color(u.uSkyLow.value, 'low', true).lerp(fog, cover)
  color(u.uSkyHigh.value, 'high', true).lerp(skyTint, cover)
  color(u.uSkyTop.value, 'top', true).lerp(skyTint, cover * .79)
  color(u.uCloudColor.value, 'cloud', true).lerp(fog, cover * .76)
  color(u.uWater.value, 'water', true)
  if (forest) u.uWater.value.lerp(palette(0x327678, true), day)
  u.uWater.value.lerp(palette(0x52798c, true), cover * (1 - night)).lerp(palette(0x162338, true), cover * night)
  color(u.uHalo.value, 'halo', true)
  color(u.uRock.value, 'peaks', true)
  atmosphere.fall.visible = rain + snow > .005
  sun.shadow.radius = 1.12 + .66 * Math.max(cover, night)
}

// Un seul dessin instancié. La particule tombe en coordonnées monde, avec
// rebouclage dans une boîte autour de la caméra. Aucune mise à jour CPU par flocon.
export function precipitation(uniforms) {
  const random = randomSeed(22043)
  const geometry = new InstancedBufferGeometry().copy(new PlaneGeometry(1, 1))
  const seeds = Float32Array.from({ length: 4200 * 4 }, () => random())
  geometry.setAttribute('seed', new InstancedBufferAttribute(seeds, 4))
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms,
    vertexShader: `
      attribute vec4 seed;
      uniform float uClock, uSnow, uRain;
      varying vec2 local;
      varying float strength;
      void main() {
        // Une graine conserve sa trajectoire pendant tout le passage du
        // front. L'intensité module sa visibilité et jamais sa position.
        float snow = step(.5, seed.w);
        vec3 span = vec3(32.,16.,32.);
        vec3 velocity = mix(vec3(1.7,-13.7,.35),vec3(.55,-1.34,.33),snow);
        float t = uClock * (.83 + seed.w * .41);
        vec3 center = seed.xyz * span + velocity*t;
        center.x += snow * .63 * sin(t*1.95 + 6.28*seed.y);
        vec3 delta = mod(center-cameraPosition + .5*span, span) - .5*span;
        vec3 pos = mat3(viewMatrix)*delta;
        float z = -pos.z;
        strength = smoothstep(1.35,3.8,z)*(1.-smoothstep(10.,15.4,z)) * (.44+.56*seed.x) * mix(uRain, uSnow, snow);
        vec2 size = mix(vec2(.016,.256),vec2(.046),snow) * (.79 + seed.x * .58);
        pos.xy += position.xy * size;
        pos.x += position.y * (1.-snow) * .029;
        local = uv * 2. - 1.;
        gl_Position = projectionMatrix*vec4(pos,1.);
      }
    `,
    fragmentShader: `
      uniform float uSnow, uNight;
      varying vec2 local;
      varying float strength;
      void main() {
        float a = 1.-smoothstep(.0,1.,dot(local,local));
        gl_FragColor = vec4(vec3(.91,.964,1.), a * strength * mix(.64, .97, uSnow) * (1.-.34*uNight));
      }
    `,
  })
  const mesh = new Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.renderOrder = 30
  return mesh
}
