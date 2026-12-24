import { readFile, mkdir } from 'node:fs/promises'
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts'

const VOICE = 'en-IN-PrabhatNeural'
const TICKS_PER_SECOND = 10_000_000

// Writes audio.mp3 into dir and returns its path with the timing of every word.
export async function speak(text, dir) {
  await mkdir(dir, { recursive: true })
  const tts = new MsEdgeTTS()
  // The service drops the connection at 96 kbps, so this stays at 48.
  await tts.setMetadata(VOICE, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3, { wordBoundaryEnabled: true })
  const { audioFilePath, metadataFilePath } = await tts.toFile(dir, text)
  tts.close()
  const { Metadata } = JSON.parse(await readFile(metadataFilePath, 'utf8'))
  return { audio: audioFilePath, words: toWords(Metadata) }
}

export function toWords(metadata) {
  return metadata
    .filter((item) => item.Type === 'WordBoundary')
    .map(({ Data }) => ({
      text: Data.text.Text,
      start: Data.Offset / TICKS_PER_SECOND,
      end: (Data.Offset + Data.Duration) / TICKS_PER_SECOND,
    }))
}
