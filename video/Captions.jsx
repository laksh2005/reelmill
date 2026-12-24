import React from 'react'
import { useCurrentFrame, useVideoConfig } from 'remotion'

const WORDS_AT_ONCE = 3

export const Captions = ({ words, top, size }) => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const now = frame / fps
  const spoken = Math.max(0, words.findLastIndex((word) => word.start <= now))
  const first = spoken - (spoken % WORDS_AT_ONCE)

  return (
    <div style={{ position: 'absolute', top, left: 60, right: 60, textAlign: 'center', fontSize: size, fontWeight: 800, letterSpacing: -2, lineHeight: 1.1, textShadow: '0 4px 24px rgba(0,0,0,.75), 0 0 6px rgba(0,0,0,.9)' }}>
      {words.slice(first, first + WORDS_AT_ONCE).map((word, index) => (
        <span key={index} style={{ color: first + index === spoken ? '#ffe14d' : '#fff' }}>{word.text} </span>
      ))}
    </div>
  )
}
