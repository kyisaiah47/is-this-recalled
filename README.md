![199 searches said OK. They found nothing.](docs/cover.jpg)

# Is this thing recalled?

Show an AI agent a photo of a product label. It reads the brand, model and date code, checks 8,432 official US recalls, and answers **Recalled**, **Not listed** or **Show me more**. Every step it takes is traced with Sentry and printed on a till receipt.

**[Try it](https://kyisaiah47.dev/hackathons/is-this-recalled/)** (no account needed)

**[Read the story](https://dev.to/kyisaiah47/my-agent-said-a-recalled-steamer-wasnt-recalled-199-of-its-searches-said-ok-and-found-nothing-52kg)** · **[Watch the film](https://youtu.be/470gyvSy_wo)** (1:23)

"Not listed" never means "safe". It means the agent found no recall for what it could read.

## What the traces changed

78 runs on each version: 39 products, two runs each. The answer key was written from the recall text before any version ran.

| Version | Change | Right | Called a recalled product "not listed" | Empty searches | Cost per 1,000 checks |
|---|---|---|---|---|---|
| v1 | The official recall search | 68 | 3 | 199 of 310 | $2.02 |
| v2 | My own search over the same records | 65 | 2 | 0 of 162 | $1.53 |
| v3 | An exact code on the label comes first | 62 | 0 | 0 of 161 | $1.57 |
| v4 | Show the text around the matching code | 68 | 0 | 1 of 157 | $1.52 |
| v5 | Recall number required, ranges checked by code | 76 | 0 | 0 of 154 | $1.75 |
| v6 | Full record straight from the search | 75 | 0 | 0 of 154 | $1.53 |
| v7 | Refuse codes it does not understand (live now) | 72 | 0 | 0 of 153 | $1.63 |

**31 products it had never seen (62 runs):** v1 got 40 right with 6 dangerous misses. v6 got 48 right with 3. I wrote v7 after reading those traces, so its rerun (49 right, 1 dangerous miss) is not a fair score.

Every answer, step and trace ID is in [`runs/`](runs). After the tests I rewrote how `src/search.mjs` stores records, to fit the server's memory. I replayed 1,140 recorded queries and lookups against the old code, and all gave the same results.

## Where things are

| | |
|---|---|
| `src/agent.mjs` | The agent loop and all Sentry spans |
| `src/versions.mjs` | All seven versions, still runnable |
| `src/live-api.mjs`, `src/search.mjs` | The official search, and mine |
| `server/` | Cloudflare Worker and the daily spending limits |
| `eval/` | Test photos, answer key, runner and scorer |
| `public/` | The page and the 3D game |
| `stage-src/` | Readable source of the 3D scene, bundled into `public/stage.js` |

## Run it

You need Node 22 or newer, an Anthropic API key and a Sentry DSN.

```sh
npm install
export ANTHROPIC_API_KEY=your-key SENTRY_DSN=your-dsn
eval/all.sh v7 dev 1             # 39 products, about 6 cents
node eval/score.mjs runs/*.jsonl # score the recorded runs, no key needed
```

To host it, change `routes` and `SENTRY_DSN` in `wrangler.jsonc`, then run `npx wrangler secret put ANTHROPIC_API_KEY` and `npm run deploy`.

## Privacy

Photos go to Anthropic to be read. They are not stored, and they never go to Sentry. The trace keeps a short stand-in such as `[photo, 212 KB, not stored]`, plus the words the agent read from the label.

## Credits

Recall records and product photos come from the [US Consumer Product Safety Commission](https://www.cpsc.gov/Recalls). 21 test labels are examples I made, with codes I chose; 4 of them use made-up brands, and `eval/cases.json` marks each one. The fonts are Archivo and Martian Mono (SIL Open Font License). The till pictures are AI-generated, the sound effects were made with AI (Codex), and I built this with AI help. This is not a government service.

Code: MIT.
