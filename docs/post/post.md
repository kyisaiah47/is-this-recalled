---
title: "My agent said a recalled steamer wasn't recalled. 199 of its searches said OK and found nothing."
published: false
tags: devchallenge, sentrychallenge, ai, javascript
cover_image: IMG/cover.jpg
---

*This is a submission for the [Sentry Agent Tracing Challenge](https://dev.to/challenges/sentry-2026-12-02)*

I showed my agent the label of a PurSteam PS-510 travel steamer. It searched the official US recall list five times and answered: **not listed**.

That steamer was recalled in February 2026, after 80 reports of it spraying hot water. (I ran each test twice. The other run got it right, which is worse in a way: the bug came and went.)

Nothing had crashed. In Sentry the trace had 10 spans, every one `ok`, and "Issues 0". Then I clicked on a search and saw its result size: **2 bytes**. That is `[]`, an empty list.

![A Sentry trace of version 1. The selected search_recalls span has Result Size 2 B and status ok](IMG/1-empty-ok.png)
*The trace that started this. Look at "Result Size: 2 B" and, further down, "status: ok".*

## What I Built

**Is this thing recalled?** is an agent for anyone holding a second-hand baby lounger, a power bank or a steamer and wondering if it was ever recalled. Show it a photo of the label. It reads the brand, model and date code, checks 8,432 official recalls from the US Consumer Product Safety Commission (CPSC), and gives one of three answers:

- **Recalled**, with the recall number
- **Not listed**, which never means "safe"
- **Show me more**, with the exact code it needs to see

The date code matters. Many recalls cover only some batches, so the right model with the wrong month is not recalled.

- **Model:** Claude Haiku 5.5 (`claude-haiku-5-5`), which reads the photo and picks the tools
- **Harness:** my own loop in plain JavaScript, no framework. The same code runs in Node for tests and in a Cloudflare Worker for the live page
- **Tools:** `search_recalls`, `get_recall`, `check_code` (from version 5) and `submit_verdict`

## Demo

**[Try it here](https://kyisaiah47.dev/hackathons/is-this-recalled/)**. No account needed. Play eight rounds against the AI: look at the label, stamp your answer, then see its steps on the till receipt. You can also check your own photo, or print version 1's run on the same label. Each visitor gets 12 checks, and the page stops at $2 a day.

{% embed https://youtu.be/dv_BwhnoBUs %}

## Code

{% github kyisaiah47/is-this-recalled no-readme %}

All seven versions still run. The repo also holds the test photos, the answer key and every scored answer with its trace ID.

## How I Traced My Agent with Sentry

I used `@sentry/node` for tests and `@sentry/cloudflare` for the live page. My loop calls the model with plain `fetch`, so I made the spans myself, using Sentry's `gen_ai` names. That is enough for the Agents page, token counts and Conversations to work.

```js
Sentry.init({ dsn, tracesSampleRate: 1, environment: 'test-set',
  release: `recall-agent@${version}`, sendDefaultPii: false, defaultIntegrations: false });
```

| Span | One per | What I put on it |
|---|---|---|
| `gen_ai.invoke_agent` | photo check | version, verdict, recall number, total tokens |
| `gen_ai.chat` | model call | messages, tokens in and out, cached tokens, stop reason |
| `gen_ai.execute_tool` | tool call | arguments, result, **`recall.hits`** |

`recall.hits` turned out to be the most useful line in the project. It is the number of recalls a search found:

```js
return {
  hits: rows.length,
  text: JSON.stringify(rows.map(slim)),
  attributes: {
    'recall.query': JSON.stringify(input),
    'recall.hits': rows.length,
    'http.response.status_code': status,
  },
};
```

Each version of the agent is its own **release**, so one Sentry query can compare all seven. Photos never go to Sentry. The trace keeps a stand-in such as `[photo, 98 KB, not stored]`.

## What the Traces Showed

### 1. How it performs

I tested every version on 39 products, twice each. The answer key was written from the recall text before any version ran.

| Version | What changed | Right, of 78 | Recalled, but it said "not listed" | Empty searches | Median time | Median tokens in | Cost per 1,000 |
|---|---|---|---|---|---|---|---|
| **v1** | The official recall search | 68 | **3** | **199 of 310** | 6.1 s | 12,452 | $2.02 |
| **v2** | My own search, same records | 65 | 2 | 0 of 162 | 5.1 s | 10,582 | $1.53 |
| **v3** | Exact code on the label comes first | 62 | 0 | 0 of 161 | 5.0 s | 10,818 | $1.57 |
| **v4** | Show the text around the matching code | 68 | 0 | 1 of 157 | 5.0 s | 10,767 | $1.52 |
| **v5** | Recall number required, dates checked by code | **76** | 0 | 0 of 154 | 5.0 s | 12,619 | $1.75 |
| **v6** | Search returns the full record | 75 | 0 | 0 of 154 | 4.5 s | 10,264 | $1.53 |
| **v7** | Refuses date codes it can't place (live now) | 72 | 0 | 0 of 153 | 5.1 s | 10,598 | $1.63 |

"Right" means the right verdict *and* the right recall number. Costs use Anthropic's price list.

**The time goes to the model, not the tools.** In v1, model calls were 90% of the total time. So the way to go faster was fewer turns. In v6 the search returns the whole record, so the agent rarely has to fetch it. Model calls fell from 245 to 204 over the 78 runs, and a check got half a second faster and 13% cheaper than in v5.

### 2. What went wrong, and how I fixed it

#### Bug 1: "OK" with nothing inside

I opened the empty search and read its input.

![The same span on its Input tab: manufacturer PurSteam, product_name Steamer](IMG/2-empty-input.png)
*A sensible question: maker "PurSteam", product "Steamer". It found 0 recalls.*

The official search only finds **exact text**. You can check this yourself:

```bash
API='https://www.saferproducts.gov/RestWebServices/Recall?format=json'
curl "$API&ProductName=PurSteam"            # 1 recall
curl "$API&ProductName=PurSteam%20Steamer"  # []  and HTTP 200
```

The record is called "PurSteam Mighty Lil Steamers and PurSteam Elite Travel Steamers". "PurSteam Steamer" is not in there word for word, so you get nothing, politely. Searching by model number can't work either: that field is blank in all 8,432 records.

The agent did what many people would do with five friendly answers and no match. It said "not listed".

How often was this happening? I asked Sentry for searches with `recall.hits` of 0, grouped by release:

![Sentry Explore: empty searches grouped by release. v1 has 404, v4, v6 and v7 have 1 each. All have status ok](IMG/7-empties.png)
*Every empty search in the test runs, by version. All of them have status `ok`.*

*(The 404 covers all my v1 test runs: 199 in the table above, 117 in the fair test below, and 88 from a first batch I ran while setting up.)*

**The fix (v2):** my own search over the same official records. It ignores spaces, dashes and word order, and tells the agent which words matched nothing at all. Empty searches went from 199 to 0. The same steamer now takes one search:

![A Sentry trace of version 7: one search for PurSteam PS-510 Mini Steamer, 3.68 seconds, 5 spans](IMG/3-one-search.png)
*Same label, version 7. One search, 5 spans instead of 10, 3.68 s instead of 5.59 s. Answer: recalled, number 26250.*

#### Bug 2: my fix made the score worse

With no empty searches left, I expected a better score. It fell from 68 to 65.

The traces gave two reasons, and both were mine:

- **An optional field.** The agent found the right recall but left out its number 9 times. My tool said the number was optional.
- **A cut-off description.** For one high chair, the right recall came back *first*. I had trimmed its text just before the model number, so the agent moved on to a different one.

**The fix (v4 and v5):** show the text around the matching code, and make the recall number required. The score went to 76.

#### Bug 3: green and wrong, red and right

This one is my favorite. A steam cleaner has batch code `0326-01`, which is March 2026. The recall covers `0118-01` to `0425-05`, January 2018 to April 2025. So this one is **not** covered.

I ran the same photo twice. In the first run, every span was green:

![Sentry trace with no errors. The check_code output says 0326-01 is INSIDE the range 0118-01 to 0425-05 (number)](IMG/5-green-wrong.png)
*My own date checker: "0326-01 is INSIDE the range 0118-01 to 0425-05 (number)." It compared the codes as plain numbers. The verdict was wrong.*

In the second run, the same tool failed:

![Sentry trace with a red error on check_code: "0326-01" does not fit MMYY](IMG/6-red-right.png)
*A red error: "0326-01" does not fit MMYY. The agent tried again with just `0326`, learned it was outside the range, and got it right.*

If I had only looked at red spans, I would have "fixed" the good run and missed the bad one.

**The fix (v7):** the checker now refuses to compare a code like this as a plain number, and tells the agent to work out the date first. A clear error helps the agent more than a confident wrong answer.

### 3. The fair test

By now I had changed the agent five times while looking at the same 39 products, so I needed products it had never seen. I ran v1 and v6 once on 31 new ones, twice each:

| | Right, of 62 | Recalled, but it said "not listed" | False alarms | Empty searches |
|---|---|---|---|---|
| **v1** | 40 | 6 | 2 | 117 of 216 |
| **v6** | **48** | **3** | **1** | 1 of 138 |

Better, but not perfect: 48 of 62 is well below the 75 of 78 it got on products I had tuned on. Two of the three remaining misses were one carabiner, where the agent guessed the brand "Petzl" and searched for that.

I wrote v7 *after* reading these traces. It got 49 right with 1 miss on the same products, but **that is not a fair score**, because I had seen the answers. v7 also scored lower than v6 on the first set, 72 against 75. All six of its wrong answers there were "show me more". I kept it live because asking for another photo is a better mistake than calling a recalled product "not listed".

## Traces and Screenshots

The Agents page, with all my runs:

![Sentry Agents overview: 774 agent runs and 3,333 tool calls](IMG/10-agents.png)
*774 agent runs and 3,333 tool calls. Sentry's cost estimate is lower than Anthropic's list price for my runs, so I worked out the costs in this post from the token counts.*

An empty search now raises its hand. This Sentry monitor counts tool spans with `recall.hits` of 0, and opens an issue when there are more than 5 in an hour:

![Sentry monitor called "Empty recall searches (status ok, 0 results)" with a spike of about 400 and an open issue](IMG/8-monitor.png)
*I replayed v1 to test it, and it opened issue RECALL-AGENT-1. No span has an error. The monitor only looks at what came back.*

The traces in this post, by ID. Each one is also in the repo's `runs/` folder with its full steps:

| Trace | What it shows |
|---|---|
| `32a774ed4a8b` | v1: five searches, "not listed", wrong |
| `ba061c1c9de5` | v7: the same label, one search, right |
| `9160e2b61378` | v6: all green, wrong |
| `76ad8cf795f6` | v6: one red error, right |
| `70e279927e96` | v1: the $0.11 chair, below |

## Bonus

### Wasted tokens: the $0.11 chair

One v1 check of a folding chair used **217,761 input tokens**. A normal check used about 13,000. The answer was even correct, so no test would have caught it. The token counts did:

![Sentry trace: a chat span with 106K tokens in, after a search for product_name "chair"](IMG/4-chair.png)
*The model call after the search for "chair": 106K tokens in.*

The agent had searched for one word, `chair`. It got back 268 recalls, about 259,000 characters, and then paid to read them **twice**, because every model call sends the whole conversation again.

It gets worse. Claude Haiku 5.5 costs **five times more** per token once a prompt goes over 100,000 tokens, and both calls did. That one check cost $0.11. A typical one cost $0.002. It was **42% of the bill** for all 62 checks in that test.

My own search returns only the best matches. The largest v6 check in the same test used 27,312 tokens.

### Conversations: one product, two photos

When the agent asks for another photo, the second check joins the same conversation:

![Sentry Conversations timeline: the first photo ends in NEED_MORE, the second in RECALLED](IMG/9-conversation.png)
*A real session on the live page. First photo: no readable code, so "show me more". Second photo, of the label: recalled, number 26112.*

*(Tool calls on the live page show 0.00 ms. A Cloudflare Worker's clock stands still while it computes, so use the test traces for tool timing.)*

## What I'd tell someone starting today

**Put the size of the answer on every tool span.** Status tells you the tool replied. A count tells you it found something. It is one line of code, and it is what my monitor watches now.

## Good to know

- 49 of the 70 test products use official photos. For the other 21 I made example labels: 17 use real product names from the notices with codes I chose to fall inside or outside the recall, and 4 use made-up brands. The repo marks which is which.
- "Not listed" only means the agent found no recall for what it could read. Always check [cpsc.gov/Recalls](https://www.cpsc.gov/Recalls) before you rely on it. This is not a government service.
- **AI made most of this.** AI agents wrote the code, made the pictures, the video and its voice, and wrote this post. The runs, traces and numbers are real, and every run behind the two score tables is in the repo.
- Recall records and product photos come from the CPSC.
