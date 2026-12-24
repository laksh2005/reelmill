import { createHash } from 'node:crypto'
import { access, mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { handle_file } from '@gradio/client'
import { chromium } from 'playwright'
import { runSpace } from '../lib/gpu.js'
import { speak } from '../lib/voice.js'

const PORTRAIT = 'video/presenter.webp'

const exists = (file) => access(file).then(() => true, () => false)

// Files are named after what went into them, so unchanged parts are never generated twice.
async function cached(dir, name, inputs, make) {
  const hash = createHash('sha256').update(JSON.stringify(inputs)).digest('hex').slice(0, 12)
  const file = name.replace('*', hash)
  if (!(await exists(path.join(dir, file)))) {
    const unfinished = path.join(dir, `unfinished-${file}`)
    await make(unfinished)
    await rename(unfinished, path.join(dir, file))
  }
  return file
}

async function makeVoice(dir, narration) {
  const folder = await cached(dir, 'voice-*', [narration], async (unfinished) => {
    await mkdir(unfinished, { recursive: true })
    const words = await speak(narration, path.join(unfinished, 'audio.mp3'))
    await writeFile(path.join(unfinished, 'words.json'), JSON.stringify(words))
  })
  return { audio: `${folder}/audio.mp3`, words: JSON.parse(await readFile(path.join(dir, folder, 'words.json'), 'utf8')) }
}

function makePresenter(dir, audio, take = 1) {
  return cached(dir, 'presenter-*.mp4', [audio, take], async (file) => {
    const portrait = handle_file(PORTRAIT)
    const speech = handle_file(path.join(dir, audio))
    try {
      await runSpace({
        space: 'multimodalart/MoDA-fast-talking-head',
        endpoint: '/generate_motion',
        input: { source_image_path: portrait, driving_audio_path: speech, emotion_name: 'None', cfg_scale: 1.2 },
        file,
      })
    } catch (error) {
      console.error('Trying the backup presenter model:', error.message)
      await runSpace({
        space: 'hugging-apps/leaptalk-talking-head',
        endpoint: '/generate',
        input: { portrait_image: portrait, speech_audio: speech, max_seconds: 20, seed: take },
        file,
      })
    }
  })
}

function makeClip(dir, prompt) {
  return cached(dir, 'clip-*.mp4', [prompt], (file) =>
    runSpace({
      space: 'Lightricks/ltx-video-distilled',
      endpoint: '/text_to_video',
      input: {
        prompt: `${prompt}. Realistic, natural light, steady camera, no text.`,
        negative_prompt: 'text, letters, logo, watermark, distorted hands, blurry, jittery',
        height_ui: 1216,
        width_ui: 704,
        mode: 'text-to-video',
        duration_ui: 4,
        randomize_seed: false,
      },
      file,
    }),
  )
}

// Photographs the article with the quoted sentence highlighted.
function photographSource(dir, { link, quote }) {
  return cached(dir, 'source-*.png', [link, quote], async (file) => {
    const browser = await chromium.launch({ timeout: 120_000 })
    try {
      const page = await browser.newPage({ viewport: { width: 540, height: 480 }, deviceScaleFactor: 2 })
      await page.goto(link, { waitUntil: 'domcontentloaded', timeout: 45_000 })
      await page.waitForTimeout(3000)
      const found = await page.evaluate((words) => {
        for (const element of document.querySelectorAll('body *')) {
          if (['fixed', 'sticky'].includes(getComputedStyle(element).position)) element.style.display = 'none'
        }
        if (!window.find(words)) return false
        const range = getSelection().getRangeAt(0)
        getSelection().removeAllRanges()
        CSS.highlights.set('fact', new Highlight(range))
        const style = document.createElement('style')
        style.textContent = '::highlight(fact) { background: #ffe14d; color: #111 }'
        document.head.append(style)
        const box = range.getBoundingClientRect()
        window.scrollBy({ top: box.top + box.height / 2 - innerHeight / 2, behavior: 'instant' })
        return true
      }, quote)
      if (!found) throw new Error('The quote is not visible on the page')
      await page.screenshot({ path: file })
    } finally {
      await browser.close()
    }
  })
}

// A shot that cannot be made becomes animated text, so one failure does not stop the reel.
async function makeShot(dir, shot, facts) {
  const { type, text, detail } = shot
  try {
    if (type === 'clip') return { type, text, src: await makeClip(dir, detail) }
    if (type === 'source') return { type, text, src: await photographSource(dir, facts.find((fact) => fact.id === shot.fact)) }
    return { type, text, detail }
  } catch (error) {
    console.error(`Using text instead of a ${type} shot:`, error.message)
    return { type: 'text', text }
  }
}

// One at a time: free GPU spaces queue parallel jobs, and local memory is limited.
export async function makeScenes({ dir, script, facts }) {
  await mkdir(dir, { recursive: true })
  const scenes = []
  for (const { role, narration, take, shots } of script.scenes) {
    const { audio, words } = await makeVoice(dir, narration)
    const presenter = await makePresenter(dir, audio, take)
    const finished = []
    for (const shot of shots) finished.push(await makeShot(dir, shot, facts))
    scenes.push({ role, audio, words, presenter, seconds: words.at(-1).end + 0.35, shots: finished })
  }
  return scenes
}
