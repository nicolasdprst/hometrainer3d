import { windShader } from './wind.js'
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
    shadowIntensity *= smoothstep(0., .11, .5 - max(edge.x, edge.y));
    // PCF matériel en croix tournée. Quatre lectures bilinéaires stables
    // en qualité moyenne, disque de Vogel de Three en qualité élevée.
    if (uDetail < .5) {
      vec2 s = vec2(.63,.24) * shadowRadius / shadowMapSize;
      vec2 t = vec2(-s.y,s.x);
      float soft = texture(shadowMap,vec3(shadowCoord.xy+s,shadowCoord.z))
                 + texture(shadowMap,vec3(shadowCoord.xy-s,shadowCoord.z))
                 + texture(shadowMap,vec3(shadowCoord.xy+t,shadowCoord.z))
                 + texture(shadowMap,vec3(shadowCoord.xy-t,shadowCoord.z));
      return mix(1.,.25*soft,shadowIntensity);
    }`
)

const declarations = `
  uniform vec3 uFill, uFillLight;
  uniform vec2 uAltitude;
  uniform float uNight, uRain, uSnow, uOvercast;
  uniform vec3 uSun, uSkyHigh;
  uniform sampler2D uNoise;
`

const road = `
  float shelter = 1. - vColor.g;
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
  if (shelter > 0.) outgoingLight = mix(outgoingLight,diffuseColor.rgb*vec3(.26,.31,.43),shelter);
  float pool = vColor.b - 1.;
  float lit = max(shelter,uNight);
  if (lit > .001 && abs(pool) > .001) {
    float x = 2.*vMapUv.x-1.;
    float delta = x - sign(pool)*.89;
    float cone = mix(max(0.,1.-.49*delta*delta),.68+.24*edge,shelter);
    outgoingLight += vec3(1.05,.60,.25)*diffuseColor.rgb*cone*cone*abs(pool)*lit;
  }
`
const scenery = `
  if (uSnow > .001) {
    float snowCap = smoothstep(.56,.98,dot(normal,viewMatrix[1].xyz));
    outgoingLight = mix(outgoingLight, (.28+outgoingLight*.55)*vec3(.86,.95,1.)*mix(1.,.19,uNight),snowCap*.79*uSnow);
  }
  outgoingLight *= 1.-.17*uRain;
`
// Les encres rétroréfléchissantes des portiques et panneaux renvoient
// surtout la lumière dans l'axe du cycliste. Les montants unis ont UV=0.
const reflectiveInk = `
  if (uNight > .001) {
    float reach = 1. - smoothstep(13., 68., vViewPosition.z);
    float facing = saturate(dot(normal, geometryViewDir));
    float ink = step(.001, vMapUv.y);
    float returned = .055 + ink * (.08 + .32 * facing * facing);
    outgoingLight += diffuseColor.rgb * vec3(1.,.96,.89) * returned * reach * uNight;
  }
