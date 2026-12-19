# Reinstate product plan

## Goal

Keep the synthetic hackathon demo usable for the video while adding a shared Sandbox for trying seller appeals. Reinstate drafts a Plan of Action for human review. Sellers submit to Amazon themselves.

## Workspaces

- **Demo workspace** has ID `demo` and is read-only synthetic data from `data/`. Preserve the current sellers, notices, evidence, bank names, screens and rehearsal flow. Label data synthetic. The existing presenter outcome buttons remain available as a demo simulation that writes only to the existing demo memory banks. The seed and reset scripts restore the demo. Sandbox actions cannot alter Demo.
- **Sandbox** has ID `sandbox` and is shared by every visitor. It starts empty. The header switches between Demo workspace and Sandbox. There are no accounts, sign-in, workspace cookies, workspace keys or key restoration in this version.
- Every stored record carries `workspace_id`, including file metadata. Associate synthetic JSON records with `demo` when read. Every query and write is scoped to the selected workspace through a single server-side data helper. Only the two fixed workspace IDs are supported. Keep the workspace association for a future per-user version.

## Memory

- Demo keeps `seller-krishna-electronics`, `seller-sundari-textiles`, `seller-metrohome` and `appeal-lessons`.
- Sandbox uses `sandbox-seller-<slug>` per seller and `sandbox-lessons` for lessons. Use unique seller slugs within Sandbox. Resolve bank names on the server. Sandbox actions never write to demo banks.
- Retain confirmed facts and outcomes. Write each outcome to the seller bank and workspace lessons bank. Recall from that seller and reflect on that workspace's lessons. Use other sellers' information as anonymous patterns within the same workspace. Cite only returned memory IDs and use the current seller's confirmed evidence.
- Preserve the demo's cold start and consolidation behavior. Sandbox begins without history. Keep observations, history, mental models and citations in Judge view. Pages are optional after the main flow works.

## Memory vs database

Hindsight is the learning layer. Retain confirmed outcomes and facts so recall, reflect, observations, recommendations, documents that worked before and attempt-2 letters can use them.

Supabase stores records and files, including notices, uploads, seller profiles, document lists, facts answers, letters and the raw outcome list for My results. Anything that should make future drafts smarter must also be retained in Hindsight. My results is computed from stored records without model calls.

## Storage and intake

Use Supabase Postgres for workspaces, sellers, cases, outcomes, documents and uploads. Use a private Storage bucket for confirmed files where needed. Access both through server routes only. Keep the service-role key or Supabase server secret key out of browser code and public environment variables. Associate stored objects with the workspace in their paths and metadata.

1. Onboard a Sandbox seller with name, category and **My documents**. The checklist contains supplier invoice, GST invoice, QC photos, FNSKU audit trail, authorization letter, complainant retraction and test report. Store document names only, with no document contents.
2. Add a notice by paste or .txt, .eml or text PDF upload. Extract email body text and PDF text without rendering images. No OCR or image parsing.
3. Add past appeals by paste. CSV history import may be added if time permits, otherwise defer it to the final round. Show editable rows for review before saving.
4. Extract ASINs with the B0 plus eight alphanumeric characters pattern, dates and complaint counts using regular expressions first. Keep ambiguous values blank or flag them for review. Call Groq only for violation type and unresolved gaps when useful. Avoid repeated calls on edits. Drafting still uses Groq as in the existing app.
5. Always show an editable review screen. Save confirmed fields and files and retain confirmed facts to memory only after explicit confirmation. Keep unconfirmed inputs transient and discard them on cancellation. If extraction fails, show “We couldn't read this, fill in these fields” and allow manual entry. Do not save or retain unconfirmed guesses.
6. After confirmation, let the seller draft, edit, copy and record an outcome. Mark proposed actions for confirmation and never invent invoices, dates or completed work. Treat missing history as a normal starting point.

## Reset and presentation

- Provide **Reset sandbox** with confirmation. Clear Sandbox rows, Storage objects and Sandbox Hindsight banks only. Track incomplete cleanup and retry failures before reporting completion. Account for pending memory writes during reset. Never target Demo.
- Show the Sandbox banner exactly as “Demo build: shared sandbox, don't upload real account data.”
- Use plain language on seller screens, including “Past appeals,” “Documents you have” and “What we learned.” Put bank IDs, memory IDs, observation history, model details and service status behind a **Judge view** toggle. Preserve the demo's memory on/off comparison and presenter flow.

## Known limits

- The shared Sandbox means concurrent visitors can see each other's data and can reset it.
- There are no accounts yet. Use synthetic data only. Do not upload real account data or sensitive documents.

## Final round

- Add Supabase Auth with anonymous sessions and email magic links.
- Add per-user workspaces and Row Level Security.
- Add CSV history import if it has not been completed.

## Delivery and checks

