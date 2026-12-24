import React from 'react'
import { AbsoluteFill, Img, Series, interpolate, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'
import { Audio, Video } from '@remotion/media'
import { Captions } from './Captions.jsx'
import { fontFamily, framesOf } from './shared.js'

// Reels covers about the top 14%, the bottom 35% and the edges, so text stays between these lines.
const TEXT_TOP = 0.16
const CAPTION_TOP = 0.57

const Picture = ({ src }) => {
  const frame = useCurrentFrame()
  if (src.endsWith('.mp4')) return <Video muted loop objectFit="cover" src={staticFile(src)} style={{ width: '100%', height: '100%' }} />
  const zoom = interpolate(frame, [0, 180], [1.06, 1.16])
  const sway = Math.sin(frame / 22) * 7
  return <Img src={staticFile(src)} style={{ width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${zoom}) translate(${sway}px, ${sway / 2}px)` }} />
}

const Part = ({ part }) => {
  const { height } = useVideoConfig()
  const isOffer = part.screen.includes('₹')
  return (
    <AbsoluteFill>
      <Picture src={part.src} />
      <Audio src={staticFile(part.audio)} />
      <div style={{ position: 'absolute', top: height * TEXT_TOP, left: 80, right: 80, textAlign: 'center' }}>
        <span style={{ background: isOffer ? '#e5261f' : '#fff', color: isOffer ? '#fff' : '#111', fontSize: isOffer ? 84 : 72, fontWeight: 800, lineHeight: 1.45, letterSpacing: -2, padding: '6px 24px', borderRadius: 16, boxDecorationBreak: 'clone', WebkitBoxDecorationBreak: 'clone' }}>
          {part.screen}
        </span>
      </div>
      <Captions words={part.words} top={height * CAPTION_TOP} size={58} />
    </AbsoluteFill>
  )
}

export const Ad = ({ parts }) => (
  <AbsoluteFill style={{ background: '#111', fontFamily }}>
    <Series>
      {parts.map((part, index) => (
        <Series.Sequence key={index} durationInFrames={framesOf(part.seconds)}>
          <Part part={part} />
        </Series.Sequence>
      ))}
    </Series>
  </AbsoluteFill>
)
