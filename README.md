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


## Project files

- `src/app/` — Next.js screens and API routes
- `src/lib/` — Groq, Hindsight, prompts, and validation schemas
- `scripts/seed.ts` — Hindsight bank seeding script
- `data/` — synthetic sellers, notices, appeals, bank configuration, and seed items
- `SPEC.md` — product and API behavior specification
