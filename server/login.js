// One-time setup: signs in to Google, creates the sheet and folder, and saves their IDs to .env.
import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { REDIRECT_URI, auth, drive, sheets } from './lib/google.js'

const TABS = {
  'Reel Queue': ['id', 'title', 'link', 'source', 'reason', 'status', 'video', 'caption'],
  Products: ['name', 'photo', 'price', 'product_cost', 'delivery_cost', 'return_cost', 'refused_rate', 'facts'],
  Ads: ['name', 'video', 'primary_text', 'headline', 'link', 'status'],
  'Quality Checks': ['ad', 'check', 'passed', 'reason', 'checked_at'],
  Results: ['ad', 'spend', 'impressions', 'plays_3s', 'clicks', 'purchases', 'decision', 'reason'],
  'Hook Queue': ['product', 'angle', 'hook', 'based_on', 'status'],
}

function waitForCode(state) {
  return new Promise((resolve, reject) => {
    const server = createServer((request, response) => {
      const params = new URL(request.url, REDIRECT_URI).searchParams
      if (params.get('state') !== state) return response.writeHead(400).end('Unexpected request')
      response.end('You can close this tab and return to the terminal.')
      server.close()
      if (params.get('code')) resolve(params.get('code'))
      else reject(new Error(`Google sign-in failed: ${params.get('error')}`))
    })
    server.on('error', reject)
    server.listen(new URL(REDIRECT_URI).port, '127.0.0.1')
  })
}

async function saveToEnv(values) {
  let env = await readFile('.env', 'utf8')
  for (const [key, value] of Object.entries(values)) {
    env = env.replace(new RegExp(`^${key}=.*$`, 'm'), () => `${key}=${value}`)
  }
  await writeFile('.env', env)
}

if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
  throw new Error('Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to .env first')
}

const state = randomUUID()
// drive.file only reaches files this app creates, not the rest of the Drive.
const scope = 'https://www.googleapis.com/auth/drive.file'
const url = auth.generateAuthUrl({ access_type: 'offline', prompt: 'consent', scope, state })
console.log(`Open this link to sign in:\n\n${url}\n`)

const { tokens } = await auth.getToken(await waitForCode(state))
auth.setCredentials(tokens)
await saveToEnv({ GOOGLE_REFRESH_TOKEN: tokens.refresh_token })

if (!process.env.GOOGLE_DRIVE_FOLDER_ID) {
  const { data } = await drive.files.create({
    requestBody: { name: 'Reelmill', mimeType: 'application/vnd.google-apps.folder' },
  })
  await saveToEnv({ GOOGLE_DRIVE_FOLDER_ID: data.id })
}

if (!process.env.GOOGLE_SHEET_ID) {
  const toCell = (text) => ({ userEnteredValue: { stringValue: text } })
  const { data } = await sheets.spreadsheets.create({
    requestBody: {
      properties: { title: 'Reelmill' },
      sheets: Object.entries(TABS).map(([title, columns]) => ({
        properties: { title, gridProperties: { frozenRowCount: 1 } },
        data: [{ rowData: [{ values: columns.map(toCell) }] }],
      })),
    },
  })
  await saveToEnv({ GOOGLE_SHEET_ID: data.spreadsheetId })
}

console.log('Signed in. The sheet and Drive folder are ready.')
