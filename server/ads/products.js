import { readCsv } from '../lib/csv.js'
import { breakEvenCost } from './money.js'

const NUMBERS = ['price', 'product_cost', 'delivery_cost', 'return_cost', 'refused_rate']

export async function readProducts() {
  const products = await readCsv('data/products.csv', NUMBERS)
  return products.map((product) => ({ ...product, facts: product.facts.split('|'), break_even: breakEvenCost(product) }))
}
