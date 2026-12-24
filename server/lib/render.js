import { cp } from 'node:fs/promises'
import path from 'node:path'
import { bundle } from '@remotion/bundler'
import { renderMedia, selectComposition } from '@remotion/renderer'

const TIMEOUT = 120_000
let templates

// Renders a video template to an mp4. Files used by the video are read from assetsDir.
export async function render({ template, props, assetsDir, output }) {
  // Bundling is slow, so the templates are bundled once and shared by every video.
  templates ??= bundle({ entryPoint: path.resolve('video/index.js'), rspack: true })
  const serveUrl = await templates
  await cp(assetsDir, path.join(serveUrl, 'public'), { recursive: true })
  const composition = await selectComposition({ serveUrl, id: template, inputProps: props, timeoutInMilliseconds: TIMEOUT })
  await renderMedia({
    composition,
    serveUrl,
    inputProps: props,
    codec: 'h264',
    outputLocation: output,
    concurrency: 2,
    timeoutInMilliseconds: TIMEOUT,
  })
}
