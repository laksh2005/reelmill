import { writeFile } from 'node:fs/promises'
import { Client } from '@gradio/client'

// Runs a model on a free Hugging Face Space and saves the video or image it returns.
export async function runSpace({ space, endpoint, input, file }) {
  const client = await Client.connect(space, { token: process.env.HF_TOKEN })
  try {
    const { data } = await client.predict(endpoint, input)
    const result = data[0].video ?? data[0]
    const response = await fetch(result.url)
    if (!response.ok) throw new Error(`Could not download the result (${response.status})`)
    await writeFile(file, Buffer.from(await response.arrayBuffer()))
  } catch (error) {
    // Spaces reject with plain objects as well as errors.
    throw new Error(`${space}: ${error.message ?? JSON.stringify(error)}`)
  } finally {
    client.close()
  }
}
