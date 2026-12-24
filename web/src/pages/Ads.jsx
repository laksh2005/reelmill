import { useEffect, useState } from 'react'
import { api } from '../api.js'

const rupees = (amount) => `₹${amount.toLocaleString('en-IN')}`

export default function Ads() {
  const [products, setProducts] = useState([])
  const [error, setError] = useState('')

  useEffect(() => {
    api('products').then(setProducts, (error) => setError(error.message))
  }, [])

  return (
    <>
      <p>Each product becomes a set of short video ads. Break-even is the most you can pay for one order before you lose money, counting refused deliveries.</p>

      <div className="heading">
        <h1>Products</h1>
      </div>

      {error && <p role="alert" className="error">{error}</p>}

      {products.map((product) => (
        <section key={product.name}>
          <h2>{product.name}</h2>
          <p className="dim">{product.facts.join(' · ')}</p>
          <dl>
            <div><dt>Price</dt><dd>{rupees(product.price)}</dd></div>
            <div><dt>Product cost</dt><dd>{rupees(product.product_cost)}</dd></div>
            <div><dt>Refused</dt><dd>{product.refused_rate * 100}%</dd></div>
            <div className="key"><dt>Break-even</dt><dd>{rupees(product.break_even)}</dd></div>
          </dl>
        </section>
      ))}
    </>
  )
}