`
// Une seule direction dans la boucle Three.js. À la sortie de celle-ci
// directLight.color contient déjà la visibilité PCF du soleil. Conserver
// le spéculaire de Three et n'envelopper que sa composante diffuse.
function lighting(kind, pavement, plants) {
  const rim = kind === 'cyclist' ? .43 : plants ? .16 : .085
  const shape = pavement || kind === 'ground' ? '' : `
    float facing = saturate(dot(normal, geometryViewDir));
    float edgeLight = 1. - facing;
    float back = saturate(-dot(geometryViewDir, directLight.direction));
    float silhouette = edgeLight * edgeLight * edgeLight * (.18 + .82*back)
                     * smoothstep(-.32,.37, incidence);
    reflectedLight.directDiffuse += sunlight * ${rim} * silhouette * (.38 + .62*diffuseColor.rgb);
  `
  const transmission = plants ? `
    float leaf = step(3.5, vSurface);
    vec3 scatter = vec3(1.25, 1., .48) * diffuseColor.rgb;
    reflectedLight.directDiffuse += sunlight * scatter * leaf * (.055 + .23*back*back)
                                  * saturate(.34 - incidence);
  ` : ''
  // Réflexion large du ciel dans la laque et le carbone. Le textile
  // n'accroche cette lumière qu'à incidence rasante, même dans l'ombre.
  const equipment = kind === 'cyclist' ? `
    float coat = 1. - smoothstep(.40,.74,roughnessFactor);
    vec3 reflected = reflect(-geometryViewDir, normal);
    float skyBand = smoothstep(-.09,.46,dot(reflected,viewMatrix[1].xyz));
    float upward = saturate(.48+.52*dot(normal,viewMatrix[1].xyz));
    float sheen = edgeLight*edgeLight * (.045+.14*upward);
    reflectedLight.indirectSpecular += uFillLight * (sheen + .018*upward + coat*(.016+.146*skyBand));
  ` : ''
  return `
    #if NUM_DIR_LIGHTS == 1
      float incidence = dot(normal, directLight.direction);
      vec3 sunlight = directLight.color * RECIPROCAL_PI;
      float wrapped = saturate((incidence + .21) / 1.21);
      float wrapLight = mix(wrapped, smoothstep(.02,.86,wrapped), .32);
      reflectedLight.directDiffuse += sunlight * diffuseColor.rgb * (wrapLight - saturate(incidence));
      ${shape}
      ${transmission}
      ${equipment}
    #endif
    float fill = saturate(.32 + .68 * dot(normal, mat3(viewMatrix)*uFill));
    reflectedLight.indirectDiffuse += uFillLight * diffuseColor.rgb * fill;
  `
}

// Épaule douce en linéaire. Pas de correction gamma supplémentaire, de
// vignette ou de double compression si on essaie un autre tone mapper.
const shoulder = `
  #ifndef TONE_MAPPING
    vec3 highlight = max(outgoingLight - .59, vec3(0.));
    outgoingLight -= highlight * highlight / (.46 + highlight);
  #endif
