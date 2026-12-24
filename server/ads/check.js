import { spawnSync } from 'node:child_process'
import { askJson } from '../lib/llm.js'
import { findBannedClaim } from './scripts.js'

const MAX_SCREEN_LETTERS = 45

export function probe(file) {
  const { stdout } = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,width,height:format=duration', '-of', 'json', file], { encoding: 'utf8' })
  const { streams, format } = JSON.parse(stdout)
  const video = streams.find((stream) => stream.codec_type === 'video')
  return { seconds: Number(format.duration), width: video.width, height: video.height, hasSound: streams.some((stream) => stream.codec_type === 'audio') }
}

// Rules that need no judgement. parts are the hook and body parts in order.
export function checkRules({ info, parts, price, format }) {
  const [width, height] = format
  const firstUse = parts.findIndex((part) => part.shot === 'in_use')
  const useStarts = parts.slice(0, firstUse).reduce((total, part) => total + part.seconds, 0)
  const claims = parts.flatMap((part) => [part.voice, part.screen]).map(findBannedClaim).filter(Boolean)
  const longText = parts.find((part) => part.screen.length > MAX_SCREEN_LETTERS)
  return [
    { check: 'Length', passed: info.seconds >= 15 && info.seconds <= 25, reason: `${info.seconds.toFixed(1)} seconds, allowed 15 to 25` },
    { check: 'Format', passed: info.width === width && info.height === height && info.hasSound, reason: `${info.width}x${info.height}, ${info.hasSound ? 'with' : 'no'} sound` },
    { check: 'Product in use by second 5', passed: firstUse >= 0 && useStarts <= 5, reason: firstUse < 0 ? 'The product is never shown in use' : `In use from second ${useStarts.toFixed(1)}` },
    { check: 'Price on screen', passed: parts.some((part) => part.screen.includes(`₹${price}`)), reason: `Looks for ₹${price}` },
    { check: 'Text fits the safe area', passed: !longText, reason: longText ? `"${longText.screen}" is too long` : 'All text is short enough' },
    { check: 'Honest claims', passed: !claims.length, reason: claims.join(', ') || 'No banned claims' },
  ]
}

const LOOKS = {
  'Clear hook': 'the first picture shows the problem or the result, and is not a logo',
  'Same product': 'the product has the same shape and colour as in the reference photo wherever it appears',
  'Looks real': 'there are no warped hands, melted objects or garbled text printed on objects',
  'Clear without sound': 'a viewer on mute understands the product, the benefit and the price',
}

const schema = {
  type: 'object',
  required: ['answers'],
  properties: {
    answers: {
      type: 'array',
      items: {
        type: 'object',
        required: ['check', 'passed', 'reason'],
        properties: { check: { type: 'string', enum: Object.keys(LOOKS) }, passed: { type: 'boolean' }, reason: { type: 'string', description: 'What you see, in one short sentence' } },
      },
    },
  },
}

// Takes one frame per second and a half from the video.
function takeFrames(file) {
  const { stdout } = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', 'fps=2/3,scale=360:-2', '-f', 'image2pipe', '-c:v', 'mjpeg', '-'], { maxBuffer: 50_000_000 })
  const start = Buffer.from([0xff, 0xd8, 0xff])
  const frames = []
  for (let at = stdout.indexOf(start); at >= 0; ) {
    const next = stdout.indexOf(start, at + 3)
    frames.push(stdout.subarray(at, next < 0 ? undefined : next))
    at = next
  }
  return frames
}

function toJpeg(photo) {
  return spawnSync('ffmpeg', ['-v', 'error', '-i', photo, '-vf', 'scale=512:-2', '-f', 'image2pipe', '-c:v', 'mjpeg', '-'], { maxBuffer: 50_000_000 }).stdout
}

async function checkLooks({ file, photo }) {
  const { answers } = await askJson({
    schema,
    images: [toJpeg(photo), ...takeFrames(file)],
    check: ({ answers }) => {
      const missing = Object.keys(LOOKS).filter((name) => !answers.some((answer) => answer.check === name))
      if (missing.length) throw new Error(`Missing answers for: ${missing}`)
    },
    prompt: `The first picture is the reference photo of a product. The others are frames of a video ad for it, in order.
Judge the ad strictly. Answer every check once:
${Object.entries(LOOKS).map(([name, rule]) => `- ${name}: ${rule}`).join('\n')}`,
  })
  return answers
}

// Returns one row per check. An ad may only be published when every check passed.
export async function checkAd({ file, photo, parts, price, format }) {
  const rules = checkRules({ info: probe(file), parts, price, format })
  // The slower judgement by AI is skipped for ads that already failed.
  return rules.every((rule) => rule.passed) ? [...rules, ...(await checkLooks({ file, photo }))] : rules
}
