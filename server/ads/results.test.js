import test from 'node:test'
import assert from 'node:assert/strict'
import { findWinner, judge } from './results.js'

const result = (values) => ({ spend: 1000, impressions: 10_000, plays_3s: 3000, clicks: 150, purchases: 0, ...values })
const decide = (values) => judge(result(values), 270)

test('profitable or unproven ads are kept', () => {
  assert.equal(decide({ purchases: 5 }).decision, 'keep')
  assert.match(decide({ impressions: 500 }).reason, /too early/)
  assert.match(decide({ spend: 100 }).reason, /needs more time/)
})

test('a losing ad is diagnosed from its numbers', () => {
  assert.match(decide({ plays_3s: 1000, clicks: 80 }).reason, /Weak hook/)
  assert.match(decide({ clicks: 30 }).reason, /Weak body/)
  assert.match(decide({ purchases: 2 }).reason, /product page/)
  assert.equal(decide({ plays_3s: 1000, clicks: 10 }).decision, 'stop')
  assert.equal(decide({ plays_3s: 0, clicks: 0 }).decision, 'stop')
})

test('the winner has the cheapest orders', () => {
  const ads = [{ ad: 'a', decision: 'keep', spend: 900, purchases: 4 }, { ad: 'b', decision: 'keep', spend: 800, purchases: 5 }, { ad: 'c', decision: 'keep', spend: 50, purchases: 0 }]
  assert.equal(findWinner(ads).ad, 'b')
  assert.equal(findWinner([ads[2]]), undefined)
})
