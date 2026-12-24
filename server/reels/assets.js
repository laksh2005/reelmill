import path from 'node:path'
import { handle_file } from '@gradio/client'
import { chromium } from 'playwright'
import { copyFile } from 'node:fs/promises'
import { cacheName, cached, isCached } from '../lib/cache.js'
import { runSpace } from '../lib/gpu.js'
import { runKaggle } from '../lib/kaggle.js'
import { narrate } from '../lib/voice.js'

const PORTRAIT = 'video/presenter.webp'

const presenterName = (audio, take) => ['presenter-*.mp4', [audio, take]]

// When the free Hugging Face GPU is used up, every missing presenter clip is made in one run on a free Kaggle GPU.
async function makePresentersOnKaggle(dir, takes) {
  const missing = []
  for (const take of takes) if (!(await isCached(dir, ...presenterName(take.audio, take.take)))) missing.push(take)
  if (!missing.length) return
  const jobs = missing.map(({ audio, take }, index) => ({ portrait: path.basename(PORTRAIT), audio: `${index}.mp3`, seconds: 20, seed: take, output: `${index}.mp4` }))
  const files = missing.map(({ audio }, index) => ({ from: path.join(dir, audio), as: `${index}.mp3` }))
  const output = await runKaggle({ name: 'presenter', script: 'server/gpu/presenter.py', files: [PORTRAIT, ...files], jobs })
  for (const [index, { audio, take }] of missing.entries()) {
    await copyFile(path.join(output, `${index}.mp4`), path.join(dir, cacheName(...presenterName(audio, take))))
  }
}

function makePresenter(dir, audio, take = 1) {
  return cached(dir, ...presenterName(audio, take), async (file) => {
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
  const voices = []
  for (const { narration, take = 1 } of script.scenes) voices.push({ ...(await narrate(dir, narration)), take })
  const scenes = []
  for (const [index, { role, shots }] of script.scenes.entries()) {
    const { audio, words, take } = voices[index]
    const presenter = await makePresenter(dir, audio, take).catch(async (error) => {
      console.error('Making the presenter on Kaggle instead:', error.message)
      await makePresentersOnKaggle(dir, voices)
      return makePresenter(dir, audio, take)
    })
    const finished = []
    for (const shot of shots) finished.push(await makeShot(dir, shot, facts))
    scenes.push({ role, audio, words, presenter, seconds: words.at(-1).end + 0.35, shots: finished })
  }
  return scenes
}