1. Add storage schema and server data access with fixed workspace IDs. Preserve demo behavior throughout.
2. Add the header switch and shared Sandbox onboarding with the document-names checklist.
3. Add intake, editable review and confirmed persistence. Handle empty, malformed and unsupported files with manual entry.
4. Connect confirmed history and outcomes to Sandbox memory. Share the retain sentence and context builder with the seed script. Load sample data into Sandbox by copying synthetic sellers, appeals and notices and retaining them in Sandbox banks with the same mission and directives as `data/bank_config.json`.
5. Add Reset sandbox, the banner and Judge view. Verify Sandbox operations leave Demo intact. Rehearse both demo rounds and memory comparison twice. Run `npm run build`.

## Manual product walkthrough

Use synthetic data. Leave each box unchecked until the behavior has been observed. Sample loading and reset require their controls to be available in the build.

- [ ] Open an empty Sandbox and confirm its empty-state messages.
- [ ] Load sample data and inspect the resulting sellers, notices and appeals.
- [ ] Paste a notice, review the extracted fields and confirm the case.
- [ ] Try an unreadable notice and complete the fields manually.
- [ ] Answer the facts questions, generate a letter and review its blanks before copying or downloading.
- [ ] Record an outcome and confirm the status appears in My results.
- [ ] After a rejection, paste Amazon's message and review the attempt 2 letter.
- [ ] Open My results and check the totals, dates and appeal styles against the recorded examples.
- [ ] Use Reset sandbox and confirm the Sandbox returns to its empty state.
- [ ] Follow the full Demo workspace run in DEMO_SCRIPT.md, including Judge view and the comparison.

## Expected files

- `supabase/migrations/<timestamp>_workspaces.sql` for tables, workspace associations and private storage setup.
- `src/lib/supabase.ts`, `src/lib/workspace.ts`, `src/lib/repository.ts` for server access and workspace-scoped persistence.
- `src/lib/intake.ts`, `src/lib/intake-schemas.ts` for extraction and review validation.
- `src/lib/hindsight.ts`, `src/lib/schemas.ts`, `src/lib/prompts.ts`, `src/lib/groq.ts`, `src/lib/mock-data.ts` for workspace routing and confirmed inputs.
- `src/lib/retain.ts` for the shared sentence and context builder, used by `scripts/seed.ts` and Sandbox sample loading.
- New workspace, intake, sample loading and reset routes under `src/app/api/`. Update existing appeal, outcome and memory routes for workspace scope.
- `src/app/page.tsx`, `src/app/layout.tsx`, styles and new components under `src/components/` for the switcher, onboarding, review and Judge view.
- `package.json`, lockfile, `.env.example`, `README.md`, `DEMO_SCRIPT.md`, `SPEC.md` and tests for dependencies, setup, rehearsal and regression coverage. Keep `data/*.json` synthetic.

## What is needed

- A Supabase project with Postgres and Storage, its project URL and a server secret key or legacy service-role key. Supply through local or hosting environment settings, never in chat or committed files. Proposed variables are `SUPABASE_URL`, `SUPABASE_SECRET_KEY` or `SUPABASE_SERVICE_ROLE_KEY`, and `SUPABASE_STORAGE_BUCKET`.
- Existing `GROQ_API_KEY`, `HINDSIGHT_API_KEY` and `HINDSIGHT_BASE_URL`. Confirm the Hindsight Cloud URL for your account and that the key can manage banks. The existing project uses `https://api.hindsight.ai`; current Hindsight examples use `https://api.hindsight.vectorize.io`. Keep the working demo URL until verified for the account.
- Choose the deployment environment if hosting is planned so upload size limits and request timeouts can be checked.

## Documentation

- [Hindsight TypeScript SDK](https://docs.hindsight.vectorize.io/zh-Hans/cloud/typescript-sdk/) documents `HindsightClient`, `createBank`, `retain`, `recall` and `reflect`. The installed SDK declarations expose `updateBankConfig`, `deleteBank`, `listMemories`, `listDirectives`, `createDirective`, `updateDirective`, `createMentalModel`, `listMentalModels` and `refreshMentalModel`. The [Delete memory bank API](https://docs.hindsight.vectorize.io/api-reference/delete-bank/) documents whole-bank deletion. Check the installed version against the [HTTP API](https://api.hindsight.vectorize.io/docs) before implementation.
- [Hindsight Pages](https://docs.hindsight.vectorize.io/enterprise/knowledge-base/) describes pages as a form of mental model. No new page API method is assumed.
- [Supabase initialization](https://supabase.com/docs/reference/javascript/initializing) documents `createClient`. [Standard uploads](https://supabase.com/docs/guides/storage/uploads/standard-uploads) and [Storage remove](https://supabase.com/docs/reference/javascript/storage-from-remove) cover file operations. [API key migration](https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys) describes server secret keys and legacy service-role keys. Delete objects through the Storage API.
- [Groq text generation](https://console.groq.com/docs/text-chat), [structured outputs](https://console.groq.com/docs/structured-outputs) and [supported models](https://console.groq.com/docs/models) document chat completions and JSON modes. The existing code uses `openai/gpt-oss-20b` and `qwen/qwen3.8-27b`. Keep local schema validation and bounded retries.
