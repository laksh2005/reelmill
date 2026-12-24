import { randomUUID } from 'node:crypto'
import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { uploadVideo, writeTab } from '../lib/google.js'
import { enqueue } from '../lib/queue.js'
import { render } from '../lib/render.js'
import { askForApproval, sendMessage } from '../lib/telegram.js'
import { makeScenes } from './assets.js'
import { collectFacts } from './facts.js'
import { reviseScript, writeScript } from './script.js'
import { readTopics } from './topics.js'

const ROOT = 'runs/reels'
const folder = (id) => path.join(ROOT, id)
export const videoFile = (id) => path.resolve(folder(id), 'reel.mp4')

const save = (reel) => writeFile(path.join(folder(reel.id), 'reel.json'), JSON.stringify(reel, null, 2))

async function read(id) {
  if (!/^[\da-f-]{36}$/.test(id)) throw new Error('Unknown reel')
  return JSON.parse(await readFile(path.join(folder(id), 'reel.json'), 'utf8'))
}

export async function listReels() {
  await mkdir(ROOT, { recursive: true })
  const reels = await Promise.all((await readdir(ROOT)).map(read))
  return reels.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

async function run(reel, prepare) {
  async function step(name, work) {
    reel.step = name
    await save(reel)
    const started = Date.now()
    const result = await work()
    reel.seconds[name] = Math.round((Date.now() - started) / 1000)
    return result
  }

  try {
    if (prepare) await step('Applying your comment', () => prepare(reel))
    reel.article ??= await step('Collecting facts', () => collectFacts(reel.link))
    reel.script ??= await step('Writing the script', () => writeScript(reel.article))
    const dir = path.join(folder(reel.id), 'assets')
    const { facts } = reel.article
    const scenes = await step('Making voice, presenter and visuals', () => makeScenes({ dir, script: reel.script, facts }))
    await step('Editing the video', async () => {
      await copyFile('video/music.mp3', path.join(dir, 'music.mp3'))
      const props = { headline: reel.script.headline, source: new URL(reel.link).hostname.replace('www.', ''), scenes }
      await render({ template: 'Reel', props, assetsDir: dir, output: videoFile(reel.id) })
    })
    const caption = `${reel.script.headline}\n\n${reel.script.caption}`
    await step('Sending for approval', () => askForApproval({ id: reel.id, file: videoFile(reel.id), caption }))
    Object.assign(reel, { status: 'review', step: 'Waiting for approval in Telegram' })
  } catch (error) {
    console.error(error)
    Object.assign(reel, { status: 'failed', error: error.message })
    await sendMessage(`A reel stopped at "${reel.step}". Finished parts are saved, so you can retry from the app.`).catch(console.error)
  }
  await save(reel)
}

async function start(reel, prepare) {
  Object.assign(reel, { status: 'making', step: 'Queued', error: null })
  await save(reel)
  enqueue(() => run(reel, prepare))
  return reel
}

export async function createReel(link) {
  if (!['http:', 'https:'].includes(new URL(link).protocol)) throw new Error('Not a web link')
  const reel = { id: randomUUID(), link, createdAt: new Date().toISOString(), seconds: {} }
  await mkdir(folder(reel.id), { recursive: true })
  return start(reel)
}

export async function retryReel(id) {
  const reel = await read(id)
  return reel.status === 'failed' ? start(reel) : reel
}

export async function approveReel(id) {
  const reel = await read(id)
  if (reel.status !== 'review') return `This reel is ${reel.status}, so it was not changed.`
  const video = await uploadVideo(videoFile(id), `${reel.script.headline}.mp4`)
  await save({ ...reel, status: 'approved', step: 'Saved to Drive', video })
  await syncReelQueue()
  return `Approved and saved to Drive: ${video}`
}

export async function rejectReel(id, comment) {
  const reel = await read(id)
  if (reel.status !== 'review') return `This reel is ${reel.status}, so it was not changed.`
  await start(reel, async () => {
    const { scene, fix, script } = await reviseScript({ script: reel.script, facts: reel.article.facts, comment })
    reel.script = script
    await sendMessage(`Redoing the ${fix} of scene ${scene} only.`)
  })
  return 'Got it. Working on the change.'
}

// Work that was running when the server stopped can be retried.
export async function recoverReels() {
  for (const reel of await listReels()) {
    if (reel.status === 'making') await save({ ...reel, status: 'failed', error: 'The app was closed before this finished.' })
  }
}

// The Reel Queue tab lists every idea, plus any reel made from a pasted link.
export async function syncReelQueue() {
  const reels = await listReels()
  const { ideas } = await readTopics()
  const links = new Set(ideas.map((idea) => idea.link))
  const extra = reels.filter((reel) => !links.has(reel.link)).map((reel) => ({ link: reel.link, source: 'Pasted link' }))
  await writeTab('Reel Queue', [...ideas, ...extra].map((idea) => {
    const reel = reels.find((item) => item.link === idea.link)
    const caption = reel?.script && `${reel.script.caption} ${reel.script.hashtags.map((tag) => `#${tag.replace('#', '')}`).join(' ')}`
    return { ...idea, title: idea.title ?? reel.article?.title, status: reel?.status ?? 'idea', video: reel?.video, caption }
  }))
}
