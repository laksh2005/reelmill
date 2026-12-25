import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { cached } from './cache.js'
import { run } from './run.js'

const VOICE = 'kokoro am_michael' // changing the voice in speak.py? change this too, so old audio is not reused
const PYTHON = process.platform === 'win32' ? '.venv/Scripts/python' : '.venv/bin/python'

// The voice runs on this computer (Kokoro, one fixed voice), so there is no daily limit.
// Writes the narration to an mp3 and returns the start and end of every word, in seconds.
async function speak(narration, file) {
  const wav = `${file}.wav`
  await run(PYTHON, ['server/lib/speak.py', wav], narration)
  await run('ffmpeg', ['-v', 'error', '-y', '-i', wav, '-af', 'loudnorm=I=-16:TP=-1.5', '-ar', '44100', file])
  await rm(wav)
  return JSON.parse(await run(PYTHON, ['server/lib/word_times.py', file], narration))
}

// Makes the narration once and returns its file name inside dir with the word timings.
export async function narrate(dir, narration) {
  const folder = await cached(dir, 'voice-*', [narration, VOICE], async (unfinished) => {
    await mkdir(unfinished, { recursive: true })
    const words = await speak(narration, path.join(unfinished, 'audio.mp3'))
    await writeFile(path.join(unfinished, 'words.json'), JSON.stringify(words))
  })
  return { audio: `${folder}/audio.mp3`, words: JSON.parse(await readFile(path.join(dir, folder, 'words.json'), 'utf8')) }
}
