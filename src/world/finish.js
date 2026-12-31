import { ShaderChunk } from 'three'
import { aerial, fragmentHead, surface, vertexBody, vertexHead } from './detail.js'

// Étalonnage léger intégré aux matériaux. Pas de rendu intermédiaire
// plein écran, la profondeur et le lissage restent ceux de la scène.
// Le soleil rasant peut projeter tout un secteur au bord de la carte
// d’ombres. Atténuer à la fois sa bordure et les récepteurs lointains.
const shadows = ShaderChunk.shadowmap_pars_fragment.replace(
  'if ( frustumTest ) {',
  `if (frustumTest && dot(vViewPosition, vViewPosition) < 46. * 46.) {
    shadowIntensity *= 1. - smoothstep(25., 46., length(vViewPosition));
    vec2 edge = abs(shadowCoord.xy - .5);
    shadowIntensity *= smoothstep(0., .11, .5 - max(edge.x, edge.y));`
)

const declarations = `
  uniform vec2 uPixel;
  uniform float uNight, uRain, uSnow, uOvercast;
  uniform vec3 uSun, uSkyHigh;
  uniform sampler2D uNoise;
`

const road = `
  float edge = abs(vMapUv.x-.5)*2.;
  float wear = 1.-smoothstep(.75,1.,edge);
  outgoingLight *= .84+.16*wear;
  if (uRain > .001 || uSnow > .001) {
    float rough = texture2D(uNoise, vMapUv*vec2(.31,.28)).r;
    if (uRain > .001) {
      // Reflet du ciel à incidence rasante et plaques d'eau irrégulières.
      vec3 eye = normalize(vViewPosition);
      vec3 reflected = reflect(-eye,normal);
      float glint = pow(max(0.,dot(reflected,mat3(viewMatrix)*uSun)),13.);
      float fresnel = pow(1.-clamp(dot(eye,normal),.0,1.),3.);
      float puddle = smoothstep(.44,.8,rough);
      outgoingLight *= 1. - uRain*(.51+puddle*.09);
      outgoingLight += (uSkyHigh*uSkyHigh*(.11+.42*puddle)+.075*glint)*fresnel*uRain;
    }
    if (uSnow > .001) {
      float drift = smoothstep(.74,1.05,edge+.22*rough);
      outgoingLight = mix(outgoingLight,vec3(.69,.78,.85)*mix(1.,.108,uNight),.72*drift*uSnow);
    }
  }
  if (uNight > .001) {
    // Faisceau doux au sol. Sa portée est exprimée en mètres.
    float beam = exp(-abs(vViewPosition.x)*.51) * smoothstep(2.,6.,vViewPosition.z)
               * (1.-smoothstep(8.,28.,vViewPosition.z));
    outgoingLight += diffuseColor.rgb * vec3(.51,.68,.85) * beam * uNight;
  }
`
const scenery = `
  if (uSnow > .001) {
    float snowCap = smoothstep(.56,.98,dot(normal,viewMatrix[1].xyz));
    outgoingLight = mix(outgoingLight, (.28+outgoingLight*.55)*vec3(.86,.95,1.)*mix(1.,.19,uNight),snowCap*.79*uSnow);
  }
  outgoingLight *= 1.-.17*uRain;
`
const cyclist = `
  float rim = pow(1.-abs(dot(normal,normalize(vViewPosition))), 3.);
  outgoingLight += diffuseColor.rgb * (rim*.14 + uNight*.36);
`
const grade = `
  vec3 c = gl_FragColor.rgb;
  float luma = dot(c, vec3(.2126,.7152,.0722));
  c = mix(vec3(luma),c,1.012);
  c += .058*c*(1.-c)*(2.*c-1.);
  vec2 screen = gl_FragCoord.xy*uPixel - 1.;
  float radius2 = dot(screen,screen);
  gl_FragColor.rgb = c * (1.008 - .036*radius2*radius2);
`

