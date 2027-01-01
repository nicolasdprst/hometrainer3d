import { Quaternion, Vector3 } from 'three'
import { clamp, damp, mix } from '../math.js'
import { BB, CRANK, SIGNS, CAGE, CAGE_ANGLE } from './bicycle.js'
import { DROP, GRIP, WRIST } from './cockpit.js'

export const THIGH = .45, SHIN = .443, HUMERUS = .298, FOREARM = .269
export const HEAD = [0, .452, -.545]
export const SHOULDER = [.18, .318, -.412]
export { CAGE }
const up = new Vector3(0, 1, 0)
const axis = new Vector3(), bend = new Vector3(), joint = new Vector3(), direction = new Vector3()
const hip = new Vector3(), ankle = new Vector3(), shoulder = new Vector3(), hand = new Vector3()
const nozzle = new Vector3(), wrist = new Vector3(), grasp = new Quaternion()
// Axe des doigts autour du bidon et paume sur sa face gauche.
const bottleGrip = new Quaternion(-.5, .5, .5, .5)
const smooth = (t, a, b) => {
  const x = clamp((t - a) / (b - a), 0, 1)
  return x * x * (3 - 2 * x)
}

function orient(bone, from, to, length) {
  bone.position.copy(from)
  direction.subVectors(to, from)
  const size = direction.length()
  bone.scale.y = size / length
  bone.quaternion.setFromUnitVectors(up, direction.divideScalar(size || 1))
}

// Trouver le coude ou le genou par l'intersection des deux sphères
// centrées aux extrémités du membre. Les mains et pieds restent attachés.
function limb(first, second, base, tip, a, b, x, y, z) {
  axis.subVectors(tip, base)
  const distance = Math.max(.001, axis.length())
  axis.divideScalar(distance)
  bend.set(x, y, z)
  bend.addScaledVector(axis, -bend.dot(axis)).normalize()
  const offset = (a * a - b * b + distance * distance) / (2 * distance)
  const radius = Math.sqrt(Math.max(0, a * a - offset * offset))
  joint.copy(base).addScaledVector(axis, offset).addScaledVector(bend, radius)
  orient(first, base, joint, a)
  orient(second, joint, tip, b)
}

// Axe de la cheville dans la chaussure, mesuré depuis la cale du GLB.
export const ANKLE = [0, .084, .106]

function leg(bones, start, sign, phase, pelvis, standing, cadenceFactor, load) {
  const shoe = bones[start + 2]
  // Phase locale, zéro au point haut de chaque pédale. Le talon descend
  // pendant la poussée et se relève progressivement au retour.
  const turn = sign > 0 ? phase : phase + Math.PI
  const amplitude = (.205 + .044 * load) * cadenceFactor
  const angle = -.115 - .102 * cadenceFactor - .202 * standing
    + amplitude * (Math.sin(turn + .19) - .16 * Math.cos(2 * turn - .54))
  shoe.position.set(sign * .1, BB[1] + CRANK * Math.cos(turn), BB[2] - CRANK * Math.sin(turn))
  shoe.rotation.x = angle
  ankle.fromArray(ANKLE).applyQuaternion(shoe.quaternion).add(shoe.position)
  hip.copy(pelvis.position)
  hip.x += sign * .091
  limb(bones[start], bones[start + 1], hip, ankle, THIGH, SHIN, sign * .058, 0, -1)
}

export class RiderPose {
  constructor(bones, detail) {
    this.bones = bones
    this.cage = CAGE
    this.detail = detail
    this.cadenceFactor = 0
    this.stand = this.sprint = this.coast = this.drink = this.sway = 0
    this.strain = this.park = this.crank = 0
    this.nextDrink = 42
  }

