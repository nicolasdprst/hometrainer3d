// Matière et atmosphère procédurales, sans texture supplémentaire ni passe
// plein écran. Tout s'appuie sur la texture de bruit déjà chargée (uNoise).
// uDetail : 1 en qualité haute (micro-relief), 0 sinon (teintes seules).

export const vertexHead = 'varying vec3 vWorld;\n'
export const vertexBody = `
  vec4 worldPoint = vec4(transformed, 1.);
  #ifdef USE_INSTANCING
    worldPoint = instanceMatrix * worldPoint;
  #endif
  vWorld = (modelMatrix * worldPoint).xyz;
  #include <project_vertex>
`

export const fragmentHead = `
  varying vec3 vWorld;
  uniform float uDetail;
  float grain(vec2 p) { return texture2D(uNoise, p).r; }
  // Deux échelles tournées entre elles pour masquer la répétition.
  float fbm(vec2 p) {
    mat2 r = mat2(.8,.6,-.6,.8);
    return .64*grain(p) + .36*grain(r*p*3.17+.37);
  }
  // Perturbation de normale à partir des dérivées écran d'une hauteur.
  vec3 bump(vec3 n, vec3 pos, float h) {
    vec3 sx = dFdx(pos), sy = dFdy(pos);
    vec3 r1 = cross(sy, n), r2 = cross(n, sx);
    float det = dot(sx, r1);
    vec3 g = sign(det) * (dFdx(h)*r1 + dFdy(h)*r2);
    return normalize(abs(det)*n - g);
  }
`

// Calculé avant l'éclairage : modifie la normale, prépare la teinte « surface ».
const near = 'float near = uDetail * (1. - smoothstep(8., 34., length(vViewPosition)));\n'
export const surface = {
  asphalt: near + `
    float fine = grain(vWorld.xz*.83);
    float patches = grain(vWorld.xz*.021);
    float side = abs(vMapUv.x-.5)*2.;
    float tracks = 1. - smoothstep(.04,.2, abs(side-.5));
    float crack = (1.-smoothstep(.0,.008, abs(grain(vWorld.xz*.11)-.5))) * smoothstep(.6,.72, patches);
    float dust = smoothstep(.82,1., side + .45*(grain(vWorld.xz*.19)-.5));
    float aggregate = grain(vWorld.xz*1.86);
    vec3 tone = vec3(.94 + .12*patches + .16*(aggregate-.5)*near) * (1. - .05*tracks) * (1. + .2*(fine-.5)*near);
    tone *= 1. - .25*crack*(1.-smoothstep(20.,55.,length(vViewPosition)));
    tone = mix(tone, vec3(1.42,1.22,.92), dust*.68);
    normal = bump(normal, -vViewPosition, (fine*.004 - crack*.006)*near);
  `,
  cobbles: near + `
    float polish = fbm(vWorld.xz*.052);
    float height = smoothstep(.11,.38,diffuseColor.g);
    float dirt = smoothstep(.74, 1., abs(vMapUv.x-.5)*2. + .29*(polish-.5));
    vec3 tone = mix(vec3(.82+.34*polish), vec3(1.38,1.12,.78), dirt);
    normal = bump(normal, -vViewPosition, (height*.018 + grain(vWorld.xz)*.003)*near*transition);
  `,
  gravel: near + `
    float chalk = fbm(vWorld.xz*.024);
    float grit = grain(vWorld.xz*.69);
    float rut = abs(fract(4.*vMapUv.x + .21*(chalk-.5))-.5);
    float edgeDust = smoothstep(.79,1.,abs(vMapUv.x-.5)*2. + .3*(chalk-.5));
    vec3 tone = vec3(.86+.31*chalk+.27*(grit-.5)*near+.13*rut);
    float stones = smoothstep(.60, .82, grain(vWorld.xz*.19) + .17*(chalk-.5));
    tone *= 1. - stones * (.12 + edgeDust * .22);
    tone *= mix(vec3(1.),vec3(.78,.68,.54),edgeDust);
    normal = bump(normal,-vViewPosition,(grit*.008 + rut*.013 + diffuseColor.r*.005)*near*transition);
  `,
  nature: near + `
    vec3 wn = inverseTransformDirection(normal, viewMatrix);
    float big = fbm(vWorld.xz*.017);
    float mid = fbm(vec2(vWorld.x+vWorld.z, vWorld.y*1.7)*.11);
    float fine = grain(vWorld.xz*.47 + vWorld.y*.31);
    float green = smoothstep(.0,.035, diffuseColor.g - diffuseColor.r);
    float rock = (1.-green) * (1.-smoothstep(.55,.92, wn.y));
    float strata = sin(vWorld.y*1.9 + 5.*big + 2.*mid);
    vec3 tone = vec3(.86 + .21*mid + .11*big) * (1. + .19*(fine-.5));
    tone *= 1. + rock*(.13*strata - .03);
    // Herbe : alternance de vert frais et de zones sèches.
    tone *= mix(vec3(1.), mix(vec3(.76,.94,.98), vec3(1.32,1.08,.82), smoothstep(.42,.62,big)), green);
    normal = bump(normal, -vViewPosition, (mid*.16*rock + fine*.035)*near);
  `,
  stone: near + `
    float mid = fbm(vWorld.xz*.09 + vWorld.y*.2);
    float fine = grain(vec2(vWorld.x+vWorld.z, vWorld.y)*.7);
    vec3 tone = vec3(.84 + .32*mid) * (1. + .25*(fine-.5));
    normal = bump(normal, -vViewPosition, fine*.025*near);
  `,
  solid: `
    float mid = fbm(vec2(vWorld.x+vWorld.z, vWorld.y)*.13);
    float fine = grain(vec2(vWorld.x-vWorld.z, vWorld.y)*.6);
    vec3 tone = vec3(.91 + .18*mid) * (1. + .12*(fine-.5));
  `,
}

// Perspective atmosphérique : le bleu s'éteint plus vite (Rayleigh), halo
// chaud vers le soleil (Mie), brume plus dense dans les creux.
export const aerial = `
  #ifdef USE_FOG
    float low = clamp(1. - (vWorld.y - cameraPosition.y)*.011, .72, 1.18);
    float depth = fogDensity * vFogDepth * low * (1. + .2*smoothstep(42.,230.,vFogDepth));
    vec3 amount = 1. - exp(-depth*depth*vec3(.86,1.,1.24));
    vec3 ray = normalize(vWorld - cameraPosition);
    float toSun = pow(max(dot(ray, uSun),0.), 6.) * (1.-uNight) * (1.-uOvercast*.85);
    float dusk = 1. - smoothstep(.12,.55,uSun.y);
    vec3 air = fogColor + mix(vec3(.12,.11,.08), vec3(.24,.10,-.02), dusk)*toSun;
    gl_FragColor.rgb = mix(gl_FragColor.rgb, air, amount);
  #endif
`
