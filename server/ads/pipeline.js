import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { uploadVideo, writeTab } from '../lib/google.js'
import { enqueue } from '../lib/queue.js'
import { findAngles } from './angles.js'
import { join, prepareParts, renderParts } from './assemble.js'
import { checkAd } from './check.js'
import { readProducts } from './products.js'
import { writeAds } from './scripts.js'
import { makeShots } from './shots.js'

const ROOT = 'runs/ads'
const REELS = [1080, 1920]
const FEED = [1080, 1350]
const STORE = 'https://brightnestfinds.example/products'
const folder = (id) => path.join(ROOT, id)
const save = (set) => writeFile(path.join(folder(set.id), 'ads.json'), JSON.stringify(set, null, 2))

export async function listAdSets() {
  await mkdir(ROOT, { recursive: true })
  return Promise.all((await readdir(ROOT)).map(async (id) => JSON.parse(await readFile(path.join(folder(id), 'ads.json'), 'utf8'))))
}

async function syncAds() {
  const sets = await listAdSets()
  const products = await readProducts()
  await writeTab('Products', products.map((product) => ({ ...product, facts: product.facts.join('; ') })))
  await writeTab('Ads', sets.flatMap((set) => set.ads))
  await writeTab('Quality Checks', sets.flatMap((set) => set.ads.concat(set.rejected ?? []).flatMap((ad) => ad.checks.map((check) => ({ ad: ad.name, ...check })))))
}

const trackingLink = (id, name) =>
  `${STORE}/${id}?${new URLSearchParams({ utm_source: 'meta', utm_medium: 'paid_social', utm_campaign: id, utm_content: name })}`

async function make(set) {
  const step = async (name, work) => {
    set.step = name
    await save(set)
    return work()
  }
  try {
    const product = (await readProducts()).find((item) => item.id === set.id)
    const research = JSON.parse(await readFile('data/research.json', 'utf8')).filter((item) => item.product === set.id)
    if (research.length < 3) throw new Error(`Add reviews and ads for ${set.id} to data/research.json first`)
    const dir = path.join(folder(set.id), 'assets')
    const partsDir = path.join(folder(set.id), 'parts')

    set.angles ??= await step('Finding buyer problems', () => findAngles(product, research))
    set.script ??= await step('Writing scripts', () => writeAds(product, set.angles))
    const shots = await step('Making shots', () => makeShots({ dir, photo: product.photo, own: `data/my-photos/${set.id}`, scenes: set.script.scenes }))

    set.ads = []
    for (const [index, { angle, hooks, body, primary_text, headline }] of set.script.ads.entries()) {
      const bodyParts = await step('Making voices', () => prepareParts(dir, body, shots))
      for (const [hookIndex, hook] of hooks.entries()) {
        const name = `${set.id}_a${index + 1}_h${hookIndex + 1}_v${set.version ?? 1}`
        await step(`Editing ${name}`, async () => {
          const hookParts = await prepareParts(dir, [hook], shots)
          const parts = [...hookParts, ...bodyParts]
          // The first ad is also cut for the feed, in 4:5.
          for (const format of index === 0 && hookIndex === 0 ? [REELS, FEED] : [REELS]) {
            const adName = format === FEED ? `${name}_4x5` : name
            const output = path.join(folder(set.id), `${adName}.mp4`)
            await join({ partsDir, hook: await renderParts(dir, hookParts, format), body: await renderParts(dir, bodyParts, format), output })
            const checks = await checkAd({ file: output, photo: path.join(dir, shots.product), parts, price: product.price, format })
            const passed = checks.every((check) => check.passed)
            const video = passed ? await uploadVideo(output, `${adName}.mp4`).catch(console.error) : null
            set.ads.push({
              name: adName, product: set.id, angle: set.angles[angle - 1].problem, hook: hook.screen, primary_text, headline,
              link: trackingLink(set.id, adName), video, status: passed ? 'ready' : 'rejected', checks,
            })
            await save(set)
          }
        })
      }
    }
    Object.assign(set, { status: 'done', step: 'Finished' })
  } catch (error) {
    console.error(error)
    Object.assign(set, { status: 'failed', error: error.message })
  }
  await save(set)
  await syncAds().catch(console.error)
}

// Finished steps are kept, so running this again continues where it stopped.
export async function makeAds(id) {
  const products = await readProducts()
  if (!products.some((product) => product.id === id)) throw new Error('Unknown product')
  await mkdir(folder(id), { recursive: true })
  const existing = await readFile(path.join(folder(id), 'ads.json'), 'utf8').then(JSON.parse, () => ({ id, ads: [] }))
  if (existing.status === 'making') return existing
  const set = { ...existing, status: 'making', step: 'Queued', error: null }
  // A finished set with rejected ads is remade as the next version; the rejections stay in the log.
  const rejected = existing.status === 'done' ? existing.ads.filter((ad) => ad.status === 'rejected') : []
  if (rejected.length) {
    Object.assign(set, { version: (existing.version ?? 1) + 1, rejected: [...(existing.rejected ?? []), ...rejected], script: undefined })
  }
  await save(set)
  enqueue(() => make(set))
  return set
}

// Work that was running when the server stopped can be started again.
export async function recoverAds() {
  for (const set of await listAdSets()) {
    if (set.status === 'making') await save({ ...set, status: 'failed', error: 'The app was closed before this finished.' })
  }
}

export async function adVideoFile(name) {
  const ad = (await listAdSets()).flatMap((set) => set.ads).find((item) => item.name === name)
  if (!ad) throw new Error('Unknown ad')
  return path.resolve(folder(ad.product), `${name}.mp4`)
}