  // Variation visuelle autour du profil par défaut, sans changer les
  // longueurs des segments ni les points de contact avec le vélo.
  setBuild(kg) {
    if (kg === this.buildKg) return
    this.buildKg = kg
    const size = Math.tanh((kg - 75) / 37)
    this.chestWidth = 1 + .132 * size
    this.chestDepth = 1 + .085 * size
    this.bones[19].scale.set(1 + .093 * size, 1, 1 + .095 * size)
    for (const [index, amount] of [[5,.15],[8,.15],[6,.086],[9,.086],
      [12,.14],[15,.14],[13,.079],[16,.079]]) {
      const { scale } = this.bones[index]
      scale.x = scale.z = 1 + amount * size
    }
  }

  update(rider, dt, time, lean) {
    const { cadence, crank, speed, road, watts } = rider
    const { bones } = this
    const body = rider.body ?? rider.mass - 8.5
    this.setBuild(Number.isFinite(rider.body) ? rider.body : 75)
    const climbing = clamp(road.grade / 7, 0, 1)
    const threshold = clamp(body * (4.15 - climbing * .73), 240, 380)
    const sprintWatts = clamp(body * 6.05, 395, 545)
    const strong = watts >= threshold * (this.strong ? .86 : 1) && cadence > 15
    const attack = watts >= sprintWatts * (this.attack ? .86 : 1) && cadence > 50
    this.strong = strong
    this.attack = attack
    if (this.detail && this.drink === 0 && time >= this.nextDrink && !strong && speed > 3 &&
        watts < threshold * .91 && Math.abs(road.curve) * speed < .09 && road.grade < 7) {
      this.drink = .001
      this.nextDrink = time + 225
    }
    if (this.drink) {
      // Si l'effort reprend, raccourcir la gorgée et ranger le bidon.
      if (strong && this.drink > 2.35 && this.drink < 4.1) this.drink = 4.1
      this.drink += dt * (strong ? 2 : 1)
      if (this.drink >= 6.5) this.drink = 0
    }
    const stand = this.stand = damp(this.stand, strong && !this.drink ? 1 : 0, 4.1, dt)
    const sprint = this.sprint = damp(this.sprint, attack && !this.drink ? 1 : 0, 3.7, dt)
    const coast = this.coast = damp(this.coast, watts < 10 && speed > 9 ? 1 : 0, 2.6, dt)
    const reach = smooth(this.drink, 0, .87) - smooth(this.drink, 5.63, 6.5)
    const lift = smooth(this.drink, .88, 2.42) - smooth(this.drink, 4.08, 5.62)
    const sip = smooth(this.drink, 2.12, 2.68) - smooth(this.drink, 3.88, 4.38)
    const lower = reach * (1 - lift)
    const effort = clamp(cadence / 84, 0, 1.22)
    this.cadenceFactor = damp(this.cadenceFactor, smooth(cadence, 0, 60), 7, dt)
    const beat = Math.sin(crank + .13) * effort
    const strain = this.strain = damp(this.strain, clamp(watts / threshold, 0, 1.3), 1.2, dt)
    // Roue libre : les manivelles se placent à l'horizontale.
    const level = Math.PI / 2 + Math.round((crank - Math.PI / 2) / Math.PI) * Math.PI
    this.park = damp(this.park, cadence < 5 ? level - crank : 0, 5, dt)
    const pedal = this.crank = crank + this.park
    // Coup d'œil par-dessus l'épaule, de temps en temps et hors effort.
    const cycle = (time + (rider.phase || 0) * 7) % 23
    const glance = this.detail && !strong && !this.drink && !coast && cycle < 1.8
      ? Math.sin(Math.PI * cycle / 1.8) ** 2 : 0
    const breath = Math.sin(time * (rider.index == null ? 2.77 : 2.25) + (rider.phase || 0))
    const rock = beat * (.011 + .072 * stand + .026 * sprint)
    this.sway = rock
    const torso = bones[4], head = bones[11], bottle = bones[18], pelvis = bones[19]
    pelvis.position.set(rock * .68 - .01 * lower,
      1.052 + .069 * stand + (.004 - .027 * stand) * Math.cos(2 * crank) * effort,
      .179 - .105 * stand - .021 * sprint - .018 * lower)
    pelvis.rotation.z = -.37 * rock
    torso.position.copy(pelvis.position)
    torso.rotation.set(.012 + climbing * .06 - .386 * sprint - .3 * coast - .385 * lower
      + .123 * lift + .009 * breath + .014 * Math.cos(2 * crank) * effort,
    -.018 * Math.cos(crank) * effort - .105 * stand * beat + .095 * lift,
    -.32 * lean - .036 * beat - 1.64 * rock + .197 * lower + .053 * lift, 'ZXY')
    head.position.fromArray(HEAD).applyQuaternion(torso.quaternion).add(torso.position)
    // La cage thoracique se gonfle plus fort quand l'effort monte.
    const chest = breath * (.008 + .02 * strain)
    torso.scale.set(this.chestWidth + chest, 1, this.chestDepth + chest)
    head.rotation.set(-.08 + .22 * coast - .09 * strain * strain - .106 * sprint - .24 * lower + .19 * sip + .017 * breath,
      clamp(-road.curve * speed * 1.8, -.33, .33) + .28 * lift + .026 * Math.sin(time * 1.71) + 1.05 * glance,
      -.75 * rock - .22 * lean + .053 * sip, 'YXZ')
    // Stabiliser le regard pendant la comparaison des visages dans le vestiaire.
    if (rider.portrait) head.rotation.set(-.055, 0, 0)
    if (this.detail) {
      // Le point supérieur du bidon rejoint la bouche. La main, elle,
      // reste sur le corps du bidon pendant sa sortie et son retour.
      nozzle.set(0, -.045, -.094).applyQuaternion(head.quaternion).add(head.position)
      bottle.rotation.set(mix(CAGE_ANGLE, 1.32 + .55 * sip, lift), .16 * sip, -.38 * sip, 'YXZ')
      direction.set(0, .112, 0).applyQuaternion(bottle.quaternion)
      bottle.position.fromArray(this.cage).lerp(nozzle.sub(direction), lift)
      bottle.position.x -= .347 * Math.sin(Math.PI * lift)
      bottle.position.z -= .085 * Math.sin(Math.PI * lift)
    }
    for (const sign of SIGNS) {
      leg(bones, sign < 0 ? 5 : 8, sign, pedal, pelvis, stand, this.cadenceFactor, Math.min(1, strain))
      const arm = sign < 0 ? 12 : 15
      shoulder.fromArray(SHOULDER)
      shoulder.x *= sign
      shoulder.applyQuaternion(torso.quaternion).add(torso.position)
      const drop = smooth(Math.max(sprint, coast), sign < 0 ? .02 : .26, sign < 0 ? .78 : .98)
      const glove = bones[arm + 2]
      hand.set(sign * (mix(GRIP[0], DROP[0], drop) + .064 * Math.sin(Math.PI * drop)),
        mix(GRIP[1], DROP[1], drop), mix(GRIP[2], DROP[2], drop))
      glove.rotation.set(mix(-.045, -.19, drop), -.04 * sign, -.13 * sign)
      const grab = sign < 0 ? reach : 0
      if (grab > 0) {
        hand.lerp(bottle.position, grab)
        hand.x -= .015 * grab + .115 * Math.sin(grab * Math.PI)
        glove.quaternion.slerp(grasp.multiplyQuaternions(bottle.quaternion, bottleGrip), grab)
      }
      glove.position.copy(hand)
      wrist.fromArray(WRIST).applyQuaternion(glove.quaternion).add(hand)
      limb(bones[arm], bones[arm + 1], shoulder, wrist, HUMERUS, FOREARM,
        sign * (.42 + .33 * stand + .63 * grab), -.72 - .62 * grab, .87)
    }
    return rock
  }
}
