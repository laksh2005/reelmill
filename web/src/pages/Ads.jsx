import { useEffect, useState } from 'react'
import { api } from '../api.js'

const REFRESH_MS = 5000
const rupees = (amount) => `₹${amount.toLocaleString('en-IN')}`

function Ad({ ad }) {
  const failed = ad.checks.filter((check) => !check.passed)
  return (
    <li>
      <div>
        <strong>{ad.name}</strong>
        <p>{ad.hook}</p>
        <small>{ad.status === 'ready' ? `Passed ${ad.checks.length} checks` : 'Rejected'}</small>
        {failed.map((check) => <p key={check.check} className="error">{check.check}: {check.reason}</p>)}
        <video controls preload="metadata" src={`/api/ads/${ad.name}/video`} />
      </div>
    </li>
  )
}

function Product({ product, set, onMake }) {
  const making = set?.status === 'making'
  return (
    <section>
      <div className="heading">
        <h2>{product.name}</h2>
        <button onClick={() => onMake(product.id)} disabled={making} aria-label={`Make ads: ${product.name}`}>{making ? 'Working…' : 'Make ads'}</button>
      </div>
      <p className="dim">{product.facts.join(' · ')}</p>
      <dl>
        <div><dt>Price</dt><dd>{rupees(product.price)}</dd></div>
        <div><dt>Product cost</dt><dd>{rupees(product.product_cost)}</dd></div>
        <div><dt>Refused</dt><dd>{product.refused_rate * 100}%</dd></div>
        <div className="key"><dt>Break-even</dt><dd>{rupees(product.break_even)}</dd></div>
      </dl>
      {set && <p role="status">{set.status === 'failed' ? `Stopped: ${set.error}` : set.step}</p>}
      <ul className="rows">{set?.ads.map((ad) => <Ad key={ad.name} ad={ad} />)}</ul>
    </section>
  )
}

export default function Ads() {
  const [products, setProducts] = useState([])
  const [sets, setSets] = useState([])
  const [review, setReview] = useState({ results: [], hooks: [] })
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

  const refresh = async () => setSets(await api('ads'))

  const make = (id) => attempt(async () => {
    await api(`ads/${id}`, 'POST')
    await refresh()
  })

  async function judgeResults() {
    setBusy(true)
    await attempt(async () => setReview(await api('results', 'POST')))
    setBusy(false)
  }

  useEffect(() => {
    attempt(async () => setProducts(await api('products')))
    attempt(async () => setReview(await api('results')))
    attempt(refresh)
    const timer = setInterval(() => refresh().catch(console.error), REFRESH_MS)
    return () => clearInterval(timer)
  }, [])

  return (
    <>
      <p>Each product becomes a set of short video ads. Break-even is the most you can pay for one order before you lose money, counting refused deliveries.</p>

      {error && <p role="alert" className="error">{error}</p>}

      <div className="heading">
        <h1>Products</h1>
      </div>

      {products.map((product) => (
        <Product key={product.id} product={product} set={sets.find((set) => set.id === product.id)} onMake={make} />
      ))}

      <div className="heading">
        <h1>Results</h1>
        <button onClick={judgeResults} disabled={busy}>{busy ? 'Reading results…' : 'Review results'}</button>
      </div>
      <p className="dim">Uses sample numbers, not a live ad account.</p>

      <ul className="rows">
        {review.results.map((result) => (
          <li key={result.ad}>
            <span className="number decision">{result.decision}</span>
            <div>
              <strong>{result.ad}</strong>
              <p>{result.reason}</p>
              {result.ad === review.winner && <small>Winner</small>}
            </div>
          </li>
        ))}
      </ul>

      {review.hooks.length > 0 && <h2>Hooks to test next</h2>}
      <ul className="rows">
        {review.hooks.map(({ hook }) => <li key={hook}>{hook}</li>)}
      </ul>
    </>
  )
}
