import {
  Bone, BufferGeometry, Color, Float32BufferAttribute, Matrix4, Mesh, MeshStandardMaterial, Quaternion, Skeleton,
  SkinnedMesh, Vector3,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import riderURL from '../models/col-rider.glb?url'
import bikeURL from '../models/col-bike.glb?url'

// Le vestiaire et la course réutilisent les mêmes buffers et textures.
const limbs = new Set([5, 6, 8, 9, 12, 13, 15, 16])
let cache
export function loadModels() {
  const loader = new GLTFLoader()
  cache ??= Promise.all([loader.loadAsync(riderURL), loader.loadAsync(bikeURL)])
    .then(([human, bike]) => prepare(human.scene.children[0], bike.scene.children[0]))
    .catch(error => { cache = null; throw error })
  return cache
}

// Ajouter du volume dans la pose en T, avant le calcul des plis aux articulations.
// Les courbes s'annulent aux coudes, genoux et extrémités, sans toucher aux ancrages.
function sculptBody(positions) {
  function muscle(t, start, end) {
    return t > start && t < end ? Math.sin(Math.PI * (t - start) / (end - start)) ** 2 : 0
  }
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i)
    const w = Math.abs(x), side = Math.sign(x)
    if (y < 0) {
      const quad = muscle(-y, .035, .39)
      const calf = muscle(-y, .4, .76)
      const axis = side * (.094 - .128 * y)
      positions.setX(i, x + (x - axis) * (.085 * quad + .115 * calf))
      positions.setZ(i, z + (z - .038) * .095 * quad + (z - .09) * .16 * calf)
    } else if (y > .43 && w > .18) {
      const shoulder = muscle(w, .18, .32)
      const biceps = muscle(w, .225, .465)
      const forearm = muscle(w, .46, .655)
      const volume = .084 * shoulder + .145 * biceps + .115 * forearm
      positions.setY(i, y + (y - .54) * volume)
      positions.setZ(i, z + (z - (.07 - forearm * .027)) * volume)
    } else if (w < .18) {
      const chest = muscle(y, .28, .59) * (1 - (w / .18) ** 4)
      positions.setX(i, x * (1 + .058 * chest))
      positions.setZ(i, z + (z - .06) * chest * .074)
    }
  }
}

function prepare(human, bike) {
  const g = human.geometry
  // Couper le modèle au col du maillot. La tête et les mitaines sont animées
  // dans le même lot que le vélo, y compris pendant le chargement du GLB.
  const positions = g.attributes.position
  const body = []
  for (let i = 0; i < human.userData.bodyIndices; i += 3) {
    const a = g.index.getX(i), b = g.index.getX(i+1), c = g.index.getX(i+2)
    const y = (positions.getY(a) + positions.getY(b) + positions.getY(c)) / 3
    if (y < .625) body.push(a, b, c)
  }
  g.setIndex(body)
  sculptBody(positions)
  const { _joint, _blend } = g.attributes
  g.setAttribute('skinIndex', _joint)
  _blend.normalized = true
  g.setAttribute('skinWeight', _blend)
  g.deleteAttribute('_joint')
  g.deleteAttribute('_blend')
  // Les matrices intégrées aux extras du GLB passent de la pose en T au
  // repère local de chacun des 20 os de RiderPose (ordre des lignes).
  const inverses = human.userData.rest.map(values => new Matrix4().set(...values))
  // Aux hanches et aux genoux, interpoler les rotations avant de déformer
  // le cuissard. Une simple moyenne des positions aplatit la jambe pliée.
  const binds = inverses.map(m => new Quaternion().setFromRotationMatrix(new Matrix4().extractRotation(m)))
  const bends = human.userData.bends
  for (const [, child] of bends) {
    const pivot = new Vector3().setFromMatrixPosition(inverses[child].clone().invert())
    inverses.push(new Matrix4().makeTranslation(pivot.negate()))
  }
  // La seconde partie de l'index contient les pièces fixes de la version téléchargeable.
  bike.geometry.setAttribute('position', bike.geometry.attributes._fit)
  bike.geometry.deleteAttribute('_fit')
  bike.geometry.computeBoundingSphere()
  bike.geometry.setDrawRange(0, bike.userData.frameIndices)
  for (const source of [human, bike]) {
    const rough = new Float32Array(source.geometry.attributes.position.count)
    rough.fill(source === bike ? .40 : .86)
    source.geometry.setAttribute('rough', new Float32BufferAttribute(rough, 1))
    source.material.map.anisotropy = 4
  }
  return (parent, kit) => {
    const colors = {}
    function setKit(next) {
      for (const key of ['jersey', 'stripe', 'bib', 'shoes', 'skin']) {
        colors[key] ??= { value: new Color() }
        colors[key].value.set(next[key])
      }
    }
    setKit(kit)
    const rider = new SkinnedMesh(instanceGeometry(g), material(human, parent, colors, true))
    const frame = new Mesh(instanceGeometry(bike.geometry), material(bike, parent, colors, false))
    for (const model of [rider, frame]) {
      model.castShadow = model.receiveShadow = true
      parent.add(model)
    }
    rider.boundingSphere = parent.boundingSphere.clone()
    const bones = inverses.map(() => new Bone())
    rider.add(...bones)
    rider.bind(new Skeleton(bones, inverses), new Matrix4())
    const pose = parent.skeleton.bones
    const x = new Vector3(), y = new Vector3(), z = new Vector3()
    const basis = new Matrix4(), rotation = new Quaternion()
    return {
      setKit,
      update() {
        for (let i = 4; i < pose.length; i++) {
          const bone = bones[i], target = pose[i]
          bone.position.copy(target.position)
          bone.scale.copy(target.scale)
          if (limbs.has(i)) {
            // Les articulations de COL donnent l'axe du membre. Stabiliser le roulis
            // autour de cet axe évite de retourner les mollets en bas du pédalage.
            y.set(0, 1, 0).applyQuaternion(target.quaternion)
            z.set(1, 0, 0).cross(y).normalize()
            x.crossVectors(y, z)
            bone.quaternion.setFromRotationMatrix(basis.makeBasis(x, y, z))
          } else bone.quaternion.copy(target.quaternion)
        }
        for (let i = 0; i < bends.length; i++) {
          const [a, b] = bends[i]
          const helper = bones[pose.length + i]
          helper.position.copy(bones[b].position)
          rotation.multiplyQuaternions(bones[b].quaternion, binds[b])
          helper.quaternion.multiplyQuaternions(bones[a].quaternion, binds[a]).slerp(rotation, .5)
        }
      },
      dispose() {
        rider.skeleton.dispose()
        parent.remove(rider, frame)
        for (const mesh of [rider, frame]) {
          mesh.geometry.dispose()
          mesh.material.map.dispose()
          mesh.material.dispose()
        }
      },
    }
  }
}

