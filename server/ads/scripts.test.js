import test from 'node:test'
import assert from 'node:assert/strict'
import { checkAngles, rankAngles } from './angles.js'
import { checkAds, findBannedClaim } from './scripts.js'

const product = { price: 699 }
const part = (words, screen = 'Dark cupboard?') => ({ voice: Array(words).fill('word').join(' '), screen, shot: 'in_use' })
const ad = (angle, changes) => ({
  angle, hooks: [part(6), part(7)], body: [part(12), part(12), part(12, '₹699, cash on delivery')],
  primary_text: 'Light when the door opens', headline: 'Cupboard light', ...changes,
})

test('honest ads pass and dishonest claims are named', () => {
  assert.doesNotThrow(() => checkAds({ ads: [ad(1), ad(2)] }, product, 3))
  assert.equal(findBannedClaim('Only 5 left in stock'), 'fake scarcity')
  assert.equal(findBannedClaim('Get 50% off'), 'a discount or free offer that does not exist')
  assert.equal(findBannedClaim('I love this light'), 'a voice that sounds like a customer')
  assert.equal(findBannedClaim('Lights up when you open the door'), undefined)
})

test('price, numbers and angles are checked', () => {
  const check = (changes) => () => checkAds({ ads: [ad(1), ad(2, changes)] }, product, 3)
  assert.throws(check({ body: [part(12), part(12), part(12, 'Order now')] }), /must show ₹699/)
  assert.throws(check({ hooks: [part(6, 'Lasts 30 days'), part(6)] }), /number other than the price/)
  assert.throws(check({ body: [{ ...part(12), shot: 'problem' }, part(12), part(12, '₹699')] }), /start with the in_use/)
  assert.throws(check({ angle: 1 }), /two different angles/)
})

test('angles must have real sources and rank by how many', () => {
  assert.throws(() => checkAngles({ angles: [{ sources: [9] }] }, [{ id: 1 }]), /do not exist: 9/)
  assert.deepEqual(rankAngles([{ sources: [1, 1] }, { sources: [1, 2] }]), [{ sources: [1, 2] }, { sources: [1] }])
})
