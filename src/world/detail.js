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
  ground: `
    // Ventoux : la luminance de l'orthophoto guide les masses végétales.
    // Les ocres et la craie suivent le relief réel, en altitude locale.
    float steep = 1. - smoothstep(.54,.91,abs(dot(normal,viewMatrix[1].xyz)));
    float bands = grain(vWorld.xz * .0061);
    float brush = grain(vWorld.xz * .024 + vWorld.y*.02);
    float chalk = smoothstep(1160.,1360.,vWorld.y + 115.*(bands-.5));
    float light = dot(diffuseColor.rgb, vec3(.24,.65,.11));
    vec3 fields = mix(vec3(.067,.15,.082),vec3(.39,.42,.155), smoothstep(.017,.34,light+.115*(bands-.5)));
    vec3 earth = mix(fields,vec3(.45,.295,.185),steep*.68);
    vec3 scree = mix(vec3(.72,.645,.53),vec3(.344,.358,.436),min(1.,steep+.33*bands));
    vec3 verge = mix(vec3(.29,.215,.12), vec3(.51,.46,.39), chalk);
    float field = smoothstep(.21,.56,vColor.r + .09*(brush-.5));
    diffuseColor.rgb = mix(verge, mix(earth,scree,chalk),field);
    vec3 tone = vec3(.67+.34*bands+.18*brush+.18*smoothstep(.04,.46,light));
  `,
  asphalt: near + `
    float patches = grain(vWorld.xz*.0032);
    float side = abs(vMapUv.x-.5)*2.;
    float tracks = 1. - smoothstep(.03,.24, abs(side-.5));
    float verge = smoothstep(.78,1., side + .13*(patches-.5));
    float paint = smoothstep(.38,.68,diffuseColor.g);
    vec3 tone = vec3(.97 + .16*(patches-.5) - .042*tracks);
    tone = mix(tone, vec3(1.33,1.14,.91), verge*.77);
    if (uDetail > .5) {
      float fine = grain(vWorld.xz*.28) - .5;
      tone *= 1. + .089*fine*near;
      normal = bump(normal, -vViewPosition, fine*.0017*near);
    }
    tone = mix(tone, vec3(1.08), paint);
  `,
  cobbles: near + `
    float polish = grain(vWorld.xz*.008);
    float height = smoothstep(.11,.38,diffuseColor.g);
    float dirt = smoothstep(.74, 1., abs(vMapUv.x-.5)*2. + .22*(polish-.5));
    vec3 tone = mix(vec3(.91+.21*polish), vec3(1.38,1.12,.78), dirt);
    if (uDetail > .5) normal = bump(normal, -vViewPosition, height*.009*near*transition);
  `,
  gravel: near + `
    float chalk = grain(vWorld.xz*.005);
    float rut = abs(fract(4.*vMapUv.x + .21*(chalk-.5))-.5);
    float edgeDust = smoothstep(.79,1.,abs(vMapUv.x-.5)*2. + .26*(chalk-.5));
    vec3 tone = vec3(.86+.21*chalk+.13*rut);
    tone *= mix(vec3(1.),vec3(.78,.68,.54),edgeDust);
    if (uDetail > .5) {
      float grit = grain(vWorld.xz*.29);
      tone *= 1. + .14*(grit-.5)*near;
      normal = bump(normal,-vViewPosition,(grit*.003 + rut*.01 + diffuseColor.r*.003)*near*transition);
    }
  `,
  nature: `
    float up = dot(normal,viewMatrix[1].xyz);
    float altitude = smoothstep(uAltitude.x,uAltitude.y,vWorld.y);
    float slope = 1. - smoothstep(.38,.86,abs(up));
    float soil = 1. - step(.5,abs(vSurface-1.));
    float rock = step(1.5,vSurface)*(1.-step(2.5,vSurface));
    float leafMask = step(3.5,vSurface);
    vec3 tone = mix(vec3(.83,.94,1.13),vec3(1.13,1.045,.90),smoothstep(-.5,.9,up));
    tone *= mix(vec3(1.),vec3(1.15,1.08,.91),leafMask*smoothstep(.08,.84,up));
    tone *= mix(vec3(1.),vec3(.86,.94,1.12),altitude * (soil+rock));
    tone *= mix(vec3(1.),vec3(.84,.80,.85),soil*slope);
    if (uDetail > .5 && vViewPosition.z < 100.) {
      float field = grain(vWorld.xz*.019 + vWorld.y*.037) - .5;
      float falloff = 1. - smoothstep(24.,100.,vViewPosition.z);
      float strata = sin(vWorld.y*1.35 + field*3.);
      tone *= 1. + (field*.23 + .064*strata*(rock+soil*slope))*falloff;
    }
  `,
  stone: `
    float mid = grain(vWorld.xz*.013 + vWorld.y*.06);
    vec3 tone = vec3(.93 + .14*mid);
  `,
  solid: `
    vec3 tone = vec3(1.);
    if (uDetail > .5 && vViewPosition.z < 78.) {
      float wash = grain(vec2(vWorld.x+vWorld.z, vWorld.y)*.027);
      tone *= 1. + .1*(wash-.5)*(1.-smoothstep(25.,78.,vViewPosition.z));
    }
  `,
}

// Le premier plan garde son contraste. La teinte solaire ne colore que
// le plan médian pour rejoindre exactement la brume du ciel au loin.
export const aerial = `
  #ifdef USE_FOG
    float low = clamp(1. - (vWorld.y - cameraPosition.y)*.012, .74, 1.24);
    float depth = fogDensity * vFogDepth * low;
    float amount = 1. - exp(-depth*(depth*1.21 + .23));
    vec3 air = fogColor;
    if (uDetail > .5) {
      vec3 ray = normalize(vWorld - cameraPosition);
      float facingSun = pow(max(dot(ray, uSun),0.), 5.) * (1.-uNight) * (1.-uOvercast);
      float dusk = 1. - smoothstep(.14,.59,uSun.y);
      air += mix(vec3(.08,.08,.025),vec3(.24,.065,-.075),dusk)*facingSun*(1.-amount);
    }
    gl_FragColor.rgb = mix(gl_FragColor.rgb,air,amount);
  #endif
`
