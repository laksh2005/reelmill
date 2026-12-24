import { setTimeout as wait } from 'node:timers/promises'

// Tried in order, because free models are often overloaded.
const MODELS = ['gemini-2.5-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.8-flash']
const PAUSE_MS = 4000

async function generate(model, prompt, schema, images) {
  const pictures = images.map((data) => ({ inlineData: { mimeType: 'image/jpeg', data: data.toString('base64') } }))
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    signal: AbortSignal.timeout(30_000),
    headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [...pictures, { text: prompt }] }],
      generationConfig: { responseMimeType: 'application/json', responseJsonSchema: schema },
    }),
  })
  const body = await response.json()
  if (!response.ok) throw new Error(body.error.message)
  return JSON.parse(body.candidates[0].content.parts.map((part) => part.text).join(''))
}

// Returns JSON that matches the schema. `check` throws when an answer breaks a rule the schema cannot express.
// `images` are JPEG buffers. A rejected answer is retried with the reason, so the model can correct itself.
export async function askJson({ prompt, schema, check, images = [] }) {
  const errors = []
  let correction = ''
  for (const model of [...MODELS, ...MODELS, ...MODELS]) {
    try {
      const answer = await generate(model, prompt + correction, schema, images)
      try {
        await check(answer)
        return answer
      } catch (error) {
        correction = `\n\nYour last answer was rejected: ${error.message}\nLast answer: ${JSON.stringify(answer)}`
        throw error
      }
    } catch (error) {
      console.error(`${model}: ${error.message}`)
      errors.push(`${model}: ${error.message}`)
      await wait(PAUSE_MS)
    }
  }
  throw new Error(`No model gave a usable answer. ${errors.join(' | ')}`)
}
