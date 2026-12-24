import React from 'react'
import { Composition } from 'remotion'
import { END_CARD_SECONDS, FPS, Reel, framesOf } from './Reel.jsx'

export const Root = () => (
  <Composition
    id="Reel"
    component={Reel}
    width={1080}
    height={1920}
    fps={FPS}
    durationInFrames={1}
    defaultProps={{ headline: '', source: '', scenes: [] }}
    calculateMetadata={({ props }) => ({
      durationInFrames: props.scenes.reduce((total, scene) => total + framesOf(scene.seconds), framesOf(END_CARD_SECONDS)),
    })}
  />
)
