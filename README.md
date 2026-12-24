# Reelmill

Reelmill turns a news link into a finished vertical reel, and a product row into short video ads. People choose, approve or reject. The software does the editing.

- **Reels:** finds AI and tech news, collects sourced facts, writes a script, and produces a captioned 9:16 video with a consistent presenter.
- **Ads:** finds buyer problems, writes hooks and bodies, joins them into ads, checks their quality and prepares them for Meta.

## Status

Early development. The workflows are not runnable yet.

## Structure

| Folder | Contents |
|---|---|
| `web/` | React app |
| `server/` | API, schedules and the two workflows |
| `video/` | Remotion video templates |
| `data/` | Product and research inputs |

## Setup

Requires Node 22, Python 3.10 and ffmpeg.

1. Run `npm install`, then `npx playwright install --only-shell chromium`.
2. Create the voice environment: `python -m venv .venv`, then `.venv/Scripts/pip install -r requirements.txt` (`.venv/bin/pip` on macOS and Linux).
3. Copy `.env.example` to `.env` and fill in the keys. Git ignores `.env`.
4. Run `npm run login` to connect Google. It creates the sheet and Drive folder, and only has access to files it creates.
5. Run `npm run build`, then `npm start`, and open http://localhost:4000.

Run the tests with `npm test`.
