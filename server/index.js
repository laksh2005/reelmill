import express from 'express'
import { listen } from './lib/telegram.js'
import { readProducts } from './ads/products.js'
import { approveReel, createReel, listReels, recoverReels, rejectReel, retryReel, videoFile } from './reels/pipeline.js'
import { findTopics, readTopics } from './reels/topics.js'

const PORT = 4000
const app = express()
app.use(express.json())

app.get('/api/topics', async (request, response) => response.json(await readTopics()))
app.post('/api/topics', async (request, response) => response.json(await findTopics()))

app.get('/api/reels', async (request, response) => response.json(await listReels()))
app.post('/api/reels', async (request, response) => {
  if (!URL.canParse(request.body?.link)) return response.status(400).json({ error: 'Enter a full link, starting with https://' })
  response.json(await createReel(request.body.link))
})
app.post('/api/reels/:id/retry', async (request, response) => response.json(await retryReel(request.params.id)))
app.get('/api/reels/:id/video', (request, response) => response.sendFile(videoFile(request.params.id)))

app.get('/api/products', async (request, response) => response.json(await readProducts()))

app.use(express.static('dist'))

app.use((error, request, response, next) => {
  console.error(error)
  if (response.headersSent) return next(error)
  response.status(500).json({ error: 'Something went wrong. Check the server log.' })
})

await recoverReels()
listen({ onApprove: approveReel, onReject: rejectReel })

// Local only: there is no sign-in, so the app must not be reachable from the network.
app.listen(PORT, '127.0.0.1', () => console.log(`Reelmill is running at http://localhost:${PORT}`))
