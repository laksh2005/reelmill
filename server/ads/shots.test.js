import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { makeShots } from './shots.js'
import { SHOTS } from './scripts.js'

test('your own photos are used without generating anything', async (t) => {
  const own = await mkdtemp(path.join(tmpdir(), 'own-'))
  const dir = await mkdtemp(path.join(tmpdir(), 'shots-'))
  t.after(() => Promise.all([own, dir].map((folder) => rm(folder, { recursive: true }))))
  await Promise.all(SHOTS.map((name) => writeFile(path.join(own, `${name}.JPG`), name)))

  const shots = await makeShots({ dir, own, photo: 'missing.png', scenes: { problem: 'a', in_use: 'b', result: 'c' } })

  assert.deepEqual(Object.keys(shots).sort(), [...SHOTS].sort())
  assert.ok(Object.values(shots).every((file) => file.endsWith('.JPG')))
})
