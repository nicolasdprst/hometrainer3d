import test from 'node:test'
import assert from 'node:assert/strict'
import { Color, Vector3 } from 'three'
import { BIKE_MODELS, SLOTS, resolveKit } from '../src/customization/catalog.js'
import { Cyclist } from '../src/world/cyclist.js'
import { CRANK } from '../src/world/bicycle.js'
import { DROP, GRIP, WRIST } from '../src/world/cockpit.js'
import { ANKLE, FOREARM, SHIN } from '../src/world/pose.js'

test('Le maillot suit la tenue choisie et sa texture reste limitée au torse', () => {
  const rider = new Cyclist(resolveKit({ jersey: 'jersey-lagoon' }))
  const { geometry, material } = rider.mesh
  const { uv, skinIndex } = geometry.attributes
  const { data, width } = material.map.image
  const pixel = (width * 112 + 306) * 4
  assert.deepEqual([...data.slice(pixel, pixel + 3)], [31, 143, 185])
  assert.equal(uv.count, skinIndex.count)
  let mapped = 0
  for (let i = 0; i < uv.count; i++) {
    if (uv.getX(i) || uv.getY(i)) {
      assert.equal(skinIndex.getX(i), 4)
      mapped++
    }
  }
  assert.ok(mapped > 0)
  rider.dispose()
  const bot = new Cyclist(resolveKit({}), false)
  assert.equal(bot.mesh.material.map, null)
  bot.dispose()
})

test('Les chaussures suivent les pédales sur un tour complet, assis et en danseuse', () => {
  const rider = new Cyclist()
  const road = { x: 0, y: 0, z: 0, grade: 4, curve: .01, dx: 0, dz: -1 }
  for (const watts of [150, 550]) {
    for (let i = 0; i < 24; i++) {
      rider.update({ road, crank: i * Math.PI / 12, wheel: i, speed: 9, watts, body: 75, cadence: 90 }, .05)
      for (const side of [-1, 1]) {
        const pedal = new Vector3(side * .1, side * CRANK, 0)
          .applyQuaternion(rider.crank.quaternion).add(rider.crank.position)
        const shoe = rider.mesh.skeleton.bones[side < 0 ? 7 : 10]
        assert.ok(shoe.position.distanceTo(pedal) < 1e-6)
      }
    }
  }
  rider.dispose()
})

test('Le profil change les jantes et le cadre sans déplacer les axes ni perdre la couleur', () => {
  const look = { bike: 'bike-ivory' }
  const original = resolveKit(look)
  assert.equal(original.model.id, 'road')
  assert.equal(resolveKit({ bikeModel: 'inconnu' }).model, original.model)
  const rider = new Cyclist(original)
  const axes = rider.wheels.map(w => w.position.clone())
  for (const bikeModel of ['road', 'climb', 'aero', 'chrono', 'road']) {
    const kit = resolveKit({ ...look, bikeModel })
    const previous = rider.mesh.geometry
    let disposed = false
    previous.addEventListener('dispose', () => { disposed = true })
    rider.setKit(kit)
    const { geometry } = rider.mesh
    if (previous !== geometry) assert.ok(disposed)
    assert.equal(rider.kit.frame, original.frame)
    assert.equal(rider.kit.model.id, bikeModel)
    assert.deepEqual(rider.wheels.map(w => w.position), axes)
    assert.ok(geometry.attributes.position.array.every(Number.isFinite))
    assert.ok(geometry.index.array.every(i => i < geometry.attributes.position.count))
    const { skinIndex, position } = geometry.attributes
    for (const [bone, depth] of [[1, kit.model.front], [2, kit.model.rear]]) {
      const expected = depth === null ? .115 : .342 - .023 - depth / 1000
      let matching = 0
      for (let i = 0; i < position.count; i++) {
        if (skinIndex.getX(i) !== bone) continue
        const radius = Math.hypot(position.getY(i), position.getZ(i))
        if (Math.abs(radius - expected) < 1e-6) matching++
      }
      assert.ok(matching > 0, 'Rayon de jante ou graphisme de roue pleine absent')
    }
    assert.deepEqual(rider.mesh.skeleton.bones[18].position.toArray(), rider.pose.cage)
  }
  rider.dispose()
})

test('Les deux poignets suivent les prises du cintre sur chaque vélo', () => {
  const road = { x: 0, y: 0, z: 0, grade: 0, curve: 0, dx: 0, dz: -1 }
  for (const { id } of BIKE_MODELS) {
    const rider = new Cyclist(resolveKit({ bikeModel: id }))
    const { bones } = rider.mesh.skeleton
    for (const [watts, target] of [[150, GRIP], [650, DROP], [150, GRIP], [0, DROP]]) {
      for (let i = 0; i < 50; i++) {
        rider.update({ road, crank: i * .4, wheel: i, speed: 12, watts, body: 75, cadence: watts ? 90 : 0 }, .05)
        for (const side of [-1, 1]) {
          const index = side < 0 ? 14 : 17
          const hand = bones[index], arm = bones[index - 1]
          const wrist = new Vector3(...WRIST).applyQuaternion(hand.quaternion).add(hand.position)
          const end = new Vector3(0, FOREARM * arm.scale.y, 0).applyQuaternion(arm.quaternion).add(arm.position)
          assert.ok(end.distanceTo(wrist) < 1e-6, id)
          if (i === 49) {
            const grip = new Vector3(side * target[0], target[1], target[2])
            assert.ok(hand.position.distanceTo(grip) < 1e-6, id)
          }
        }
      }
    }
    rider.dispose()
  }
})

