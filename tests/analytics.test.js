import test from 'node:test'
import assert from 'node:assert/strict'
import { analyze } from '../src/sessions/analytics.js'

test('les efforts incluent la première seconde et respectent les durées exactes', () => {
  const time = Array.from({ length: 60 }, (_, i) => i + 1)
  const watts = time.map(t => t === 1 ? 500 : 200)
  const { efforts } = analyze({ time, watts })
  assert.equal(efforts[5], 260)
  assert.equal(efforts[60], 205)
  assert.equal(efforts[300], null)
  assert.equal(analyze({ time: [.4], watts: [100] }).weight, .4)
  assert.equal(analyze({ time: [2, 6], watts: [100, 200] }).efforts[5], 180)
})

test('les efforts excluent les coupures et demandent 80 % de mesures', () => {
  const effort = (time, watts) => analyze({ time, watts }).efforts[5]
  assert.equal(effort([1, 2, 13, 14, 15, 16], Array(6).fill(200)), null)
  assert.equal(effort([1, 5], [null, 200]), 200)
  assert.equal(effort([2, 5], [null, 200]), null)
})
