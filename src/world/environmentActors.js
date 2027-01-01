import { contactPlane } from './contact.js'
import { AnimationMixer, Group, Mesh, Quaternion, Vector3 } from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'

// Les deux clips bouclent sur place. Aucun mouvement de racine à ajouter.
function grazing(model, clips) {
  const mixer = new AnimationMixer(model)
  const actions = ['Idle', 'Eating'].map(name =>
    mixer.clipAction(clips.find(clip => clip.name.split('|').at(-1) === name)))
  let state, remaining
  return {
    reset(phase) {
      mixer.stopAllAction()
      state = phase < .5 ? 0 : 1
      const action = actions[state].reset().play()
      action.time = phase * action.getClip().duration
      remaining = 2 + phase * 5
      mixer.update(0)
    },
    update(dt) {
      remaining -= dt
      if (remaining <= 0) {
        actions[state].fadeOut(.5)
        state = 1 - state
        actions[state].reset().fadeIn(.5).play()
        remaining = actions[state].getClip().duration
      }
      mixer.update(dt)
    },
    dispose() {
      mixer.stopAllAction()
      mixer.uncacheRoot(model)
    },
  }
}

// Les deux rigs sont en T, visage vers +Z. Convertir les rotations autour
// des axes du personnage vers les axes locaux de chaque articulation.
function cheer(model) {
  model.updateMatrixWorld(true)
  const z = new Vector3(0, 0, 1), y = new Vector3(0, 1, 0)
  function joint(name) {
    const bone = model.getObjectByName(name)
    const parent = bone.parent.getWorldQuaternion(new Quaternion()).invert()
    const rest = bone.getWorldQuaternion(new Quaternion())
    const rotation = new Quaternion(), forward = new Quaternion()
    return (lift, turn) => {
      rotation.setFromAxisAngle(z, lift).multiply(forward.setFromAxisAngle(y, turn))
      bone.quaternion.copy(parent).multiply(rotation).multiply(rest)
    }
  }
  const arms = ['L', 'R'].map(name => ({
    upper: joint('UpperArm' + name), lower: joint('LowerArm' + name),
  }))
  let time
  function update(dt) {
    time += dt
    const swing = Math.sin(time * 5)
    for (let i = 0; i < 2; i++) {
      const sign = i ? -1 : 1
      const amount = i ? .5 + .5 * Math.sin(time * 1.15) : 1
      arms[i].upper(sign * (-1.28 + amount * (1.84 + .12 * swing)), -sign * .18)
      arms[i].lower(sign * amount * (.92 + .28 * swing), -sign * (.08 + amount * .13))
    }
  }
  return {
    reset(phase) { time = phase * 9; update(0) },
    update,
    dispose() {},
  }
}

function createActor(template, contact) {
  const model = clone(template.scene)
  const root = new Group()
  root.add(model)
  const animation = template.clips.length ? grazing(model, template.clips) : cheer(model)
  let shadow, body
  model.traverse(o => { if (o.isSkinnedMesh) body = o })
  if (contact) {
    shadow = new Mesh(contactPlane(), contact)
    shadow.rotation.x = -Math.PI / 2
    root.add(shadow)
  }
  return { root, animation, template, shadow, body }
}

// Un exemplaire par squelette visible, réutilisé après le passage du vélo.
export class EnvironmentActors {
  active = new Set()

  show(batch, group, high) {
    if (!batch.template || !batch.visible) return
    batch.actors ??= []
    while (batch.actors.length < batch.items.length && this.active.size < (high ? 12 : 5)) {
      const p = batch.items[batch.actors.length]
      const actor = batch.template.pool.pop() ?? createActor(batch.template, this.contact)
      actor.root.name = p.id
      actor.root.position.fromArray(p.position)
      actor.root.rotation.y = p.yaw
      actor.root.scale.setScalar(p.height)
      if (actor.shadow) {
        const animal = p.id.startsWith('animals_pack/')
        actor.shadow.scale.set(animal ? .85 : .49, animal ? 1.94 : .38, 1)
        actor.shadow.position.y = .054 / p.height
      }
      actor.animation.reset(p.phase)
      group.add(actor.root)
      this.active.add(actor)
      batch.actors.push(actor)
    }
    for (const actor of batch.actors) {
      actor.moving = batch.distance < (high ? 57 : 36)
      actor.body.castShadow = high && batch.distance < 24 && batch.id.startsWith('animals_pack/')
    }
  }

  hide(batch) {
    for (const actor of batch.actors ?? []) {
      this.active.delete(actor)
      actor.root.removeFromParent()
      actor.template.pool.push(actor)
    }
    batch.actors = null
  }

  update(dt) {
    if (dt > 0) for (const actor of this.active) if (actor.moving) actor.animation.update(dt)
  }
}

export function disposeActors(template) {
  for (const actor of template.pool) {
    actor.shadow?.geometry.dispose()
    actor.animation.dispose()
    actor.root.traverse(node => node.skeleton?.dispose())
  }
}
