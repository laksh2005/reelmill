import { createHash } from 'node:crypto'
import { access, mkdir, rename } from 'node:fs/promises'
import path from 'node:path'

const exists = (file) => access(file).then(() => true, () => false)

// Files are named after what went into them, so unchanged parts are never generated twice.
export const cacheName = (name, inputs) => name.replace('*', createHash('sha256').update(JSON.stringify(inputs)).digest('hex').slice(0, 12))

export const isCached = (dir, name, inputs) => exists(path.join(dir, cacheName(name, inputs)))

export async function cached(dir, name, inputs, make) {
  const file = cacheName(name, inputs)
  if (!(await exists(path.join(dir, file)))) {
    await mkdir(dir, { recursive: true })
    const unfinished = path.join(dir, `unfinished-${file}`)
    await make(unfinished)
    await rename(unfinished, path.join(dir, file))
  }
  return file
}
