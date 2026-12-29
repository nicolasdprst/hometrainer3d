import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  powerTargetStatus, stepTargetWatts, WORKOUTS, workoutById, workoutProfileSvg, workoutProgress,
} from '../src/simulation/workouts.js'
import { circuits } from '../src/simulation/circuits.js'
import { DemoSource, Ride } from '../src/simulation/ride.js'

test('bibliothèque · toutes les séances ont une durée cohérente et un identifiant unique', () => {
  const ids = new Set()
  for (const w of WORKOUTS) {
    assert.ok(!ids.has(w.id), `Doublon ${w.id}`)
    ids.add(w.id)
    const sum = w.steps.reduce((acc, s) => acc + s.duration, 0)
    assert.equal(w.duration_seconds, sum)
    assert.equal(workoutById(w.id), w)
  }
  assert.equal(workoutById('inexistant'), null)
})

test('progression · suivi des intervalles et temps restant', () => {
  const w = workoutById('sweetspot')
  assert.ok(w)
  const start = workoutProgress(w, 0)
  assert.equal(start.index, 0)
  assert.equal(start.step.desc, 'Échauffement')
  assert.equal(start.stepRemaining, 600)
  assert.equal(start.totalRemaining, w.duration_seconds)
  assert.equal(start.finished, false)

  const mid = workoutProgress(w, 650)
  assert.equal(mid.index, 1)
  assert.equal(mid.step.desc, 'Sweet Spot 1')
  assert.equal(mid.stepElapsed, 50)
  assert.equal(mid.stepRemaining, 550)

  const done = workoutProgress(w, w.duration_seconds + 120)
  assert.equal(done.finished, true)
  assert.equal(done.totalRemaining, 0)
  assert.equal(done.progress, 1)
})

test('objectif de puissance · vert dans la cible, rouge hors cible, neutre sur test FTP', () => {
  const w = workoutById('sweetspot')
  const target = stepTargetWatts(w.steps[1], 250) // 0.90 * 250 = 225 W
  assert.equal(target, 225)
  assert.equal(powerTargetStatus(225, target), 'ok')
  assert.equal(powerTargetStatus(245, target), 'ok') // +20 W <= 23 W (10%)
  assert.equal(powerTargetStatus(180, target), 'off')
  assert.equal(powerTargetStatus(280, target), 'off')
  assert.equal(powerTargetStatus(null, target), null)
  assert.equal(powerTargetStatus(225, null), null)
  assert.equal(powerTargetStatus(225, target, true), null)
})

test('svg et enregistrement · profil SVG et métadonnées de séance dans Ride', () => {
  const w = workoutById('discovery15')
  const svg = workoutProfileSvg(w, 0.5)
  assert.ok(svg.includes('<svg'))
  assert.ok(svg.includes('<line'))

  const ride = new Ride(circuits[0], { body: 70, bike: 8, count: 0, workout: w, profile: { ftp_watts: 200 } }, new DemoSource(150))
  ride.advance(12)
  assert.ok(Math.abs(ride.workoutTime - 12) < 1e-6)
  const { summary } = ride.recorder.finish(ride)
  assert.equal(summary.workout_id, 'discovery15')
  assert.equal(summary.workout_name, 'COL. · Découverte 15 minutes')
})

