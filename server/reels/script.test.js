import test from 'node:test'
import assert from 'node:assert/strict'
import { checkScript } from './script.js'
import { provenFacts } from './facts.js'

const facts = [{ id: 1, fact: 'It costs $999 a month', quote: 'for $999 a month' }]
const words = (count) => Array(count).fill('word').join(' ')
const shot = (type, text = 'Words') => ({ type, text, detail: '', fact: type === 'source' ? 1 : 0 })
const point = (narration = words(40)) => ({
  role: 'point', narration, facts: [1], shots: [shot('clip'), shot('source'), shot('text')],
})
const script = (...points) => ({
  headline: 'A headline',
  scenes: [
    { role: 'hook', narration: words(10), facts: [], shots: [shot('text')] },
    ...points,
    { role: 'cta', narration: words(10), facts: [], shots: [shot('text')] },
  ],
})

test('a well formed script passes', () => {
  assert.doesNotThrow(() => checkScript(script(point(), point(), point()), facts))
})

test('numbers must come from the cited facts', () => {
  assert.doesNotThrow(() => checkScript(script(point(), point(), point(`${words(39)} $999.`)), facts))
  assert.throws(() => checkScript(script(point(), point(), point(`${words(39)} 500`)), facts), /numbers that are not in its facts: 500/)
})

test('structure and unknown facts are rejected', () => {
  assert.throws(() => checkScript(script(point(words(60)), point(words(60))), facts), /2 points/)
  assert.throws(() => checkScript(script(point(), point(), { ...point(), facts: [7] }), facts), /do not exist: 7/)
})

test('facts without a real quote are dropped', () => {
  const article = 'The pendant’s price is  steep: for $999 a month.'
  assert.deepEqual(provenFacts([facts[0], { quote: 'free for everyone' }, { quote: '' }], article), [facts[0]])
})
