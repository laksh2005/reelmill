import { useEffect, useState } from 'react'
import { api } from '../api.js'

const formatDate = (date) => new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })

export default function Reels() {
  const [topics, setTopics] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function load(method) {
    setBusy(true)
    setError('')
    try {
      setTopics(await api('topics', method))
    } catch (error) {
      setError(error.message)
    }
    setBusy(false)
  }

  useEffect(() => {
    load('GET')
  }, [])

  return (
    <>
      <p>Reelmill reads the day's AI and tech news and suggests three stories worth a reel, with a reason for each.</p>

      <div className="heading">
        <h1>Ideas</h1>
        <button onClick={() => load('POST')} disabled={busy}>
          {busy ? 'Reading the news…' : 'Find new ideas'}
        </button>
      </div>

      {error && <p role="alert" className="error">{error}</p>}
      {topics?.ideas.length === 0 && <p className="dim">No ideas yet. Find some to get started.</p>}

      <ol className="ideas">
        {topics?.ideas.map((idea, index) => (
          <li key={idea.link}>
            <span className="number">{index + 1}</span>
            <div>
              <a href={idea.link} target="_blank" rel="noreferrer">{idea.title}</a>
              <p>{idea.reason}</p>
              <small>{idea.source} · {formatDate(idea.date)}</small>
            </div>
          </li>
        ))}
      </ol>
    </>
  )
}
