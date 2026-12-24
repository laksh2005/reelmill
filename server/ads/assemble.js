import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import { cached } from '../lib/cache.js'
import { render } from '../lib/render.js'
import { run } from '../lib/run.js'
import { narrate } from '../lib/voice.js'

const PAUSE_SECONDS = 0.3

// Adds the voice, timing and picture to each written part.
export async function prepareParts(dir, parts, shots) {
  const ready = []
  for (const part of parts) {
    const { audio, words } = await narrate(dir, part.voice)
    ready.push({ ...part, audio, words, seconds: words.at(-1).end + PAUSE_SECONDS, src: shots[part.shot] })
  }
  return ready
}

// Renders a hook or a body once. Ads that share a body reuse the same file.
export function renderParts(dir, parts, format) {
  return cached(path.join(dir, '..', 'parts'), 'part-*.mp4', [parts, format], (output) =>
    render({ template: 'Ad', props: { parts, format }, assetsDir: dir, output }),
  )
}

// Joins a hook and a body without rendering the pictures again, and adds the music.
export async function join({ partsDir, hook, body, output }) {
  const list = `${output}.txt`
  await writeFile(list, [hook, body].map((file) => `file '${path.resolve(partsDir, file).replaceAll('\\', '/')}'`).join('\n'))
  await run('ffmpeg', [
    '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', list, '-stream_loop', '-1', '-i', 'video/music.mp3',
    '-filter_complex', '[1:a]volume=0.08[music];[0:a][music]amix=inputs=2:duration=first:normalize=0[sound]',
    '-map', '0:v', '-map', '[sound]', '-c:v', 'copy', '-c:a', 'aac', '-movflags', '+faststart', output,
  ])
}