`

export function finishMaterial(material, kind, uniforms, range = 0) {
  const windows = kind === 'solid' ? `
    if (diffuseColor.b < 0.) outgoingLight = abs(diffuseColor.rgb);
    else if (uNight>.01 && (distance(diffuseColor.rgb,vec3(.016,.051,.091))<.013 ||
        distance(diffuseColor.rgb,vec3(.056,.095,.138))<.013)) {
      outgoingLight = mix(outgoingLight,vec3(.98,.55,.175),smoothstep(.15,.83,uNight));
    }
  ` : ''
  if (range || material.defines?.SECTOR_TIERS) material.alphaToCoverage = uniforms.uMultisampled.value
  const plants = kind === 'nature' || kind === 'foliage'
  const pavement = kind === 'asphalt' || material.userData.asphalt
  const bike = `
    outgoingLight += diffuseColor.rgb * uNight * .36;
    if (uShelter > .001) {
      float overhead = saturate(.53+.47*dot(normal,viewMatrix[1].xyz));
      vec3 vault = diffuseColor.rgb * mix(vec3(.18,.22,.33),vec3(.89,.68,.45),overhead);
      outgoingLight = mix(outgoingLight,vault+.13*reflectedLight.indirectSpecular,uShelter);
    }
  `
  if (kind === 'cyclist') material.userData.cover = { value: 0 }
  const effects = pavement ? road : kind === 'cyclist' ? bike : scenery + windows + (kind === 'race' ? reflectiveInk : '')
  material.customProgramCacheKey = () => 'velosim-' + kind + (range ? '-range' : '')
  const detail = surface[kind]
  // Après les effets existants, pour ne pas fausser la détection des fenêtres.
  const shade = detail ? 'outgoingLight *= tone;\n' : ''
  material.onBeforeCompile = shader => {
    if (kind === 'ground') {
      shader.uniforms.uScree = { value: material.userData.scree }
      shader.fragmentShader = 'uniform sampler2D uScree;\n' + shader.fragmentShader.replace('#include <map_fragment>',
        'diffuseColor *= texture2D(map, vMapUv, .35);').replace('#include <color_fragment>', '')
    }
    if (kind === 'asphalt') {
      shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb *= vColor.r;')
    }
    if (material.userData.asphalt) {
      shader.uniforms.uAsphalt = { value: material.userData.asphalt }
      shader.fragmentShader = 'uniform sampler2D uAsphalt;\n' + shader.fragmentShader
        .replace('#include <color_fragment>', `
          // Réserver la lecture du bitume aux six mètres de raccord de
          // chaque extrémité. Garder les dérivées hors du branchement.
          float transition = 1.;
          vec2 uvDx = dFdx(vMapUv), uvDy = dFdy(vMapUv);
          vec2 dust = vWorld.xz * .042;
          vec2 dx = dFdx(dust), dy = dFdy(dust);
          if (vColor.r < .999) {
            float fleck = textureGrad(uNoise,dust,dx,dy).r - .5;
            transition = smoothstep(.08,.92,vColor.r + 1.6*fleck*vColor.r*(1.-vColor.r));
            vec3 pavedColor = textureGrad(uAsphalt,vMapUv,uvDx,uvDy).rgb;
            diffuseColor.rgb = mix(pavedColor, diffuseColor.rgb, transition);
          }
        `)
    }
    if (kind === 'cyclist') {
      shader.vertexShader = 'attribute float rough;\nvarying float vRough;\n' + shader.vertexShader
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n vRough = rough;')
      shader.uniforms.uShelter = material.userData.cover
      shader.fragmentShader = 'uniform float uShelter; varying float vRough;\n' + shader.fragmentShader
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(vRough, .29, .94);')
    }
    Object.assign(shader.uniforms, uniforms)
    if (kind === 'actor') {
      // Atténuer le reflet spéculaire sur les fibres et le pelage.
      shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\n roughnessFactor = max(roughnessFactor, .78);')
    }
    if (plants) {
      shader.vertexShader = windShader(shader.vertexShader)
      shader.fragmentShader = 'varying float vSurface;\n' + shader.fragmentShader
    }
    if (kind === 'crowd') {
      // Encouragements : sautillement et bras levés, sans calcul côté CPU.
      shader.vertexShader = 'attribute vec4 wave;\nuniform float uClock;\n' + shader.vertexShader
        .replace('#include <begin_vertex>',
          `#include <begin_vertex>
          if (wave.w > 30.) {
            float t = uClock*.47 + wave.w;
            float a = cos(t), b = sin(t);
            transformed.xz += mat2(a,b,-b,a)*vec2(8. + wave.x,wave.z) - wave.xz;
            float flap = sin(uClock*10. + wave.w*9.) * (.16+.84*smoothstep(.35,.8,a));
            transformed.y += .76*sin(t*2.) + flap*wave.x*wave.x*.46;
          } else {
            transformed += wave.xyz * (wave.w < 0. ? step(.975, fract(uClock*.31 - wave.w)) : sin(uClock*7. + wave.w));
          }`)
    }
    // Réutiliser les échantillons MSAA pour le fondu sans passe transparente.
    // Si le navigateur refuse l’anticrénelage, garder une trame fixe.
    let project = vertexBody
    if (material.defines?.SECTOR_TIERS || range) {
      if (range) {
        shader.uniforms.uRange = { value: range }
        shader.vertexShader = (plants ? 'uniform float uRange;\n' : 'uniform float uRange, uDetail;\n') + shader.vertexShader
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
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + lighting(kind, pavement, plants))
      .replace('#include <opaque_fragment>', effects + shade + shoulder + '#include <opaque_fragment>')
      .replace('#include <fog_fragment>', aerial)
  }
}
