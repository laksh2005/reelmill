import path from 'node:path'
import { copyFile, readdir, stat } from 'node:fs/promises'
import { handle_file } from '@gradio/client'
import { cacheName, cached, isCached } from '../lib/cache.js'
import { runSpace } from '../lib/gpu.js'
import { runKaggle } from '../lib/kaggle.js'
import { SHOTS } from './scripts.js'

const KEEP_PRODUCT = 'Keep the product exactly the same: same shape, colour, size and details.'
const LOOK = 'Casual vertical phone photo in an ordinary Indian home, natural light. No text, no logos.'

const promptFor = (name, scene) => `${scene}. ${name === 'problem' ? 'Remove the product.' : KEEP_PRODUCT} ${LOOK}`
const stillName = (name, photo, scene) => [`${name}-*.webp`, [photo, scene]]

// Places the product from the photo into a new scene.
function makeStill(dir, photo, name, scene) {
  return cached(dir, ...stillName(name, photo, scene), (file) =>
    runSpace({
      space: 'multimodalart/Qwen-Image-Edit-Fast',
      endpoint: '/infer',
      input: { image: handle_file(photo), prompt: promptFor(name, scene), randomize_seed: false, rewrite_prompt: false },
      file,
    }),
  )
}

// When the free Hugging Face GPU is used up, every missing photo is made in one run on a free Kaggle GPU.
async function makeStillsOnKaggle(dir, photo, scenes) {
  const missing = []
  for (const [name, scene] of Object.entries(scenes)) {
    if (!(await isCached(dir, ...stillName(name, photo, scene)))) missing.push({ name, scene })
  }
  if (!missing.length) return
  const jobs = missing.map(({ name, scene }) => ({ photo: path.basename(photo), output: `${name}.png`, prompt: promptFor(name, scene) }))
  const output = await runKaggle({ name: 'shots', script: 'server/gpu/shots.py', files: [photo], jobs })
  for (const { name, scene } of missing) {
    await copyFile(path.join(output, `${name}.png`), path.join(dir, cacheName(...stillName(name, photo, scene))))
  }
}

function animate(dir, still, scene) {
  return cached(dir, 'clip-*.mp4', [still, scene], (file) =>
    runSpace({
      space: 'zerogpu-aoti/wan2-2-fp8da-aoti-faster',
      endpoint: '/generate_video',
      input: {
        input_image: handle_file(path.join(dir, still)),
        prompt: `${scene}. Small natural movement, the product does not change, slight camera sway.`,
        steps: 4,
        duration_seconds: 3.5,
        randomize_seed: false,
      },
      file,
    }),
  )
}

// Copies your own photos (product, problem, in_use, result) into dir. They are used as they are, with no GPU.
async function copyOwnPhotos(dir, own) {
  const shots = {}
  for (const file of await readdir(own).catch(() => [])) {
    const { name, ext } = path.parse(file)
    if (!SHOTS.includes(name) || !/^\.(jpe?g|png|webp)$/i.test(ext)) continue
    const source = path.join(own, file)
    const { size, mtimeMs } = await stat(source)
    shots[name] = await cached(dir, `${name}-*${ext}`, [source, size, mtimeMs], (copy) => copyFile(source, copy))
  }
  return shots
}

// Returns { problem, in_use, result, product }, each a file name in dir.
// A shot that cannot be animated stays a photo, which the template moves slowly.
export async function makeShots({ dir, photo, own, scenes }) {
  const shots = await copyOwnPhotos(dir, own)
  shots.product ??= await cached(dir, `product-*${path.extname(photo)}`, [photo], (file) => copyFile(photo, file))
  const productPhoto = path.join(dir, shots.product)
  const wanted = Object.fromEntries(Object.entries(scenes).filter(([name]) => !shots[name]))
  for (const [name, scene] of Object.entries(wanted)) {
    let still
    try {
      still = await makeStill(dir, productPhoto, name, scene)
    } catch (error) {
      console.error('Making the photos on Kaggle instead:', error.message)
      await makeStillsOnKaggle(dir, productPhoto, wanted)
      still = await makeStill(dir, productPhoto, name, scene)
    }
    shots[name] = await animate(dir, still, scene).catch((error) => {
      console.error(`Using a photo for ${name}:`, error.message)
      return still
    })
  }
  return shots
}
