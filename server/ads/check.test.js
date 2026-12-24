import test from 'node:test'
import assert from 'node:assert/strict'
import { checkRules } from './check.js'

const part = (shot, seconds, screen = 'Dark cupboard?') => ({ shot, seconds, screen, voice: 'Light when the door opens' })
const failed = (changes) => checkRules({
  info: { seconds: 18, width: 1080, height: 1920, hasSound: true },
  parts: [part('problem', 3), part('in_use', 5), part('product', 5, '₹699, cash on delivery')],
  price: 699,
  format: [1080, 1920],
  ...changes,
}).filter((row) => !row.passed).map((row) => row.check)

test('a good ad passes and each fault is named', () => {
  assert.deepEqual(failed({}), [])
  assert.deepEqual(failed({ info: { seconds: 27, width: 1080, height: 1350, hasSound: true } }), ['Length', 'Format'])
  assert.deepEqual(failed({ parts: [part('problem', 6), part('in_use', 5, '₹699')] }), ['Product in use by second 5'])
  assert.deepEqual(failed({ parts: [part('problem', 3)] }), ['Product in use by second 5', 'Price on screen'])
  assert.deepEqual(failed({ parts: [part('in_use', 3, 'Only 5 left at ₹699')] }), ['Honest claims'])
})
