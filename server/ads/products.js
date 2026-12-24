import { readFile } from 'node:fs/promises'
import { breakEvenCost } from './money.js'

const NUMBERS = ['price', 'product_cost', 'delivery_cost', 'return_cost', 'refused_rate']

// shortcut: values cannot contain commas, use a CSV parser if a product ever needs one.
export async function readProducts() {
  const [header, ...rows] = (await readFile('data/products.csv', 'utf8')).trim().split(/\r?\n/)
  const columns = header.split(',')
  return rows.map((row) => {
    const values = row.split(',')
    const product = Object.fromEntries(columns.map((column, i) => [column, values[i]]))
    for (const column of NUMBERS) product[column] = Number(product[column])
    return { ...product, facts: product.facts.split('|'), break_even: breakEvenCost(product) }
  })
}
