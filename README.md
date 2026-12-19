# Reinstate

Reinstate is a seller appeal workspace for Amazon suspension notices. It helps a seller review a notice, prepare a Plan of Action (POA), check supporting documents, and record the decision. Past outcomes can inform later drafts through Hindsight memory.

**This is a demo build.** The Demo workspace uses fictional data. The Sandbox is shared by all visitors and has no sign-in. Use synthetic data only. A person reviews and submits any appeal to Amazon outside Reinstate.

## Explore the app

| Page | Purpose |
| --- | --- |
| `/` | Landing page and entry point |
| `/demo` | Sample sellers, notices, drafts, outcomes, and memory comparison |
| `/sandbox` | Shared workspace for creating sellers and managing synthetic suspensions |
| `/sandbox/new-suspension` | Paste or upload a notice and review its extracted fields |
| `/results?workspace_id=demo` | Recorded results for Demo |
| `/results?workspace_id=sandbox` | Recorded results for Sandbox |
| `/how-it-works` | Explanation of the memory workflow |

## Requirements

- Node.js 22 or newer and npm
- A Groq API key with access to the models configured in `src/lib/groq.ts`
- A Hindsight Cloud API key and the correct service URL for your account
- A Supabase project with Postgres and Storage for saved outcomes, letters, and the shared Sandbox

## Local setup

1. Install dependencies and create a local environment file.

   ```bash
   npm install
   cp .env.example .env.local
   ```

2. Add the following values to `.env.local`. Use the server key from your own Supabase project. The legacy service-role key can be used in place of the secret key.

   ```dotenv
   GROQ_API_KEY=
   HINDSIGHT_API_KEY=
   HINDSIGHT_BASE_URL=https://api.hindsight.ai
   SUPABASE_URL=
   SUPABASE_SECRET_KEY=
   # Alternative to SUPABASE_SECRET_KEY
   SUPABASE_SERVICE_ROLE_KEY=
   SUPABASE_STORAGE_BUCKET=suspension-notices
   ```

   Keep these values in the server environment. Do not commit `.env.local` or put server keys in browser variables. Confirm the Hindsight URL with your account settings.

3. In the Supabase SQL editor, apply the files in `supabase/migrations/` in filename order:

   - `202612190001_workspaces.sql` creates workspaces, sellers, documents, cases, uploads, and outcomes.
   - `202612190002_case_work.sql` adds facts, letters, and outcome dates.
   - `202612190003_sent_outcomes.sql` supports references to synthetic Demo notices and appeal attempts.

   Create a **private** Storage bucket named `suspension-notices`, or set `SUPABASE_STORAGE_BUCKET` to your bucket name. The app stores confirmed notice uploads there.

4. Seed the Demo memory banks, then start the app.

   ```bash
   npm run seed
   npm run dev
   ```

