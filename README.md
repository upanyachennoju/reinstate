# Reinstate

**Appeals that get smarter with every win and loss.**

Reinstate helps Amazon sellers and appeal agencies respond to suspension notices. It drafts a Plan of Action from what has actually worked before, and it learns from every outcome you record, so the next appeal is better than the last.

Built for **Hack With Hyderabad 4.0** with [Hindsight](https://hindsight.vectorize.io/) memory.

> **Live demo:** `TODO: add URL`
> **Demo video:** `TODO: add URL`
>  **Article:** `TODO: add URL` 
> **Post:** `TODO: add URL`

> **All data is synthetic.** The sellers, notices and outcomes are fictional, and the notices only imitate the style of Amazon emails. Win rates shown in the app are sample data, not real Amazon statistics. Reinstate never submits anything to Amazon and cannot promise reinstatement.

---

## The problem

When Amazon suspends a listing or an account, sales stop the same day. The seller has to file an appeal, usually a Plan of Action covering root cause, corrective actions and preventive measures, often with supporting documents.

Most appeals fail because they are generic letters. The sellers and agencies who win know which documents and wording work for which violation, but that knowledge lives in someone's head and sent-mail folder. It is never recorded, and it leaves when they do.

## What Reinstate does

1. **Paste your notice.** Review the parsed fields (ASIN, violation type, dates) and correct anything.
2. **Get a plan built from your history.** The draft cites what happened on past appeals, and shows which documents worked before.
3. **Fill in the facts and edit the letter.** Anything the app cannot know is left as a visible blank. It never invents facts.
4. **Submit to Amazon yourself.** A human reviews and files every appeal.
5. **Record the result.** Mark it Reinstated or Rejected, and say which documents you sent. The next draft uses it.

If an appeal is rejected, paste Amazon's reason and Reinstate drafts an attempt-2 letter that uses the rejection and the memory built so far.

### Two workspaces

| Workspace | Purpose |
|---|---|
| **Demo** | Read-only synthetic data for the guided walkthrough. Safe to reset. |
| **Sandbox** | A shared space where you can paste your own sample notices and record outcomes. |

There is no sign-in in this version, so the Sandbox is shared. **Do not upload real account data.**

---

## How Hindsight memory is used

Memory is the core of the product. Everything that should make the next draft smarter goes into Hindsight.

```mermaid
flowchart LR
  N[Suspension notice] --> R[Recall: this seller's history]
  N --> F[Reflect: lessons across sellers]
  R --> D[Draft with cited memories]
  F --> D
  D --> L[Editable letter]
  L --> O[Seller records the outcome]
  O --> W[Retain to seller bank and lessons bank]
  W --> R
  W --> F
```

**Banks.** One Hindsight bank per seller, plus a shared `appeal-lessons` bank for patterns across sellers. The Sandbox uses its own banks, so user data never enters the Demo story.

**What is retained.** Short outcome sentences, not transcripts: the violation type, the attempt number, the POA style (generic template or structured), the documents attached, the result and the reason. Each carries context tags and a timestamp. Every outcome is written **twice**, to the seller bank and to the lessons bank. The second write is what lets one seller's rejection help another seller's next appeal.

**Recall and reflect.** `recall` on the seller's bank answers "what has happened with this seller's earlier claims of this type?". `reflect` on the lessons bank answers "what evidence and structure get this violation type reinstated?". The draft cites the real memory IDs it used.

**Observations with history.** Hindsight consolidates outcomes into beliefs with evidence counts. The seed data contains a deliberate belief change: warehouse QC photos alone reinstated 3 of 3 used-as-new appeals before October 2026, then lost 0 of 2 from October onward. The history view shows the belief shifting.

**Mission and directives.** Each bank has a mission and hard rules, for example: never cite evidence the seller does not have on file, never invent invoice numbers or ASINs, and always say plainly when there is no history for a violation type.

**Memory on and off.** A toggle and a Compare view show the same notice drafted without memory (generic) and with memory (grounded and cited).

### Why this is not just a vector search

A vector store can find text that looks like your notice. It cannot revise a belief after a rejection, count how often a document combination won, notice that a pattern stopped working, or refuse to cite a document the seller does not have. Round 1 of the demo creates memory live: an appeal is rejected and recorded, and Round 2 for a different seller is drafted with that lesson, with citations.

### Memory versus database

| Hindsight (learning) | Supabase (records and files) |
|---|---|
| Outcomes, recall, reflect, observations, recommendations, attempt-2 letters | Notices, uploaded files, seller profiles, document checklists, facts answers, letters, raw outcome list for the results page |

Nothing that should make drafts smarter lives only in the database.

---

## Demo walkthrough

1. Open the app and select **Try it with a sample suspension**.
2. **Round 1:** an inauthentic-item notice for Krishna Electronics. There is no history for this type, and the draft says so. Record **Rejected**. The memory panel updates.
3. **Round 2:** the same violation type for Sundari Textiles. The plan now cites the Round 1 rejection and patterns from other violation types, and the document checklist shows counts.
4. Switch memory **off** (or use Compare) to see the generic draft next to the grounded one.
5. Record **Reinstated** and watch the observation and its evidence count update.

Full script: [`DEMO_SCRIPT.md`](DEMO_SCRIPT.md).

---

## Tech stack

- **App:** Next.js (App Router), TypeScript, Tailwind CSS, shadcn/ui
- **Memory:** Hindsight Cloud
- **LLM:** Groq. Primary `openai/gpt-oss-20b`, with `qwen/qwen3.8-27b` as the fallback on rate limits (check `src/lib/groq.ts` for the models currently configured)
- **Records and files:** Supabase (Postgres and storage), server-side access only
- **Hosting:** Vercel

## Run Reinstate locally

You need Node.js 22+, npm, and credentials for Groq, Hindsight Cloud and Supabase.

```bash
npm install
cp .env.example .env.local
```

Fill in `.env.local`, then finish the Supabase setup below. Seed the Demo memory and start the dev server:

```bash
npm run seed
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), or the URL Next.js prints.

### Service configuration

1. **Groq:** create an API key at [console.groq.com](https://console.groq.com). The free tier has tight per-minute and per-day token limits, so the app retries on rate limits and falls back to a second model.
2. **Hindsight Cloud:** create an account at [ui.hindsight.vectorize.io](https://ui.hindsight.vectorize.io) and an API key. Hackathon participants can add promo code `MEMHACK1218` under billing.
3. **Supabase:** create a project, then run the SQL migrations and create the storage bucket the app expects. `TODO: list the migration file path and bucket name from the repo.`

Use `.env.example` for the exact variable names. Keep secrets in `.env.local` only, never commit them, and keep the Supabase service-role key on the server.

### Reseeding for a clean demo

```bash
npm run seed
```

Wait a few minutes for Hindsight to finish consolidating before a demo run. The seeded history has no `inauthentic` outcomes on purpose, so Round 1 starts empty.

## Data

All files in [`data/`](data/) are synthetic: 3 sellers, 36 historical appeals (16 reinstated), 9 incoming notices, and the seed items loaded into Hindsight. See [`data/README.md`](data/README.md) for the design choices. In the sample data, generic template appeals are reinstated 7% of the time and structured, evidence-backed appeals 68%.

## Known limits

- **Shared Sandbox, no sign-in.** Anyone with the link sees the same Sandbox data. Do not upload real account data.
- **Groq free-tier limits.** Heavy use can hit rate limits. The app retries and falls back, but a daily cap can still stop drafts.
- **Text only.** No OCR or screenshot parsing.
- **Nothing is auto-submitted.** The seller files the appeal on Amazon and records the result.
- **Not legal or account advice.** Reinstate cannot predict or promise Amazon's decision.

## Roadmap

- Sign-in with per-user workspaces and Row Level Security (the `workspace_id` column is already on every record)
- Past-appeals CSV import, so a seller starts with memory on day one
- Import notices from Seller Central, if Amazon allows it
- Screenshot and scanned-notice parsing
- More violation types, and agency views across many accounts

## Project docs

[`SPEC.md`](SPEC.md) · [`DEMO_SCRIPT.md`](DEMO_SCRIPT.md) · [`PRODUCT_PLAN.md`](PRODUCT_PLAN.md) · [`data/README.md`](data/README.md)