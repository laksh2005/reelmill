import { copyFile, mkdir, mkdtemp, readdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { run } from './run.js'

const CLI = path.resolve('.venv', process.platform === 'win32' ? 'Scripts/kaggle.exe' : 'bin/kaggle')
const POLL_MS = 20_000
const TIMEOUT_MS = 60 * 60_000

// New Kaggle tokens (KGAT_...) are read from KAGGLE_API_TOKEN, older keys from KAGGLE_KEY.
function kaggle(...args) {
  const key = process.env.KAGGLE_KEY ?? ''
  const env = key.startsWith('KGAT_') ? { KAGGLE_API_TOKEN: key, KAGGLE_KEY: '' } : {}
  return run(CLI, args, '', { ...process.env, ...env })
}

const folder = (name) => mkdtemp(path.join(tmpdir(), `reelmill-${name}-`))

// Runs a Python script on a free Kaggle GPU and returns the folder holding its output.
// files are paths, or { from, as } to rename; they sit next to jobs.json.
export async function runKaggle({ name, script, jobs, files }) {
  const user = process.env.KAGGLE_USERNAME
  const dataset = `${user}/reelmill-${name}-inputs`
  const kernel = `${user}/reelmill-${name}`

  const inputs = await folder('inputs')
  await Promise.all(files.map((file) => copyFile(file.from ?? file, path.join(inputs, file.as ?? path.basename(file)))))
  await writeFile(path.join(inputs, 'jobs.json'), JSON.stringify(jobs))
  await writeFile(path.join(inputs, 'dataset-metadata.json'), JSON.stringify({ title: `reelmill ${name} inputs`, id: dataset, licenses: [{ name: 'CC0-1.0' }] }))
  await kaggle('datasets', 'version', '-p', inputs, '-m', 'New jobs', '-r', 'zip')
    .catch(() => kaggle('datasets', 'create', '-p', inputs, '-r', 'zip'))
  await waitFor(() => kaggle('datasets', 'status', dataset), (status) => /ready/i.test(status), 'the inputs to upload')

  const code = await folder('code')
  await copyFile(script, path.join(code, 'job.py'))
  await writeFile(path.join(code, 'kernel-metadata.json'), JSON.stringify({
    id: kernel, title: `reelmill ${name}`, code_file: 'job.py', language: 'python', kernel_type: 'script',
    is_private: true, enable_gpu: true, enable_internet: true, dataset_sources: [dataset], machine_shape: 'NvidiaTeslaT4',
  }))
  // Kaggle runs at most two GPU jobs at once, so wait for a free one.
  const pushed = await waitFor(() => kaggle('kernels', 'push', '-p', code).then(() => 'pushed'), (text) => !/session count/i.test(text), 'a free Kaggle GPU')
  if (pushed !== 'pushed') throw new Error(pushed)
  // Right after a push, Kaggle still reports the previous run, so wait for this one to start.
  await waitFor(() => kaggle('kernels', 'status', kernel), (text) => /queued|running/i.test(text), 'the GPU job to start')
  const status = await waitFor(() => kaggle('kernels', 'status', kernel), (text) => /complete|error|cancel/i.test(text), 'the GPU job')

  const output = await folder('output')
  await kaggle('kernels', 'output', kernel, '-p', output).catch(console.error)
  if (!/complete/i.test(status)) {
    const log = (await readdir(output)).find((file) => file.endsWith('.log'))
    throw new Error(`Kaggle job failed: ${status.trim()}${log ? ` (log in ${path.join(output, log)})` : ''}`)
  }
  return output
}

async function waitFor(check, done, what) {
  const started = Date.now()
  while (Date.now() - started < TIMEOUT_MS) {
    const text = await check().catch((error) => error.message)
    if (done(text)) return text
    await wait(POLL_MS)
  }
  throw new Error(`Timed out waiting for ${what}`)
}
