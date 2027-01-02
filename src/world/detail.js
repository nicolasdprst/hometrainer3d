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
  // Les deux canaux donnent les mottes et le sable en une seule lecture.
  // Centrer chacun sur sa moyenne garde la teinte du sol à toute distance.
  vec2 grit(vec2 p) {
    return texture2D(uNoise, p * vec2(.68,1.32)).rg - vec2(.45,.59);
  }
  // Perturbation de normale à partir des dérivées écran d'une hauteur.
  vec3 bump(vec3 n, vec3 pos, float h) {
    vec3 sx = dFdx(pos), sy = dFdy(pos);
    vec3 r1 = cross(sy, n), r2 = cross(n, sx);
    float det = dot(sx, r1);
    vec3 g = sign(det) * (dFdx(h)*r1 + dFdy(h)*r2);
    return normalize(abs(det)*n - g);
  }
  // La hauteur s'annule avant la coupure de détail. Appliquer bump en
  // dehors du test de distance pour conserver les dérivées aux raccords.
  float earth(inout vec3 tone, float depth, float clumps, float strength) {
    float close = strength * (1. - smoothstep(8., 40., depth));
    vec2 grains = grit(vWorld.xz + vWorld.y*vec2(.31,-.42));
    tone *= 1. + close * (clumps*.29 + dot(grains,vec2(.36,.43)));
    return close * (clumps*.082 + dot(grains,vec2(.022,.002)));
  }
