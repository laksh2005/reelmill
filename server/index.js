import express from 'express'
import { findTopics, readTopics } from './reels/topics.js'
import { readProducts } from './ads/products.js'

const PORT = 4000
const app = express()

app.get('/api/topics', async (request, response) => response.json(await readTopics()))
app.post('/api/topics', async (request, response) => response.json(await findTopics()))
app.get('/api/products', async (request, response) => response.json(await readProducts()))

app.use(express.static('dist'))

app.use((error, request, response, next) => {
  console.error(error)
  response.status(500).json({ error: 'Something went wrong. Check the server log.' })
})

// Local only: there is no sign-in, so the app must not be reachable from the network.
app.listen(PORT, '127.0.0.1', () => console.log(`Reelmill is running at http://localhost:${PORT}`))
