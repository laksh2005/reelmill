# Reelmill

Reelmill turns a news link into a finished vertical reel, and a product row into short video ads. People choose, approve or reject. The software does the editing.

- **Reels:** finds AI and tech news, collects sourced facts, writes a script, and produces a captioned 9:16 video with a consistent presenter.
- **Ads:** finds buyer problems, writes hooks and bodies, joins them into ads, checks their quality and prepares them for Meta.

## How it works

**Reels**
1. Every day at 8:00 (India time) it reads Hacker News and TechCrunch and puts the three best stories in the Reel Queue, each with a reason. You pick one, or paste any news link.
2. It collects facts with their links. The script may only use those facts, and a second pass compares every line with them.
3. It makes the voice, the lip-synced presenter, clips and highlighted screenshots, then edits everything into a 1080x1920 video.
4. Telegram shows the result. Approve saves it to Drive with a caption. Reject with a comment redoes only the scene you mention.

**Ads**
1. It reads a row of `data/products.csv` and the reviews and competitor ads in `data/research.json`, and ranks the buyer problems by how often they appear.
2. It writes two angles with two hooks each. Every product becomes four ads, plus one in 4:5.
3. Hooks and bodies are rendered separately and joined, so a shared body is only made once.
4. Every ad is checked for length, format, product use, price, text size, honest claims and visual faults. Failed ads are never uploaded.
5. Results lead to stop, keep or remake with a reason, and the best ad gets new hooks to test. The numbers in `data/sample-results.csv` are made up for demonstration.

## Tools

Everything runs on free tiers. Total spent so far: ₹0.

| Job | Tool |
|---|---|
| Writing, fact checks and visual checks | Gemini Flash models |
| Voice | Kokoro, on this computer, with word timings from faster-whisper |
| Presenter lip sync | MoDA on Hugging Face, with LeapTalk as backup. When the free Hugging Face GPU runs out, LeapTalk runs on a free Kaggle GPU |
| Reel clips | LTX Video on Hugging Face |
| Product scenes and clips | Qwen Image Edit and Wan 2.2 on Hugging Face |
| Editing | Remotion and ffmpeg |
| Approval, files and tracking | Telegram, Google Drive and Google Sheets |

The presenter is a fictional, AI-generated person. The product photo is AI-generated too.

## Your own photos

Put photos in `data/my-photos/<product id>/`, named `product`, `problem`, `in_use` and `result` (`.jpg` or `.png`). Ads use them as they are, so no GPU is needed for those shots. Git ignores this folder.

## Not finished

- The free Hugging Face GPU allowance is small. Presenter clips then move to Kaggle, which adds about 8 minutes of setup per batch. AI product shots still need Hugging Face: the 20B edit model only fits Kaggle's 16 GB GPU without its speed-up add-on, and then each photo takes about 30 minutes. To skip the GPU, put your own photos in `data/my-photos/<product id>/` named `product`, `problem`, `in_use` and `result` (jpg, png or webp). Finished parts are kept, so Retry continues from there.
- Reviews in `data/research.json` were copied by hand from Amazon.in without their page links. Shops block automated reading, so a new product's research is also added by hand: `{ "id": 1, "product": "cupboard-light", "type": "review", "link": "", "text": "" }`, at least three per product.
- Ad results come from a file, not from a live Meta account.

## Structure

| Folder | Contents |
|---|---|
| `web/` | React app |
| `server/` | API, schedules and the two workflows |
| `video/` | Remotion video templates |
| `data/` | Products, buyer research and sample ad results |

## Setup

Requires Node 22, Python 3.12 and ffmpeg. GPU work runs on free Hugging Face Spaces and, when their quota runs out, on Kaggle (add `KAGGLE_USERNAME` and `KAGGLE_KEY` to `.env`, the Kaggle tool comes with `requirements.txt`).

1. Run `npm install`, then `npx playwright install --only-shell chromium`.
2. Create the voice environment: `python -m venv .venv`, then `.venv/Scripts/pip install -r requirements.txt` (`.venv/bin/pip` on macOS and Linux). Then run `.venv/Scripts/pip uninstall -y spacy-curated-transformers curated-transformers`: Kokoro does not need them, and they break on new PyTorch versions.
3. Copy `.env.example` to `.env` and fill in the keys. Git ignores `.env`.
4. Run `npm run login` to connect Google. It creates the sheet and Drive folder, and only has access to files it creates.
5. Run `npm run build`, then `npm start`, and open http://localhost:4000.

Run the tests with `npm test`.