`

// Calculé avant l'éclairage : modifie la normale, prépare la teinte « surface ».
const near = 'float near = uDetail * (1. - smoothstep(8., 34., length(vViewPosition)));\n'
export const surface = {
  ground: `
    // Les masses végétales suivent la luminance de l'orthophoto. Le talus,
    // les pelouses et les coulées de calcaire ont des échelles distinctes.
    float steep = 1. - smoothstep(.59,.955,abs(dot(normal,viewMatrix[1].xyz)));
    vec2 p = vWorld.xz + vWorld.y*vec2(.31,-.42);
    float bands = grain(p*.0038);
    float stroke = grain(p*.016 + vWorld.y*.043);
    float broken = grain(p*.055);
    float facet = vColor.g-.5;
    float mark = bands*.36 + stroke*.40 + broken*.24 + facet*.17;
    float chalk = smoothstep(1095.,1335.,vWorld.y + 149.*(mark-.5) + 56.*steep);
    float light = dot(diffuseColor.rgb,vec3(.22,.68,.10));
    float forest = smoothstep(180.,370.,vWorld.y) * (1.-smoothstep(985.,1180.,vWorld.y));
    float dry = smoothstep(.04,.31,light + .28*(mark-.5) - .08*forest);
    vec3 fields = mix(vec3(.107,.183,.068),vec3(.47,.389,.121),dry);
    fields = mix(fields,mix(vec3(.037,.102,.069),vec3(.24,.32,.107),dry),forest*.85);
    vec3 soil = mix(vec3(.28,.158,.085),vec3(.58,.407,.221),smoothstep(.2,.82,mark));
    fields = mix(fields,soil,.8*smoothstep(.53,.87,mark+steep*.29));
    float stratum = smoothstep(.24,.76,mark + .11*sin(.74*vWorld.y + 4.*bands));
    vec3 stone = mix(vec3(.393,.399,.453),vec3(.811,.743,.635),stratum);
    stone = mix(stone,vec3(.26,.26,.31),.71*steep);
    float metres = vColor.r*16.;
    float bank = 1.-smoothstep(3.55,5.25,metres + (broken-.5)*.81 + .48*facet);
    vec3 verge = mix(soil*.87,vec3(.53,.45,.36),chalk);
    diffuseColor.rgb = mix(mix(fields,stone,chalk),verge,bank);
    // Cassures bicolores, filtrées par mipmap. Les pierres deviennent plus
    // claires au soleil et laissent de courtes touches bleues à leur pied.
    vec3 chips = texture2D(uScree,mat2(.041,.032,-.032,.041)*p).rgb;
    float rock = max(bank, max(chalk, steep));
    float speck = chips.r*.55 - chips.g*.73 - chips.b*.32;
    if (uDetail > .5) {
      vec3 small = texture2D(uScree, p*.128).rgb;
      speck += (small.r*.45 - small.g*.51 - small.b*.32) * (1.-smoothstep(9.,42.,vViewPosition.z));
    }
    float grainScale = (.34 + .66*rock)*(.47+.53*stroke);
    vec3 tone = vec3(.83 + .21*stroke + .12*broken + .14*facet + grainScale*speck);
    float relief = 0.;
    if (vViewPosition.z < 45.) relief = earth(tone, vViewPosition.z, broken-.45, .81+.19*rock);
    if (uDetail > .5) normal = bump(normal, -vViewPosition, relief);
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
      vec2 fine = grit(vWorld.xz*1.2);
      tone *= 1. + dot(fine,vec2(.21,.14))*near;
      normal = bump(normal, -vViewPosition, fine.x*.004*near*(1.-paint));
    }
    tone = mix(tone, vec3(1.08), paint);
  `,
  cobbles: near + `
    float polish = grain(vWorld.xz*.008);
    float height = smoothstep(.11,.38,diffuseColor.g);
    float dirt = smoothstep(.74, 1., abs(vMapUv.x-.5)*2. + .22*(polish-.5));
    vec3 tone = mix(vec3(.91+.21*polish), vec3(1.38,1.12,.78), dirt);
    if (uDetail > .5) normal = bump(normal, -vViewPosition, height*.018*near*transition);
  `,
  gravel: near + `
    vec2 gravel = texture2D(uNoise, vWorld.xz*.024).rg;
    float chalk = gravel.r;
    float rut = abs(fract(4.*vMapUv.x + .21*(chalk-.5))-.5);
    float edgeDust = smoothstep(.79,1.,abs(vMapUv.x-.5)*2. + .26*(chalk-.5));
    float stones = smoothstep(.71,.95,gravel.g + .17*(chalk-.45));
    vec3 tone = vec3(.86+.31*chalk+.13*rut - stones*(.12+edgeDust*.22));
    tone *= mix(vec3(1.),vec3(.78,.68,.54),edgeDust);
    if (uDetail > .5) {
      vec2 fine = grit(vWorld.xz);
      tone *= 1. + dot(fine,vec2(.27,.18))*near*transition;
      normal = bump(normal,-vViewPosition,(fine.x*.008 + rut*.013 + diffuseColor.r*.005)*near*transition);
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
    float relief = 0.;
    if ((uDetail > .5 || soil > .5) && vViewPosition.z < 100.) {
      vec2 uv = vWorld.xz*.019 + vWorld.y*vec2(.037,-.024);
      vec3 pigment = texture2D(uNoise,uv).rgb;
      float field = pigment.r-.5;
      float falloff = 1. - smoothstep(21.,100.,vViewPosition.z);
      float strata = sin(vWorld.y*1.35 + field*3.);
      tone *= 1. + (field*.22 + .078*strata*(rock+soil*slope))*falloff;
      // Éclaircies dans le feuillage, à partir de la lecture déjà faite
      // pour les grandes masses. La silhouette reste celle du maillage.
      float glade = (pigment.g-.59)*.35 + (pigment.b-.21)*.11;
      tone *= 1. + leafMask*falloff*glade*vec3(1.34,.93,.58);
      if (soil > .5) {
        float dry = smoothstep(.44,.62,pigment.r*.73+.27*pigment.g);
        float fibre = pigment.g-.42 + .33*(pigment.b-.5);
        vec3 pasture = mix(vec3(.82,.89,.92), vec3(1.13,1.056,.94), dry);
        tone *= mix(vec3(1.),pasture+.26*fibre,falloff);
        if (vViewPosition.z < 45.) {
          float clumps = uDetail > .5 ? grain(uv*5.7)-.45 : field;
          relief = earth(tone, vViewPosition.z, clumps, .84);
        }
      }
    }
    if (soil > .5 && uDetail > .5) normal = bump(normal, -vViewPosition, relief);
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