export function finishMaterial(material, kind, uniforms, range = 0) {
  const windows = kind === 'solid' ? `
    if (uNight>.01 && (distance(diffuseColor.rgb,vec3(.016,.051,.091))<.013 ||
        distance(diffuseColor.rgb,vec3(.056,.095,.138))<.013)) {
      outgoingLight = mix(outgoingLight,vec3(.98,.55,.175),smoothstep(.15,.83,uNight));
    }
  ` : ''
  if (range || material.defines?.SECTOR_TIERS) material.alphaToCoverage = uniforms.uMultisampled.value
  const effects = kind === 'asphalt' || material.userData.asphalt ? road : kind === 'cyclist' ? cyclist : scenery + windows
  material.customProgramCacheKey = () => 'velosim-' + kind + (range ? '-range' : '')
  const detail = surface[kind]
  // Après les effets existants, pour ne pas fausser la détection des fenêtres.
  const shade = detail ? 'outgoingLight *= tone;\n' : ''
  material.onBeforeCompile = shader => {
    if (material.userData.asphalt) {
      shader.uniforms.uAsphalt = { value: material.userData.asphalt }
      shader.fragmentShader = 'uniform sampler2D uAsphalt;\n' + shader.fragmentShader
        .replace('#include <color_fragment>', `
          float transition = smoothstep(.08, .92, vColor.r + .4 * (grain(vWorld.xz * .042) - .5));
          vec3 pavedColor = texture2D(uAsphalt, vMapUv).rgb;
          diffuseColor.rgb = mix(pavedColor, diffuseColor.rgb, transition);
        `)
    }
    if (kind === 'cyclist') {
      shader.vertexShader = 'attribute float rough;\nvarying float vRough;\n' + shader.vertexShader
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n vRough = rough;')
      shader.fragmentShader = 'varying float vRough;\n' + shader.fragmentShader
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = vRough;')
    }
    Object.assign(shader.uniforms, uniforms)
    if (kind === 'actor') {
      // Atténuer le reflet spéculaire sur les fibres et le pelage.
      shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\n roughnessFactor = max(roughnessFactor, .78);')
    }
    if (kind === 'foliage') {
      shader.vertexShader = 'uniform float uClock;\n' + shader.vertexShader
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float gust = sin(1.7*uClock + dot(instanceMatrix[3].xz, vec2(.23,.36)));
          transformed.xz += vec2(.009,.004)*gust*position.y*position.y;
        `)
    }
    if (kind === 'wheat') {
      shader.vertexShader = 'uniform float uClock;\n' + shader.vertexShader
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          transformed.x += .09 * position.y * position.y * sin(2.4*uClock + instanceMatrix[3].x);
        `)
    }
    if (kind === 'crowd') {
      // Encouragements : sautillement et bras levés, sans calcul côté CPU.
      shader.vertexShader = 'attribute vec4 wave;\nuniform float uClock;\n' + shader.vertexShader
        .replace('#include <begin_vertex>',
          '#include <begin_vertex>\n transformed += wave.xyz * (wave.w < 0. ? step(.975, fract(uClock*.31 - wave.w)) : sin(uClock*7. + wave.w));')
    }
    // Réutiliser les échantillons MSAA pour le fondu sans passe transparente.
    // Si le navigateur refuse l’anticrénelage, garder une trame fixe.
    let project = vertexBody
    if (material.defines?.SECTOR_TIERS || range) {
      if (range) {
        shader.uniforms.uRange = { value: range }
        shader.vertexShader = 'uniform float uRange, uDetail;\n' + shader.vertexShader
        project += `
          float limit = uRange * mix(.8, 1., uDetail);
          vCoverage = 1. - smoothstep(limit * .72, limit, distance(cameraPosition, vWorld));
        `
      } else {
        shader.vertexShader = 'attribute float tier;\n' + shader.vertexShader
        project += `
          float meters = distance(cameraPosition, vWorld);
          vCoverage = tier < .5 ? 1. : tier < 1.5
            ? 1. - smoothstep(102., 148., meters)
            : 1. - smoothstep(32., 52., meters);
        `
      }
      shader.vertexShader = 'varying float vCoverage;\n' + shader.vertexShader
      shader.fragmentShader = 'varying float vCoverage;\n' + shader.fragmentShader
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
          #ifdef ALPHA_TO_COVERAGE
            diffuseColor.a *= vCoverage;
          #else
            if (vCoverage < 1. && vCoverage <= fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))))) discard;
          #endif
        `)
    }
    shader.vertexShader = vertexHead + shader.vertexShader.replace('#include <project_vertex>', project)
    shader.fragmentShader = declarations + fragmentHead + shader.fragmentShader
      .replace('#include <shadowmap_pars_fragment>', shadows)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (detail ?? ''))
      .replace('#include <opaque_fragment>', effects + shade + `
        // Compression douce des hautes lumières avant conversion sRGB.
        vec3 highlight = max(outgoingLight - .66, vec3(0.));
        outgoingLight -= highlight * highlight / (.44 + highlight);
        #include <opaque_fragment>`)
      .replace('#include <fog_fragment>', grade + aerial)
  }
}
