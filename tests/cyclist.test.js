import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { BIKE_MODELS, resolveKit } from '../src/customization/catalog.js'
import { Cyclist } from '../src/world/cyclist.js'
import { CRANK } from '../src/world/bicycle.js'
import { DROP, GRIP, WRIST } from '../src/world/cockpit.js'
import { FOREARM } from '../src/world/pose.js'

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