5. Open the URL printed by Next.js, usually [http://localhost:3000](http://localhost:3000/). If that port is occupied, Next.js may select another one.

Hindsight consolidation can take time after seeding. Wait for the operations to finish before rehearsing the memory comparison. Demo pages read the synthetic notice and seller files directly. Saving outcomes, facts, and letters also requires the database configuration above.

## Demo workflow

1. Open Demo workspace and choose Krishna Electronics' inauthentic-item notice.
2. Generate and review the draft. Use **Judge view** to inspect memory citations, observations, and the mental model.
3. Record a rejection with the reason from `data/demo_outcomes.json`. Select the appeal style and documents actually sent. Filed and decision dates are optional.
4. Select Sundari Textiles' inauthentic-item notice. Review the new draft and any cited lessons. Record the sample reinstatement.
5. Use **Compare drafts** in Judge view to inspect Memory OFF and ON drafts. Available citations depend on the seeded history and consolidation state.

See [DEMO_SCRIPT.md](DEMO_SCRIPT.md) for the presenter walkthrough and [data/README.md](data/README.md) for the synthetic dataset design.

## Sandbox workflow

1. Open **Sandbox** from the workspace switcher. A new installation starts with no Sandbox sellers or suspensions.
2. Create a seller with a name, category, and the document names available to that seller.
3. Select **New suspension**. Paste notice text or upload a `.txt`, `.eml`, or text PDF file up to 2 MB. Image recognition is not supported.
4. Review the extracted ASIN, product, date, complaint count, violation type, seller, and notice text. Correct missing or ambiguous fields before confirming.
5. Open the saved suspension, draft an appeal, answer the facts questions, and select the documents actually attached.
6. Generate and review the letter. After a rejection, enter Amazon's feedback to prepare another attempt.
7. Record the outcome and optional dates. Open **My results** to see recorded outcomes and timing.

Sandbox is shared across visitors. Avoid real account information and documents. Demo and Sandbox use separate workspace records and memory banks.

## How the pieces fit together

- **Next.js and React** render the landing page, workspaces, results, and API routes. Tailwind and CSS provide the styling.
- **Groq** generates structured drafts and letters. Zod validates the returned JSON. The app checks product and ASIN references and asks for a corrected response when needed.
- **Hindsight** stores retained facts and outcomes. Recall retrieves seller history, and reflect summarizes patterns from the workspace's lessons bank. Observations and their history can be inspected in Judge view.
- **Supabase** stores workspace records, confirmed notices, document names, facts, letters, outcomes, and uploaded files. Results are calculated from stored records.

Demo uses the seller banks listed in `data/bank_config.json` and `appeal-lessons`. Sandbox uses `sandbox-seller-<slug>` and `sandbox-lessons`. Recording an outcome retains a short summary in the seller and lessons banks. A human remains responsible for checking the draft and its evidence.

## Seed and reset Demo memory

```bash
npm run seed
```

This configures the Demo banks and retains the items in `data/seed_items.json` in chronological order.

For a fresh Demo memory run:

```bash
npm run seed:reset
```

**The reset deletes the configured Demo Hindsight banks before recreating them.** It does not clear Supabase outcomes, letters, or Sandbox records. Check the configured Hindsight account before running it. Wait for consolidation afterward.

## Development and verification

```bash
npm run build
npx tsc --noEmit
npx tsx --test tests/*.test.ts
```

To run the production build locally, use `npm run start` after building. Next.js writes development and production output to `artifacts/next-dev/` and `artifacts/next-build/` respectively. These generated files are ignored by Git.

## Project layout

| Location | Contents |
| --- | --- |
| `src/app/` | Pages, layouts, styles, and API routes |
| `src/app/api/appeal/` | Draft generation and memory grounding |
| `src/app/api/intake/` | Notice extraction, review, and confirmation |
| `src/app/api/letter/` | Letter generation and editing |
| `src/app/api/outcome/` | Outcome recording and memory retention |
| `src/app/api/memory/` | Memory data and observation history |
| `src/app/api/results/` | Recorded result data |
| `src/components/` | Workspace forms, document checklist, facts, and letter panels |
| `src/lib/` | Service clients, schemas, prompts, workspace data access, and validation |
| `data/` | Synthetic sellers, notices, appeals, seed items, and bank settings |
| `scripts/seed.ts` | Demo bank setup and reseeding |
| `supabase/migrations/` | Database schema migrations |
| `tests/` | Regression tests for letters, results, and notice parsing |

## Troubleshooting

- **Sandbox storage is unavailable** — Check the Supabase URL, server key, migrations, and private bucket.
- **No memory appears** — Check the Hindsight key and URL, seed the Demo banks, and allow consolidation to finish. New Sandbox sellers have no history initially.
- **A model request fails or is rate limited** — Check the Groq key, model availability, and account limits. Wait before regenerating.
- **A date is rejected** — The decision date must be on or after the filed date. Either date can be left blank if unknown.
- **The wrong screen opens** — Use `/` for the landing page, `/demo` for the sample workspace, and `/sandbox` for the shared workspace.

For product behavior and scope, see [SPEC.md](SPEC.md) and [PRODUCT_PLAN.md](PRODUCT_PLAN.md).
