import { createReadStream } from 'node:fs'
import { OAuth2Client } from 'google-auth-library'
import { sheets as sheetsApi } from '@googleapis/sheets'
import { drive as driveApi } from '@googleapis/drive'

export const REDIRECT_URI = 'http://127.0.0.1:4100'

export const auth = new OAuth2Client({
  clientId: process.env.GOOGLE_CLIENT_ID,
  clientSecret: process.env.GOOGLE_CLIENT_SECRET,
  redirectUri: REDIRECT_URI,
})
auth.setCredentials({ refresh_token: process.env.GOOGLE_REFRESH_TOKEN })

export const sheets = sheetsApi({ version: 'v4', auth })
export const drive = driveApi({ version: 'v3', auth })

export const TABS = {
  'Reel Queue': ['title', 'link', 'source', 'reason', 'status', 'video', 'caption'],
  Products: ['id', 'name', 'photo', 'price', 'product_cost', 'delivery_cost', 'return_cost', 'refused_rate', 'facts', 'break_even'],
  Ads: ['name', 'product', 'angle', 'hook', 'video', 'primary_text', 'headline', 'link', 'status'],
  'Quality Checks': ['ad', 'check', 'passed', 'reason'],
  Results: ['ad', 'spend', 'impressions', 'plays_3s', 'clicks', 'purchases', 'decision', 'reason'],
  'Hook Queue': ['product', 'hook', 'based_on'],
}

const isConnected = () => Boolean(process.env.GOOGLE_REFRESH_TOKEN)

// Replaces everything in a tab. The app's own files are the source of truth; the sheet is a view of them.
export async function writeTab(tab, rows) {
  if (!isConnected()) return console.log(`Google is not connected, so "${tab}" was not updated`)
  const columns = TABS[tab]
  const values = [columns, ...rows.map((row) => columns.map((column) => String(row[column] ?? '')))]
  const spreadsheetId = process.env.GOOGLE_SHEET_ID
  await sheets.spreadsheets.values.clear({ spreadsheetId, range: tab })
  await sheets.spreadsheets.values.update({ spreadsheetId, range: tab, valueInputOption: 'RAW', requestBody: { values } })
}

// Uploads a video to the Drive folder and returns its link.
export async function uploadVideo(file, name) {
  if (!isConnected()) throw new Error('Google is not connected. Run npm run login first')
  const { data } = await drive.files.create({
    requestBody: { name, parents: [process.env.GOOGLE_DRIVE_FOLDER_ID] },
    media: { mimeType: 'video/mp4', body: createReadStream(file) },
    fields: 'webViewLink',
  })
  return data.webViewLink
}
