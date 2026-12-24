import express from 'express'
import cron from 'node-cron'
import { listen } from './lib/telegram.js'
import { adVideoFile, listAdSets, makeAds, recoverAds } from './ads/pipeline.js'
import { readProducts } from './ads/products.js'
import { readReview, reviewResults } from './ads/review.js'
import { approveReel, createReel, listReels, recoverReels, rejectReel, retryReel, syncReelQueue, videoFile } from './reels/pipeline.js'
import { findTopics, readTopics } from './reels/topics.js'

const PORT = 4000
const app = express()
app.use(express.json())

async function findIdeas() {
  const topics = await findTopics()
  await syncReelQueue().catch(console.error)
  return topics
}

app.get('/api/topics', async (request, response) => response.json(await readTopics()))
app.post('/api/topics', async (request, response) => response.json(await findIdeas()))

app.get('/api/reels', async (request, response) => response.json(await listReels()))
app.post('/api/reels', async (request, response) => {
  if (!URL.canParse(request.body?.link)) return response.status(400).json({ error: 'Enter a full link, starting with https://' })
  response.json(await createReel(request.body.link))
})
app.post('/api/reels/:id/retry', async (request, response) => response.json(await retryReel(request.params.id)))
app.get('/api/reels/:id/video', (request, response) => response.sendFile(videoFile(request.params.id)))

app.get('/api/products', async (request, response) => response.json(await readProducts()))
app.get('/api/ads', async (request, response) => response.json(await listAdSets()))
app.post('/api/ads/:product', async (request, response) => response.json(await makeAds(request.params.product)))
app.get('/api/ads/:name/video', async (request, response) => response.sendFile(await adVideoFile(request.params.name)))
app.get('/api/results', async (request, response) => response.json(await readReview()))
app.post('/api/results', async (request, response) => response.json(await reviewResults()))

app.use(express.static('dist'))

app.use((error, request, response, next) => {
  console.error(error)
  if (response.headersSent) return next(error)
  response.status(500).json({ error: 'Something went wrong. Check the server log.' })
})

await recoverReels()
await recoverAds()
listen({ onApprove: approveReel, onReject: rejectReel })
cron.schedule('0 8 * * *', () => findIdeas().catch(console.error), { timezone: 'Asia/Kolkata' })

// Local only: there is no sign-in, so the app must not be reachable from the network.
app.listen(PORT, '127.0.0.1', () => console.log(`Reelmill is running at http://localhost:${PORT}`))
