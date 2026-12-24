import React from 'react'
import { AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'
import { Video } from '@remotion/media'

const cover = { width: '100%', height: '100%', objectFit: 'cover' }

const Label = ({ children }) => (
  <div style={{ position: 'absolute', left: 60, right: 140, bottom: 130 }}>
    <span style={{ background: '#111', color: '#fff', fontSize: 50, fontWeight: 800, lineHeight: 1.35, padding: '4px 16px', boxDecorationBreak: 'clone', WebkitBoxDecorationBreak: 'clone' }}>
      {children}
    </span>
  </div>
)

export const Shot = ({ shot, hideText }) => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const enter = spring({ frame, fps, config: { damping: 200 }, durationInFrames: 10 })
  const zoom = interpolate(frame, [0, 120], [1, 1.08])

  if (shot.type === 'clip') return <Video muted loop objectFit="cover" src={staticFile(shot.src)} style={{ width: '100%', height: '100%' }} />

  if (shot.type === 'source') {
    return (
      <AbsoluteFill style={{ background: '#fff' }}>
        <Img src={staticFile(shot.src)} style={{ ...cover, transform: `scale(${zoom})` }} />
        {!hideText && <Label>{shot.text}</Label>}
      </AbsoluteFill>
    )
  }

  const isNumber = shot.type === 'number'
  return (
    <AbsoluteFill style={{ background: isNumber ? '#fff' : '#111', color: isNumber ? '#e5261f' : '#fff', padding: '385px 140px 120px 60px' }}>
      {!hideText && (
        <div style={{ opacity: enter, transform: `translateY(${(1 - enter) * 60}px)` }}>
          <div style={{ fontSize: isNumber ? 210 : 104, fontWeight: 800, lineHeight: 1.02, letterSpacing: isNumber ? -10 : -4 }}>{shot.text}</div>
          {isNumber && <div style={{ marginTop: 20, color: '#111', fontSize: 54, fontWeight: 500 }}>{shot.detail}</div>}
        </div>
      )}
    </AbsoluteFill>
  )
}
