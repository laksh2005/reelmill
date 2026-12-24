import Parser from 'rss-parser'

const HACKER_NEWS = 'https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=30'
const TECHCRUNCH = 'https://techcrunch.com/category/artificial-intelligence/feed/'

async function hackerNews() {
  const response = await fetch(HACKER_NEWS, { signal: AbortSignal.timeout(15_000) })
  if (!response.ok) throw new Error(`Hacker News returned ${response.status}`)
  const { hits } = await response.json()
  return hits
    .filter((hit) => hit.url)
    .map((hit) => ({ source: 'Hacker News', title: hit.title, link: hit.url, date: hit.created_at }))
}

async function techCrunch() {
  const { items } = await new Parser({ timeout: 15_000, headers: { 'User-Agent': 'Reelmill/1.0' } }).parseURL(TECHCRUNCH)
  return items.map((item) => ({ source: 'TechCrunch', title: item.title, link: item.link, date: item.isoDate }))
}

// One source being down should not stop the day's topics.
export async function fetchNews() {
  const results = await Promise.allSettled([hackerNews(), techCrunch()])
  for (const { reason } of results) if (reason) console.error('News source failed:', reason.message)
  const stories = results.flatMap((result) => result.value ?? [])
  if (!stories.length) throw new Error('No news source responded')
  return stories
}
