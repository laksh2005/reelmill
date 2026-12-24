import test from 'node:test'
import assert from 'node:assert/strict'
import { breakEvenCost } from './money.js'

const costs = { delivery_cost: 80, return_cost: 60, refused_rate: 0.25 }

test('break-even cost per order accounts for refused orders', () => {
  assert.equal(breakEvenCost({ price: 699, product_cost: 210, ...costs }), 271.75)
  assert.equal(breakEvenCost({ price: 599, product_cost: 160, ...costs }), 234.25)
})
