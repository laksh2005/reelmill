import test from 'node:test'
import assert from 'node:assert/strict'
import { checkIdeas } from './topics.js'

const pick = (...stories) => ({ ideas: stories.map((story) => ({ story, reason: 'Useful' })) })

test('ideas must be three different stories from the list', () => {
  assert.doesNotThrow(() => checkIdeas(pick(0, 4, 9), 10))
  assert.throws(() => checkIdeas(pick(0, 0, 9), 10), /different/)
  assert.throws(() => checkIdeas(pick(0, 4, 10), 10), /not in the list/)
})
