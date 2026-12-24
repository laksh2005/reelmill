import { spawn } from 'node:child_process'
import { text as readAll } from 'node:stream/consumers'

const PYTHON = process.platform === 'win32' ? '.venv/Scripts/python' : '.venv/bin/python'

// Writes the narration to an mp3 and returns the start and end of every word, in seconds.
export async function speak(narration, file) {
  const child = spawn(PYTHON, ['server/lib/voice.py', file], { timeout: 90_000 })
  const exited = new Promise((resolve, reject) => child.on('close', resolve).on('error', reject))
  child.stdin.end(narration)
  const [output, errors, code] = await Promise.all([readAll(child.stdout), readAll(child.stderr), exited])
  if (code !== 0) throw new Error(`The voice could not be made: ${errors.trim().split('\n').at(-1)}`)
  return JSON.parse(output)
}
