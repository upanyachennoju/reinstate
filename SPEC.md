# Reinstate: SPEC

**One-liner:** Every Amazon appeal we file makes the next one more likely to win.

**What it is:** A drafting assistant for appeal operators. A suspension notice comes in, Reinstate recalls what has actually won or lost before (per seller and across sellers), drafts a Plan of Action (POA) grounded in that history, and learns from the outcome. A human reviews and submits. Nothing is auto-submitted.

**What it is NOT:** No Amazon integration, no scraping, no auth, no database, no drawing/PDF parsing. Notices are pasted text. All data is synthetic and labelled so in the UI.

## Stack
- Next.js (TypeScript), Tailwind, shadcn/ui
- LLM: Groq (`openai/gpt-oss-120b`, fallback `qwen/qwen3.8-27b`). Validate every structured output with zod, retry once, then fall back to plain JSON parsing.
- Memory: Hindsight Cloud (docs: https://hindsight.ai/oss/). **Read the Retain, Recall, Reflect, Memory Banks, Mental Models and Pages API pages BEFORE writing `src/lib/hindsight.ts`. Do not guess method names.**
- Storage: none. Seed data lives in `data/*.json`.

## Hindsight design (this is 25% of the score, keep it central)

**Banks**
- `seller-krishna-electronics`, `seller-sundari-textiles`, `seller-metrohome`: that seller's violations, POAs filed, outcomes, evidence on file.
- `appeal-lessons`: cross-seller patterns per violation type.

**Bank configuration (set via the Memory Banks API)**
- Mission (seller banks): "I am the appeal history of one Amazon seller. I track every violation, every Plan of Action filed, the evidence attached, and the outcome."
- Mission (`appeal-lessons`): "I am an appeal strategist. I learn which evidence and structure get each violation type reinstated, from outcomes across all sellers."
- Directives (hard rules): never cite evidence that is not in the seller's evidence list; never invent invoice numbers, dates or ASINs; always state when there is no history for a violation type.
- Disposition: skepticism high.

**Retain**
- Store short OUTCOME sentences, not raw transcripts. Example: "Inauthentic item claim on ASIN B0XXXX. POA v1 (generic template, no invoice) rejected 12 Mar."
- Always pass `context` (type, attempt, result, evidence) and a real timestamp. Check the Retain API for tags / document id support and use them if present.
- Every outcome is written TWICE: into the seller bank and into `appeal-lessons`. The cross-seller write is what makes Round 2 work.

**Recall**
- Seller bank: "What has happened with this seller's previous <type> violations?" Use the temporal window ("last 90 days") where it helps, and a token budget, not a top-k.

**Reflect**
- On `appeal-lessons`: "What evidence and structure get a <type> POA reinstated?" Show the cited memory IDs in the UI. Only IDs actually retrieved may be cited.
- Reflect is freshness-aware (stale observations are checked against raw facts), so Round 2 still works if consolidation has not finished. Still dry-run it.

**Observations / Mental model / Pages (priority order)**
1. Observations panel: show each belief, its evidence count and its history, so a judge can see a belief change after a rejection. MUST.
2. Mental model for "What gets an inauthentic-item POA reinstated?", refreshed after each outcome. SHOULD.
3. A "Playbook" page per violation type. IF TIME.

## API routes
- `POST /api/appeal` `{seller, noticeText, memory: boolean}`: Groq classifies the violation type; if `memory` is true then recall (seller bank) + reflect (`appeal-lessons`); Groq drafts the POA; returns POA JSON. If `memory` is false, skip recall/reflect and draft from the notice alone.
- `POST /api/outcome` `{seller, violationType, poa, result: "reinstated"|"rejected", reason}`: retain into the seller bank and `appeal-lessons`, then return the updated observations.
- `GET /api/memory?seller=...`: observations (with evidence counts and history), mental model text, and the last retained items.

## POA JSON shape (fixed, so UI never blocks)
```json
{
  "violation_type": "inauthentic | used_as_new | ip_complaint",
  "memory_used": true,
  "no_history_notice": null,
  "root_cause": "string",
  "corrective_actions": ["string"],
  "preventive_measures": ["string"],
  "evidence_checklist": ["string"],
  "citations": [{ "memory_id": "string", "bank": "string", "fact": "string" }]
}
```

## Screens
1. **Inbox:** seller picker + notice list; open a notice.
2. **Appeal editor:** left, the POA draft; right, citations sidebar; top, a Memory ON/OFF toggle; bottom, Reinstated / Rejected buttons with a reason box.
3. **Memory panel:** observations with evidence counts and history, mental model text, recently retained items. Show a "consolidating..." indicator after an outcome.

## Data (synthetic, labelled "synthetic" in the UI)
- 3 sellers, 3 violation types, about 20 historical appeals with outcomes (about 9 reinstated), a few seeded lessons per type.
- The demo's Round 1 violation type (`inauthentic`) has NO history in the lessons bank, so the demo creates memory live.
- Seed script: `scripts/seed.ts` loads `data/*.json` into Hindsight. Idempotent and re-runnable.

## Build order
1. Scaffold + mocked API returning the POA shape; UI against mocks.
2. `hindsight.ts` after reading the docs; bank config; seed script.
3. `/api/appeal` with recall + reflect + citations.
4. `/api/outcome` write-back + `/api/memory`.
5. Memory toggle, observations panel, consolidating indicator.
6. Dry-run the demo script twice; record a fallback video.

## Done means
- Round 1 produces a generic POA and says there is no history.
- After clicking Rejected, the observations panel visibly changes.
- Round 2 (a different seller, same type) produces a POA with citations to the new memory.
- Toggling memory OFF shows the generic draft next to the grounded one.
