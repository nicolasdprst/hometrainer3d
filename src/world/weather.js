import {
  Color, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial,
  Vector2, Vector3,
} from 'three'
import { regions } from './palettes.js'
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

export function atmosphereUniforms(clouds, biome, high) {
  const region = regions[biome] ?? regions.riviera
  return {
    uSkyLow: param(new Color()), uSkyHigh: param(new Color()), uSkyTop: param(new Color()),
    uMist: param(new Color()), uCloudColor: param(new Color()), uRock: param(new Color()),
    uWater: param(new Color()), uWaterline: param(new Color()), uHalo: param(new Color()), uSun: param(new Vector3()),
    uRoof: param(0), uClock: param(0), uOvercast: param(0), uNight: param(0), uRain: param(0),
    uSnow: param(0), uHaze: param(0), uNoise: param(clouds), uDetail: param(Number(high)),
    uObserver: param(new Vector3()), uFill: param(new Vector3()), uFillLight: param(new Color()),
    uAltitude: param(new Vector2(...region.altitude)), uLagoon: param(new Color()),
  }
}

function blend(target, light, key, encoded = false) {
  return target.copy(palette(times[light.from][key], encoded))
    .lerp(palette(times[light.to][key], encoded), light.t)
}

function scalar(light, key) {
  return mix(times[light.from][key], times[light.to][key], light.t)
}

export function applyWeather(atmosphere, sky) {
  const { biome, uniforms: u, ambient, sun, scene, high } = atmosphere
  const { hour, light, night, day, cover, direct, bounce, density, haze, rain, snow } = sky
  const region = regions[biome] ?? regions.riviera
  const forest = biome === 'forest'
  const clear = day * (1 - cover)
  // L'hémisphère reste diffus. La seconde direction, évaluée en GLSL,
  // colore les plans dans l'ombre sans seconde carte ni lobe GGX.
  blend(sun.color, light, 'light').lerp(palette(region.key), day)
  sun.color.lerp(palette(0xe1ebff), cover * .78 * (1 - night))
  sun.intensity = scalar(light, 'direct') * direct * (1 + .16 * clear)
  blend(ambient.color, light, 'ambient').lerp(palette(region.sky), day)
    .lerp(palette(0xd4e5f7), cover * .58 * (1 - night))
  blend(ambient.groundColor, light, 'ground').lerp(palette(region.bounce), day)
  ambient.intensity = scalar(light, 'indirect') * bounce * (.83 + .12 * cover)
  u.uFillLight.value.copy(palette(region.fill)).multiplyScalar((.26 - .17 * cover) * (1 - .8 * night))
  // Trajectoire continue au passage de minuit. Les astres rasent
  // l'horizon matin et soir, les ombres s'allongent progressivement.
  const azimuth = TAU * (hour - 18.5) / 24 - .205
  const elevation = .15 + .85 * Math.sin(TAU * (hour - 6.15) / 24) ** 2
  u.uSun.value.set(Math.sin(azimuth), elevation, -Math.cos(azimuth)).normalize()
  const { x, z } = u.uSun.value
  u.uFill.value.set(-x + z * .68, .47, -z - x * .68).normalize()
  u.uOvercast.value = cover
  u.uNight.value = night
  u.uRain.value = rain
  u.uSnow.value = snow
  u.uHaze.value = haze
  const { fog, skyTint } = atmosphere
  fog.copy(palette(0xd6e0e6)).lerp(palette(0xc7d6e5), snow)
    .lerp(palette(0x8c9fad), rain).lerp(palette(0x2a3956), night)
  blend(scene.fog.color, light, 'fog').lerp(palette(region.mist), day)
  scene.fog.color.lerp(fog, Math.max(haze * .91, cover))
  scene.fog.density = Math.max(density, (forest ? .008 : .0043) * (high ? 1 : 1.41))
  u.uMist.value.copy(scene.fog.color).convertLinearToSRGB()
  fog.convertLinearToSRGB()
  skyTint.copy(palette(0xb4c9d7, true)).lerp(palette(0x738da3, true), rain)
    .lerp(palette(0x283450, true), night)
  blend(u.uSkyLow.value, light, 'low', true).lerp(palette(region.horizon, true), day).lerp(fog, cover)
  blend(u.uSkyHigh.value, light, 'high', true).lerp(palette(region.blue, true), day).lerp(skyTint, cover)
  blend(u.uSkyTop.value, light, 'top', true).lerp(palette(region.zenith, true), day).lerp(skyTint, cover * .79)
  blend(u.uCloudColor.value, light, 'cloud', true).lerp(fog, cover * .76)
  blend(u.uWater.value, light, 'water', true).lerp(palette(region.water ?? times.day.water, true), day)
  u.uWater.value.lerp(palette(0x52798c, true), cover * (1 - night)).lerp(palette(0x162338, true), cover * night)
  // La crête et son reflet partagent une couleur à la ligne d'eau.
  const reflection = forest ? .54 : biome === 'riviera' ? .22 : 0
  u.uWaterline.value.copy(u.uMist.value).lerp(u.uWater.value, reflection * (1 - haze))
  u.uLagoon.value.copy(u.uWater.value).lerp(palette(region.lagoon ?? times.day.water, true),
    (1 - night) * (1 - .76 * cover) * (.44 + .56 * day))
  blend(u.uHalo.value, light, 'halo', true)
  blend(u.uRock.value, light, 'peaks', true)
  atmosphere.fall.visible = rain + snow > .005
  sun.shadow.radius = (high ? 1.68 : 1.22) + .82 * Math.max(cover, night)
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
      uniform float uClock, uSnow, uRain, uRoof;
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
        strength = smoothstep(1.35,3.8,z)*(1.-smoothstep(10.,15.4,z)) * (.44+.56*seed.x) * mix(uRain, uSnow, snow) * (1.-uRoof);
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
