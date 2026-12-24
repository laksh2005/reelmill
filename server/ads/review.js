import { readFile, writeFile } from 'node:fs/promises'
import { readCsv } from '../lib/csv.js'
import { writeTab } from '../lib/google.js'
import { listAdSets } from './pipeline.js'
import { readProducts } from './products.js'
import { findWinner, judge } from './results.js'
import { writeHooks } from './scripts.js'

const FILE = 'runs/results.json'
const NUMBERS = ['spend', 'impressions', 'plays_3s', 'clicks', 'purchases']

// Decides what to do with every ad, then queues new hooks for the best one.
export async function reviewResults() {
  const products = await readProducts()
  const productOf = (ad) => products.find((product) => ad.startsWith(`${product.id}_`))
  const rows = await readCsv('data/sample-results.csv', NUMBERS)
  const results = rows.map((row) => ({ ...row, ...judge(row, productOf(row.ad).break_even) }))
  await writeTab('Results', results)

  const winner = findWinner(results)
  const ad = (await listAdSets()).flatMap((set) => set.ads).find((item) => item.name === winner?.ad)
  const hooks = ad ? (await writeHooks(productOf(ad.name), ad)).map((hook) => ({ product: ad.product, hook, based_on: ad.name })) : []
  await writeTab('Hook Queue', hooks)

  const review = { results, winner: winner?.ad, hooks }
  await writeFile(FILE, JSON.stringify(review, null, 2))
  return review
}

export const readReview = () => readFile(FILE, 'utf8').then(JSON.parse, () => ({ results: [], hooks: [] }))
