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
