# ShareSafe — Think before you post

A multi-page website + AI post checker hosted on a **Cloudflare Worker**, using **Groq** for the AI.

| Page | Path | What's on it |
|------|------|--------------|
| Home | `/` | What ShareSafe is, problem teaser |
| The Problem | `/problem` | The Problem, Data-to-Damage Cycle, real-world data, who is most at risk (chart), justification |
| Campaign | `/campaign` | Campaign video, key messages, share button |
| Research | `/research` | Term 3 interviews, improvements, references |
| Check My Post | `/check` | AI checker (upload text/image → AI asks questions to think about) + Check Before You Share quiz |
| Toolkit | `/toolkit` | Digital Safety Toolkit action cards + Australian help services |
| Impact & Future | `/impact` | Our Impact, Our Future (roadmap, scale & growth, finances), Call to Action |

## Project layout

```
public/            static site (served by Workers Static Assets)
  index.html  problem.html  research.html  check.html  toolkit.html  impact.html  campaign.html
  assets/      styles.css, site.js, check.js, logo.webp, icon.png
src/worker.js      Worker: serves the site + POST /api/check → Groq
wrangler.jsonc     Cloudflare config (assets, rate limit, KV, vars)
```

## Abuse protection

1. **Rate limit** — Cloudflare Rate Limiting binding: 3 checks per 60 s per IP (`ratelimits` in `wrangler.jsonc`). No storage or IDs to set up.
2. **Per-visit limit** — the page allows 5 AI checks per visit (in memory only).
3. **Nothing is stored** — no database or KV. The AI's answer only lives on the page and is gone after a refresh.
4. Uploads are capped at ~4 MB, images are shrunk to 1024 px and re-encoded on the device (strips GPS/EXIF), and nothing is stored.

## Deploy (step by step)

```bash
npm install
npx wrangler login

# 1. Add your Groq API key (get one at https://console.groq.com/keys)
#    or add it in the dashboard: Settings → Variables and Secrets → Secret
npx wrangler secret put GROQ_API_KEY

# 2. Deploy
npm run deploy
```

To use a custom domain, uncomment the `routes` block in `wrangler.jsonc` (the domain must be on Cloudflare).

## Local development

```bash
cp .dev.vars.example .dev.vars   # then put your real Groq key in it
npm run dev                      # http://localhost:8787
```

## Settings (`vars` in `wrangler.jsonc`)

| Var | Default | Meaning |
|-----|---------|---------|
| `GROQ_TEXT_MODELS` | `openai/gpt-oss-120b, …` | Models for text-only checks, tried in order |
| `GROQ_VISION_MODELS` | `qwen/qwen3.8-27b, …` | Models for image checks, tried in order |

If Groq retires a model, the next one in the list is used. Add current names from https://console.groq.com/docs/models.

## Checking the AI is set up

Visit `/api/status` on the live site. It reports whether `GROQ_API_KEY` is set, whether Groq accepts it, and which configured models are available.

## Adding the campaign video

The campaign video lives in `public/assets/campaign.mp4` (H.264) with `campaign.webm` (VP9) as a backup format and `campaign-poster.jpg` as the cover. The Worker serves videos itself (`run_worker_first`) so byte-range requests work on iPhone/Safari.

To swap it, replace those files (max 25 MB each on Cloudflare), or set `data-video` in `public/campaign.html` to a YouTube, Vimeo or Google Drive link. To re-compress a new video:

```bash
ffmpeg -i input.mp4 -c:v libx264 -preset slow -crf 24 -maxrate 1500k -bufsize 3000k -pix_fmt yuv420p -c:a aac -b:a 128k -movflags +faststart public/assets/campaign.mp4
ffmpeg -i input.mp4 -c:v libvpx-vp9 -b:v 0 -crf 36 -row-mt 1 -c:a libopus -b:a 96k public/assets/campaign.webm
```
