import { useEffect, useState } from 'react'
import Reels from './pages/Reels.jsx'
import Ads from './pages/Ads.jsx'

const PAGES = { reels: Reels, ads: Ads }

function currentPage() {
  const page = location.hash.slice(1)
  return page in PAGES ? page : 'reels'
}

function startingTheme() {
  const system = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  return localStorage.getItem('theme') ?? system
}

export default function App() {
  const [page, setPage] = useState(currentPage)
  const [theme, setTheme] = useState(startingTheme)
  const otherTheme = theme === 'dark' ? 'light' : 'dark'
  const Page = PAGES[page]

  useEffect(() => {
    const update = () => setPage(currentPage())
    addEventListener('hashchange', update)
    return () => removeEventListener('hashchange', update)
  }, [])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  function switchTheme() {
    localStorage.setItem('theme', otherTheme)
    setTheme(otherTheme)
  }

  return (
    <div className="column">
      <header>
        <div>
          <div className="name">Reelmill</div>
          <div className="dim">news in, reels out</div>
        </div>
        <nav>
          <a href="#reels" aria-current={page === 'reels' ? 'page' : undefined}>Reels</a>
          <a href="#ads" aria-current={page === 'ads' ? 'page' : undefined}>Ads</a>
          <button className="theme" onClick={switchTheme} aria-label={`Switch to ${otherTheme} theme`}>
            {theme === 'dark' ? '☀' : '☾'}
          </button>
        </nav>
      </header>
      <main>
        <Page />
      </main>
    </div>
  )
}
