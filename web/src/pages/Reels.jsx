import { useEffect, useState } from 'react'
import { api } from '../api.js'

const REFRESH_MS = 5000
const SHOWN_IDEAS = 3 // older ones stay in the sheet

const formatDate = (date) => new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })

function Reel({ reel, onRetry }) {
  const title = reel.script?.headline ?? reel.article?.title ?? reel.link
  const hasVideo = reel.status === 'review' || reel.status === 'approved'
  return (
    <li>
      <div>
        <a href={reel.link} target="_blank" rel="noreferrer">{title}</a>
        <p role="status">{reel.status === 'failed' ? `Stopped: ${reel.step}` : reel.step}</p>
        {reel.error && <small>{reel.error}</small>}
        {hasVideo && <video controls preload="metadata" src={`/api/reels/${reel.id}/video`} />}
        {reel.status === 'failed' && <button onClick={() => onRetry(reel.id)}>Retry</button>}
      </div>
    </li>
  )
}

export default function Reels() {
  const [topics, setTopics] = useState(null)
  const [reels, setReels] = useState([])
  const [link, setLink] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function attempt(work) {
    setError('')
    try {
      await work()
    } catch (error) {
      setError(error.message)
    }
  }

  const refresh = async () => setReels(await api('reels'))

  async function findIdeas() {
    setBusy(true)
    await attempt(async () => setTopics(await api('topics', 'POST')))
    setBusy(false)
  }

  const make = (link) => attempt(async () => {
    await api('reels', 'POST', { link })
    setLink('')
    await refresh()
  })

  const retry = (id) => attempt(async () => {
    await api(`reels/${id}/retry`, 'POST')
    await refresh()
  })

  useEffect(() => {
    attempt(async () => setTopics(await api('topics')))
    attempt(refresh)
    const timer = setInterval(() => refresh().catch(console.error), REFRESH_MS)
    return () => clearInterval(timer)
  }, [])

  function submit(event) {
    event.preventDefault()
    make(link)
  }

  return (
    <>
      <p>Pick one of today's ideas or paste a news link. The finished reel goes to Telegram, where you approve it or say what to change.</p>

      <form onSubmit={submit}>
        <input type="url" required value={link} onChange={(event) => setLink(event.target.value)} placeholder="https://" aria-label="News link" />
        <button>Make reel</button>
      </form>

      {error && <p role="alert" className="error">{error}</p>}

      <div className="heading">
        <h1>Ideas</h1>
        <button onClick={findIdeas} disabled={busy}>{busy ? 'Reading the news…' : 'Find new ideas'}</button>
      </div>

      {topics?.ideas.length === 0 && <p className="dim">No ideas yet. Find some to get started.</p>}

      <ol className="rows">
        {topics?.ideas.slice(0, SHOWN_IDEAS).map((idea, index) => (
          <li key={idea.link}>
            <span className="number">{index + 1}</span>
            <div>
              <a href={idea.link} target="_blank" rel="noreferrer">{idea.title}</a>
              <p>{idea.reason}</p>
              <small>{idea.source} · {formatDate(idea.date)}</small>
            </div>
            <button onClick={() => make(idea.link)} aria-label={`Make reel: ${idea.title}`}>Make reel</button>
          </li>
        ))}
      </ol>

      <div className="heading">
        <h1>Reels</h1>
      </div>

      {reels.length === 0 && <p className="dim">Reels you make will appear here.</p>}

      <ul className="rows">
        {reels.map((reel) => <Reel key={reel.id} reel={reel} onRetry={retry} />)}
      </ul>
    </>
  )
}
