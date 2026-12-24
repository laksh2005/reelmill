import test from 'node:test'
import assert from 'node:assert/strict'
import { toWords } from './voice.js'

test('word timings are converted to seconds and other events ignored', () => {
  const metadata = [
    { Type: 'WordBoundary', Data: { Offset: 1_000_000, Duration: 2_500_000, text: { Text: 'This' } } },
    { Type: 'SentenceBoundary', Data: {} },
  ]
  assert.deepEqual(toWords(metadata), [{ text: 'This', start: 0.1, end: 0.35 }])
})
