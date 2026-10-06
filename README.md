# ShareSafe — Think before you post

A multi-page website + AI post checker hosted on a **Cloudflare Worker**, using **Groq** for the AI.

| Page | Path | What's on it |
|------|------|--------------|
| Home | `/` | What ShareSafe is, how it works, the risks, safety toolkit, help lines |
| Check My Post | `/check` | AI checker (upload text/image → AI asks questions to think about) + no-AI quick quiz |
| Impact & Future | `/impact` | Our Impact, Our Future, Call to Action |

## Project layout

```
public/            static site (served by Workers Static Assets)
  index.html  check.html  impact.html
  assets/      styles.css, site.js, check.js, logo.webp, icon.png
src/worker.js      Worker: serves the site + POST /api/check → Groq
wrangler.jsonc     Cloudflare config (assets, rate limit, KV, vars)
```

## Abuse protection

1. **Burst rate limit** — Cloudflare Rate Limiting binding: 3 checks per 60 s per IP (`ratelimits` in `wrangler.jsonc`).
2. **Daily quota** — KV namespace `USAGE`: `DAILY_LIMIT` checks per IP per day (default 5). Only successful checks count.
3. Uploads are capped at ~4 MB, images are shrunk to 1024 px and re-encoded on the device (strips GPS/EXIF), and nothing is stored.

## Deploy (step by step)

```bash
npm install
npx wrangler login

# 1. Add your Groq API key (get one at https://console.groq.com/keys)
#    or add it in the dashboard: Settings → Variables and Secrets → Secret
npx wrangler secret put GROQ_API_KEY

# 2. Deploy (the USAGE KV namespace is created automatically on the first deploy)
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
| `DAILY_LIMIT` | `5` | AI checks per person per day |
| `GROQ_TEXT_MODEL` | `llama-3.3-70b-versatile` | Model for text-only checks |
| `GROQ_VISION_MODEL` | `meta-llama/llama-4-scout-17b-16e-instruct` | Model for image checks |

If Groq retires a model, swap the name for a current one from https://console.groq.com/docs/models.
