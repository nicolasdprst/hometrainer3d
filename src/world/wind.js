import { DoubleSide, MeshDepthMaterial } from 'three'

// Même position monde et même distance à l'observateur pour le rendu couleur
// et la carte du soleil. Les instances sont tournées en Y et parfois étirées.
const head = `
  attribute float surface;
  uniform float uClock, uDetail;
  uniform vec3 uObserver;
`
const bend = `
  vec3 root = transformed;
  #ifdef USE_INSTANCING
    root = (instanceMatrix * vec4(root, 1.)).xyz;
  #endif
  vec3 p = (modelMatrix * vec4(root, 1.)).xyz;
  vec3 offset = p - uObserver;
  float d2 = dot(offset, offset);
  #ifdef COL_DEPTH
    vCaster = smoothstep(36.*36., 50.*50., d2);
  #else
    vSurface = min(4., surface);
  #endif
  if (uDetail > .5 && surface > 4. && d2 < 8100.) {
    float fade = 1. - smoothstep(1225., 8100., d2);
    float phase = dot(p.xz, vec2(.19, .092));
    float gust = .74 * sin(phase - 1.25*uClock) + .26 * sin(2.4*phase + .58*p.y - 2.1*uClock);
    vec2 shift = vec2(.91, .39) * (.0005 * (surface - 4.) * fade * gust);
    #ifdef USE_INSTANCING
      vec2 right = instanceMatrix[0].xz, forward = instanceMatrix[2].xz;
      shift = vec2(dot(right, shift) / dot(right, right), dot(forward, shift) / dot(forward, forward));
    #endif
    transformed.xz += shift;
  }
`

export function windShader(source, depth = false) {
  const varying = depth ? '#define COL_DEPTH\nvarying float vCaster;\n' : 'varying float vSurface;\n'
  return head + varying + source.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + bend)
}

export function windDepth(uniforms) {
  // Le lot à facettes n'a pas de normales de sommets. Compenser la
  // pente dans la carte de profondeur, surtout sous un soleil rasant.
  const depth = new MeshDepthMaterial({ side: DoubleSide, polygonOffset: true, polygonOffsetFactor: 2.45, polygonOffsetUnits: 1 })
  depth.customProgramCacheKey = () => 'col-wind-depth'
  depth.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = windShader(shader.vertexShader, true)
    // À contre-jour, une crête à plus de 50 m pouvait encore assombrir
    // toute la route au changement de secteur. Le PCF adoucit cette trame.
    shader.fragmentShader = 'varying float vCaster;\n' + shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        if (vCaster > fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))))) discard;
      `)
  }
  return depth
}

// compile() ne prépare que le matériau de couleur d'un objet. Lier aussi
// la variante instanciée de profondeur, une fois sur le premier GLB en
// préchargement. La cible détermine l'espace colorimétrique du programme.
export function prepareWindDepth(renderer, scene, shadow, mesh) {
  if (!shadow.map) return false
  const target = renderer.getRenderTarget()
  const material = mesh.material
  const fog = scene.fog
  try {
    // Three rend la profondeur sans brouillard. Une différence, même
    // sur ce paramètre inutilisé, crée un autre programme à l'affichage.
    scene.fog = null
    mesh.material = mesh.customDepthMaterial
    mesh.material.alphaTest = material.alphaToCoverage ? .5 : material.alphaTest
    renderer.setRenderTarget(shadow.map)
    renderer.compile(mesh, shadow.camera, scene)
  } finally {
    renderer.setRenderTarget(target)
    mesh.material = material
    scene.fog = fog
  }
  return true
}
