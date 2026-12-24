// Tried in order, because free models are often overloaded.
const MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']

async function generate(model, prompt, schema) {
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    signal: AbortSignal.timeout(30_000),
    headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: 'application/json', responseJsonSchema: schema },
    }),
  })
  const body = await response.json()
  if (!response.ok) throw new Error(body.error.message)
  return JSON.parse(body.candidates[0].content.parts.map((part) => part.text).join(''))
}

// Returns JSON that matches the schema. `check` throws when an answer breaks a rule the schema cannot express.
export async function askJson({ prompt, schema, check }) {
  const errors = []
  for (const model of MODELS) {
    try {
      const answer = await generate(model, prompt, schema)
      check(answer)
      return answer
    } catch (error) {
      errors.push(`${model}: ${error.message}`)
    }
  }
  throw new Error(`No model gave a usable answer. ${errors.join(' | ')}`)
}
