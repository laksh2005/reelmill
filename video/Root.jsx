import React from 'react'
import { Composition } from 'remotion'
import { Ad } from './Ad.jsx'
import { END_CARD_SECONDS, Reel } from './Reel.jsx'
import { FPS, framesOf } from './shared.js'

const totalFrames = (items) => items.reduce((total, item) => total + framesOf(item.seconds), 0)

export const Root = () => (
  <>
    <Composition
      id="Reel"
      component={Reel}
      width={1080}
      height={1920}
      fps={FPS}
      durationInFrames={1}
      defaultProps={{ headline: '', source: '', scenes: [] }}
      calculateMetadata={({ props }) => ({ durationInFrames: totalFrames(props.scenes) + framesOf(END_CARD_SECONDS) })}
    />
    <Composition
      id="Ad"
      component={Ad}
      width={1080}
      height={1920}
      fps={FPS}
      durationInFrames={1}
      defaultProps={{ format: [1080, 1920], parts: [] }}
      calculateMetadata={({ props }) => ({ durationInFrames: Math.max(1, totalFrames(props.parts)), width: props.format[0], height: props.format[1] })}
    />
  </>
)