// Le vestiaire et la course ont chacun leur contexte WebGL. Partager les
// tableaux CPU et les images, avec une durée de vie GPU par instance.
function instanceGeometry(source) {
  const g = new BufferGeometry()
  g.setIndex(source.index)
  for (const [key, attribute] of Object.entries(source.attributes)) g.setAttribute(key, attribute)
  g.setDrawRange(source.drawRange.start, source.drawRange.count)
  return g
}

function material(source, parent, colors, human) {
  const mat = new MeshStandardMaterial({
    map: source.material.map.clone(), flatShading: true, roughness: human ? .78 : .38,
  })
  const base = parent.material
  mat.customProgramCacheKey = () => base.customProgramCacheKey() + (human ? '-athlete' : '-bike')
  mat.onBeforeCompile = shader => {
    base.onBeforeCompile(shader)
    if (!human) return
    shader.uniforms.colPrint = { value: base.map }
    Object.assign(shader.uniforms, colors)
    shader.vertexShader = 'varying vec3 vRest;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vRest = position;')
    shader.fragmentShader = 'uniform sampler2D colPrint; varying vec3 vRest; uniform vec3 jersey, stripe, bib, shoes, skin;\n' +
      shader.fragmentShader.replace('#include <map_fragment>', `
        #include <map_fragment>
        vec3 tex = diffuseColor.rgb;
        float bright = max(tex.r, max(tex.g, tex.b));
        float yellow = smoothstep(.025,.25, min(tex.r,tex.g)-tex.b) * smoothstep(.38,.72,tex.g/max(.001,tex.r));
        float arm = abs(vRest.x);
        // La texture contient déjà les ombres de peau. Isoler les tons chauds
        // avant de colorer la tenue afin de garder chaussettes et gants intacts.
        float flesh = smoothstep(.045,.15,tex.r - tex.g) * (1. - smoothstep(.45,.72,tex.g/max(.001,tex.r)));
        diffuseColor.rgb = mix(tex, skin * clamp(tex.r / .51, .38, 1.38), flesh);
        if (vRest.y > .4 && arm > .115 && arm < .34) {
          diffuseColor.rgb = (arm>.297 && arm<.322 ? stripe : jersey) * (.58+.52*bright);
        }
        else if (vRest.y < -.843) diffuseColor.rgb = shoes * bright;
        else if (vRest.y > -.31 && abs(vRest.x)<.225) {
          float navy = smoothstep(.01,.05,tex.b-tex.r);
          diffuseColor.rgb = mix(diffuseColor.rgb, (vRest.y>.18 ? stripe : bib) * (.55+bright*4.), navy);
          vec3 printColor = texture2D(colPrint, vec2(.5+vRest.x, (vRest.y-.045)*1.62)).rgb;
          float back = smoothstep(.055,.105,vRest.z) * smoothstep(.115,.155,vRest.y);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(jersey,printColor,back)*bright, yellow);
        }
      `)
  }
  return mat
}
