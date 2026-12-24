import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { cached } from './cache.js'
import { run } from './run.js'

// One model and voice only: a fallback would change how the presenter sounds.
const MODEL = 'gemini-3.1-flash-tts-preview'
const VOICE = 'Puck'
const STYLE = 'Read aloud in a friendly Indian English accent, at a lively pace:'
const TRIES = 4
const PYTHON = process.platform === 'win32' ? '.venv/Scripts/python' : '.venv/bin/python'

async function synthesise(narration) {
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: 'POST',
    signal: AbortSignal.timeout(90_000),
    headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: `${STYLE} ${narration}` }] }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICE } } },
      },
    }),
  })
  const body = await response.json()
  if (!response.ok) throw new Error(`Voice: ${body.error.message}`)
  const audio = body.candidates[0].content?.parts.find((part) => part.inlineData)
  if (!audio) throw new Error('Voice: no audio was returned')
  return Buffer.from(audio.inlineData.data, 'base64')
}

async function synthesiseWithRetry(narration) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await synthesise(narration)
    } catch (error) {
      console.error(error.message)
      if (attempt === TRIES) throw error
      await wait(attempt * 10_000)
    }
  }
}

// Writes the narration to an mp3 and returns the start and end of every word, in seconds.
async function speak(narration, file) {
  const pcm = await synthesiseWithRetry(narration)
  await run('ffmpeg', ['-v', 'error', '-y', '-f', 's16le', '-ar', '24000', '-ac', '1', '-i', '-', '-af', 'loudnorm=I=-16:TP=-1.5', '-ar', '44100', file], pcm)
  return JSON.parse(await run(PYTHON, ['server/lib/word_times.py', file], narration))
}

// Makes the narration once and returns its file name inside dir with the word timings.
export async function narrate(dir, narration) {
  const folder = await cached(dir, 'voice-*', [narration], async (unfinished) => {
    await mkdir(unfinished, { recursive: true })
    const words = await speak(narration, path.join(unfinished, 'audio.mp3'))
    await writeFile(path.join(unfinished, 'words.json'), JSON.stringify(words))
  })
  return { audio: `${folder}/audio.mp3`, words: JSON.parse(await readFile(path.join(dir, folder, 'words.json'), 'utf8')) }
}
