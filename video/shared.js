import { loadFont } from '@remotion/google-fonts/Inter'

export const FPS = 30
export const framesOf = (seconds) => Math.ceil(seconds * FPS)
export const { fontFamily } = loadFont('normal', { weights: ['500', '800'], subsets: ['latin', 'latin-ext'] })
