import React from 'react'
import { AbsoluteFill, Series, staticFile, useCurrentFrame, interpolate } from 'remotion'
import { Audio, Video } from '@remotion/media'
import { loadFont } from '@remotion/google-fonts/Inter'
import { Captions } from './Captions.jsx'
import { Shot } from './Shot.jsx'

export const FPS = 30
export const END_CARD_SECONDS = 2.5
export const framesOf = (seconds) => Math.ceil(seconds * FPS)

const { fontFamily } = loadFont('normal', { weights: ['500', '800'], subsets: ['latin'] })
const HALF = 960

const Headline = ({ text }) => {
  const shift = interpolate(useCurrentFrame(), [0, 6], [-40, 0], { extrapolateRight: 'clamp' })
  return (
    <div style={{ position: 'absolute', top: 220, left: 60, right: 140, transform: `translateX(${shift}px)` }}>
      <span style={{ background: '#e5261f', color: '#fff', fontSize: 76, fontWeight: 800, lineHeight: 1.28, letterSpacing: -2, padding: '4px 18px', boxDecorationBreak: 'clone', WebkitBoxDecorationBreak: 'clone' }}>
        {text}
      </span>
    </div>
  )
}

const PointNumber = ({ number }) => (
  <div style={{ position: 'absolute', top: 210, left: 60, width: 130, height: 130, background: '#e5261f', color: '#fff', fontSize: 92, fontWeight: 800, display: 'grid', placeItems: 'center' }}>
    {number}
  </div>
)

const Scene = ({ scene, headline, number }) => {
  const frames = framesOf(scene.seconds)
  const perShot = Math.floor(frames / scene.shots.length)
  return (
    <AbsoluteFill>
      <Audio src={staticFile(scene.audio)} />
      <Video muted objectFit="cover" src={staticFile(scene.presenter)} style={{ position: 'absolute', top: HALF, width: 1080, height: HALF }} />
      <Series>
        {scene.shots.map((shot, index) => {
          const isLast = index === scene.shots.length - 1
          // AI clips cut to full screen; everything else shares the frame with the presenter.
          const height = shot.type === 'clip' && scene.role === 'point' ? HALF * 2 : HALF
          return (
            <Series.Sequence key={index} durationInFrames={isLast ? frames - perShot * index : perShot}>
              <div style={{ position: 'absolute', width: 1080, height, overflow: 'hidden' }}>
                <Shot shot={shot} hideText={scene.role === 'hook'} />
              </div>
            </Series.Sequence>
          )
        })}
      </Series>
      {scene.role === 'hook' && <Headline text={headline} />}
      {scene.role === 'point' && <PointNumber number={number} />}
      <Captions words={scene.words} />
    </AbsoluteFill>
  )
}

const EndCard = ({ source }) => (
  <AbsoluteFill style={{ background: '#e5261f', color: '#fff', padding: '0 90px', justifyContent: 'center' }}>
    <div style={{ fontSize: 130, fontWeight: 800, lineHeight: 1, letterSpacing: -5 }}>Follow for daily AI news</div>
    <div style={{ marginTop: 48, fontSize: 38, fontWeight: 500 }}>Source: {source}</div>
    <div style={{ marginTop: 12, fontSize: 38, fontWeight: 500 }}>Presenter is AI generated</div>
  </AbsoluteFill>
)

export const Reel = ({ headline, source, scenes }) => (
  <AbsoluteFill style={{ background: '#fff', fontFamily }}>
    <Audio src={staticFile('music.mp3')} volume={0.09} loop />
    <Series>
      {scenes.map((scene, index) => (
        <Series.Sequence key={index} durationInFrames={framesOf(scene.seconds)}>
          <Scene scene={scene} headline={headline} number={index} />
        </Series.Sequence>
      ))}
      <Series.Sequence durationInFrames={framesOf(END_CARD_SECONDS)}>
        <EndCard source={source} />
      </Series.Sequence>
    </Series>
  </AbsoluteFill>
)
