import { aerial, fragmentHead, surface, vertexBody, vertexHead } from './detail.js'

// Étalonnage léger intégré aux matériaux. Pas de rendu intermédiaire
// plein écran, la profondeur et le lissage restent ceux de la scène.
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
  c = mix(vec3(luma),c,1.052);
  c += .058*c*(1.-c)*(2.*c-1.);
  vec2 screen = gl_FragCoord.xy*uPixel - 1.;
  float radius2 = dot(screen,screen);
  gl_FragColor.rgb = c * (1.008 - .036*radius2*radius2);
`

export function finishMaterial(material, kind, uniforms) {
  const windows = kind === 'solid' ? `
    if (uNight>.01 && (distance(diffuseColor.rgb,vec3(.016,.051,.091))<.013 ||
        distance(diffuseColor.rgb,vec3(.056,.095,.138))<.013)) {
      outgoingLight = mix(outgoingLight,vec3(.98,.55,.175),smoothstep(.15,.83,uNight));
    }
  ` : ''
  const effects = kind === 'asphalt' ? road : kind === 'cyclist' ? cyclist : scenery + windows
  material.customProgramCacheKey = () => 'velosim-' + kind
  const detail = surface[kind]
  // Après les effets existants, pour ne pas fausser la détection des fenêtres.
  const shade = detail ? 'outgoingLight *= tone;\n' : ''
  material.onBeforeCompile = shader => {
    if (kind === 'cyclist') {
      shader.vertexShader = 'attribute float rough;\nvarying float vRough;\n' + shader.vertexShader
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n vRough = rough;')
      shader.fragmentShader = 'varying float vRough;\n' + shader.fragmentShader
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = vRough;')
    }
    Object.assign(shader.uniforms, uniforms)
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
    shader.vertexShader = vertexHead + shader.vertexShader.replace('#include <project_vertex>', vertexBody)
    shader.fragmentShader = declarations + fragmentHead + shader.fragmentShader
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (detail ?? ''))
      .replace('#include <opaque_fragment>', effects + shade + '\n#include <opaque_fragment>')
      .replace('#include <fog_fragment>', grade + aerial)
  }
}
