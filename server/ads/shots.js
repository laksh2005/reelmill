import path from 'node:path'
import { copyFile } from 'node:fs/promises'
import { handle_file } from '@gradio/client'
import { cached } from '../lib/cache.js'
import { runSpace } from '../lib/gpu.js'

const KEEP_PRODUCT = 'Keep the product exactly the same: same shape, colour, size and details.'
const LOOK = 'Casual vertical phone photo in an ordinary Indian home, natural light. No text, no logos.'

// Places the product from the photo into a new scene.
function makeStill(dir, photo, name, scene) {
  return cached(dir, `${name}-*.webp`, [photo, scene], (file) =>
    runSpace({
      space: 'multimodalart/Qwen-Image-Edit-Fast',
      endpoint: '/infer',
      input: {
        image: handle_file(photo),
        prompt: `${scene}. ${name === 'problem' ? 'Remove the product.' : KEEP_PRODUCT} ${LOOK}`,
        randomize_seed: false,
        rewrite_prompt: false,
      },
      file,
    }),
  )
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

// Returns { problem, in_use, result, product }, each a file name in dir.
// A shot that cannot be animated stays a photo, which the template moves slowly.
export async function makeShots({ dir, photo, scenes }) {
  const product = await cached(dir, `product-*${path.extname(photo)}`, [photo], (file) => copyFile(photo, file))
  const shots = { product }
  for (const [name, scene] of Object.entries(scenes)) {
    const still = await makeStill(dir, photo, name, scene)
    shots[name] = await animate(dir, still, scene).catch((error) => {
      console.error(`Using a photo for ${name}:`, error.message)
      return still
    })
  }
  return shots
}