test('Le casque et les lunettes restent visibles après chargement et changement de tenue', () => {
  const rider = new Cyclist(resolveKit({}))
  // Simuler le passage au lot qui reste affiché une fois le GLB chargé.
  rider.models = { setKit() {}, dispose() {} }
  for (const { id } of SLOTS.helmet.items) {
    const kit = resolveKit({ helmet: id })
    rider.setKit(kit)
    const g = rider.mesh.geometry
    const { color, skinIndex, rough } = g.attributes
    const expected = new Color(kit.helmet)
    const sample = new Color()
    let shell = 0, lens = 0
    for (const i of g.index.array.subarray(0, g.userData.ranges[0])) {
      if (skinIndex.getX(i) !== 11) continue
      sample.fromBufferAttribute(color, i)
      if (sample.getHex() === expected.getHex()) shell++
      if (sample.b > .2 && rough.getX(i) < .15) lens++
    }
    assert.ok(shell > 0 && lens > 0, id)
  }
  rider.dispose()
})

test('Les chevilles fléchissent en opposition et les tibias rejoignent les chaussures', () => {
  const rider = new Cyclist()
  const { bones } = rider.mesh.skeleton
  const road = { x: 0, y: 0, z: 0, grade: 0, curve: 0, dx: 0, dz: -1 }
  const steps = 120
  for (const watts of [150, 600]) {
    const angles = [[], []]
    for (let i = 0; i <= steps; i++) {
      const crank = i * 2 * Math.PI / steps
      rider.update({ road, crank, wheel: 0, speed: 9, watts, body: 75, cadence: 90 }, i ? 1/180 : 20, 4)
      for (const [side, index] of [7, 10].entries()) {
        const shoe = bones[index], shin = bones[index - 1]
        const joint = new Vector3(...ANKLE).applyQuaternion(shoe.quaternion).add(shoe.position)
        const end = new Vector3(0, SHIN, 0).applyQuaternion(shin.quaternion).add(shin.position)
        assert.ok(joint.distanceTo(end) < 1e-6)
        const angle = shoe.rotation.x
        if (i) assert.ok(Math.abs(angle - angles[side][i-1]) < .02)
        angles[side].push(angle)
      }
    }
    const [left, right] = angles
    assert.ok(right[steps/4] - right[3*steps/4] > .4)
    for (let i = 0; i < steps; i++) {
      assert.ok(Math.abs(right[i] - left[(i+steps/2) % steps]) < 1e-6)
    }
  }
  rider.dispose()
})

test('Le gabarit suit le poids du cycliste sans déplacer les prises ni les cales', () => {
  const rider = new Cyclist()
  const road = { x: 0, y: 0, z: 0, grade: 0, curve: 0, dx: 0, dz: -1 }
  const state = { road, crank: 1, wheel: 0, speed: 8, watts: 120, cadence: 80 }
  const { bones } = rider.mesh.skeleton
  const mesh = rider.mesh.geometry
  const sample = (body, mass = body + 9) => {
    rider.update({ ...state, body, mass }, 0, 3)
    return {
      widths: [4, 5, 6, 8, 9, 12, 13, 15, 16, 19].map(i => bones[i].scale.x),
      contacts: [7, 10, 14, 17].map(i => bones[i].position.clone()),
    }
  }
  const normal = sample(75)
  const light = sample(45)
  const heavy = sample(120)
  normal.widths.forEach((value, i) => {
    assert.ok(.84 < light.widths[i] && light.widths[i] < value)
    assert.ok(value < heavy.widths[i] && heavy.widths[i] < 1.16)
  })
  assert.deepEqual(light.contacts, heavy.contacts)
  assert.deepEqual(sample(75, 110), normal)
  assert.equal(rider.mesh.geometry, mesh)
  rider.dispose()
})

test('Le portrait reste personnalisable après le chargement du modèle de course', () => {
  const rider = new Cyclist(resolveKit({}))
  rider.models = { setKit() {}, dispose() {} }
  const shapes = new Set()
  for (const face of ['face-oval', 'face-square', 'face-round', 'face-fine']) {
    rider.setKit(resolveKit({ face, helmet: 'helmet-sand' }))
    const { position, skinIndex } = rider.mesh.geometry.attributes
    let width = 0, minZ = Infinity, maxZ = -Infinity
    for (let i = 0; i < position.count; i++) {
      if (skinIndex.getX(i) !== 11) continue
      if (position.getY(i) < -.055) width = Math.max(width, position.getX(i))
      minZ = Math.min(minZ, position.getZ(i))
      maxZ = Math.max(maxZ, position.getZ(i))
    }
    assert.ok(maxZ - minZ < .245)
    shapes.add(width)
  }
  assert.equal(shapes.size, 4)
  for (const cut of ['cut-short', 'cut-medium', 'cut-curls', 'cut-shaved']) {
    const previous = rider.mesh.geometry
    rider.setKit(resolveKit({ cut, hair: 'hair-copper', skin: 'skin-ebony' }))
    const g = rider.mesh.geometry
    assert.notEqual(g, previous)
    assert.equal(g.drawRange.count, g.userData.ranges[0])
    assert.ok(g.attributes.position.array.every(Number.isFinite))
    assert.ok(g.attributes.color.array.every(Number.isFinite))
  }
  rider.dispose()
})
