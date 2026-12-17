# Reinstate

Reinstate is a synthetic Amazon seller appeal demo. It drafts a Plan of Action (POA) from a seller's notice, optionally grounds the draft in Hindsight memory, and records appeal outcomes so later drafts can use those lessons. A human reviews and submits every appeal; this demo does not submit anything to Amazon.

> All sellers, notices, appeals, and outcomes shown in the app are fictional demo data.

## Requirements

- Node.js and npm
- A Groq API key
- A Hindsight Cloud API key and access to the configured Hindsight service

## Set up

```bash
npm install
cp .env.example .env.local
```

Add your keys to `.env.local`:

```dotenv
GROQ_API_KEY=your_groq_api_key
HINDSIGHT_API_KEY=your_hindsight_api_key
HINDSIGHT_BASE_URL=https://api.hindsight.ai
```

Keep `.env.local` private; it is ignored by Git.

## Run the app

```bash
npm run dev
```

Open the local URL printed by Next.js. The app lets you select a seller and notice, draft or regenerate a POA, switch memory on or off, inspect citations and observation history, review the draft, and record a reinstatement or rejection.

Next.js dev and production build output is stored under the ignored `artifacts/` directory (`artifacts/next-dev/` and `artifacts/next-build/`).

## Seed Hindsight

Seed the banks and records from `data/`:

```bash
npm run seed
```

To reset and reseed the configured banks for a fresh demo:

```bash
npm run seed:reset
```

**Reset clears the configured Hindsight banks before reseeding them.** Wait for Hindsight consolidation to finish before rehearsing the demo.

## Demo flow

1. Open Krishna Electronics' inauthentic-item notice with Memory ON. There is no prior inauthentic history, so this first draft demonstrates the cold start.
2. Record the Round 1 rejection with the supplied reason. Hindsight retains the outcome and starts consolidating the new observation.
3. Open Sundari Textiles' inauthentic-item notice. The draft can now use the seller's own memories and relevant appeal patterns, with cited memory IDs shown in the Memory panel.
4. Record the Round 2 reinstatement, inspect the observation history, then switch Memory OFF to compare an ungrounded draft.

See [DEMO_SCRIPT.md](DEMO_SCRIPT.md) for the short presenter script and rehearsal checklist.

## Project files

- `src/app/` — Next.js screens and API routes
- `src/lib/` — Groq, Hindsight, prompts, and validation schemas
- `scripts/seed.ts` — Hindsight bank seeding script
- `data/` — synthetic sellers, notices, appeals, bank configuration, and seed items
- `SPEC.md` — product and API behavior specification
