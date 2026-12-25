import { openAsBlob } from 'node:fs'
import { stat } from 'node:fs/promises'
import { run } from './run.js'
import { setTimeout as wait } from 'node:timers/promises'

const POLL_SECONDS = 50
const MAX_VIDEO_BYTES = 48_000_000 // bots may send at most 50 MB

async function call(method, body) {
  const isForm = body instanceof FormData
  const response = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/${method}`, {
    method: 'POST',
    signal: AbortSignal.timeout(180_000),
    headers: isForm ? {} : { 'content-type': 'application/json' },
    body: isForm ? body : JSON.stringify(body),
  })
  const { ok, result, description } = await response.json()
  if (!ok) throw new Error(`Telegram: ${description}`)
  return result
}

export const sendMessage = (text) => call('sendMessage', { chat_id: process.env.TELEGRAM_CHAT_ID, text })

// Telegram gets a smaller copy of a large video. The full one is what goes to Drive.
async function smallEnough(file) {
  if ((await stat(file)).size <= MAX_VIDEO_BYTES) return file
  const preview = file.replace(/\.mp4$/, '-preview.mp4')
  await run('ffmpeg', ['-v', 'error', '-y', '-i', file, '-c:v', 'libx264', '-crf', '28', '-preset', 'veryfast', '-c:a', 'copy', '-movflags', '+faststart', preview])
  return preview
}

export async function askForApproval({ id, file, caption }) {
  const form = new FormData()
  form.set('chat_id', process.env.TELEGRAM_CHAT_ID)
  form.set('caption', caption.slice(0, 1024))
  form.set('video', await openAsBlob(await smallEnough(file), { type: 'video/mp4' }), 'reel.mp4')
  form.set('reply_markup', JSON.stringify({
    inline_keyboard: [[
      { text: 'Approve', callback_data: `approve:${id}` },
      { text: 'Reject', callback_data: `reject:${id}` },
    ]],
  }))
  await call('sendVideo', form)
}

// Waits for button presses. After Reject, the next message is taken as the comment.
export async function listen({ onApprove, onReject }) {
  let offset = 0
  let rejecting = null

  async function handle({ callback_query: press, message }) {
    const chat = press ? press.message.chat : message?.chat
    if (String(chat?.id) !== process.env.TELEGRAM_CHAT_ID) return
    if (press) {
      await call('answerCallbackQuery', { callback_query_id: press.id })
      const [action, id] = press.data.split(':')
      console.log(`Telegram: ${action} pressed for reel ${id}`)
      if (action === 'approve') return sendMessage(await onApprove(id))
      rejecting = id
      return sendMessage('What should change? For example: "point 2 is too long" or "the clip in the hook looks odd".')
    }
    if (rejecting && message.text) {
      const id = rejecting
      console.log(`Telegram: comment for reel ${id}: ${message.text}`)
      rejecting = null
      return sendMessage(await onReject(id, message.text))
    }
  }

  while (true) {
    try {
      const updates = await call('getUpdates', { offset, timeout: POLL_SECONDS, allowed_updates: ['message', 'callback_query'] })
      for (const update of updates) {
        offset = update.update_id + 1
        await handle(update).catch((error) => sendMessage(`That did not work: ${error.message}`))
      }
    } catch (error) {
      console.error('Telegram listener:', error.message)
      await wait(5000)
    }
  }
}
