# Reinstate: synthetic dataset

All data is fictional and must be labelled "synthetic" in the UI.

| File | What it is |
|---|---|
| sellers.json | 3 sellers with the evidence each one actually has on file |
| appeals.json | 36 historical appeals (16 reinstated, 20 rejected) across used_as_new and ip_complaint |
| notices.json | 9 incoming notices; n-01 and n-02 are the demo rounds |
| seed_items.json | 84 retain items, sorted by date: seller profiles, every appeal into its seller bank AND appeal-lessons, and 9 computed lessons dated 2026-09-30 |
| bank_config.json | mission, directives, disposition per bank |
| demo_outcomes.json | exact outcomes to click in Round 1 and Round 2 |
| stats.json | win rates, for the dashboard or the video |

## Design choices (so you can explain them)
- **inauthentic has zero history anywhere.** Round 1 creates memory live; Round 2 reuses it plus patterns from adjacent types.
- **Template POAs win 1 of 14 (7%); structured POAs win 15 of 22 (68%).** Overall win rate is 44% on purpose, so there is room to improve.
- **Built-in belief change:** QC photos alone won 3 of 3 before October 2026, then lost 0 of 2 from October onward (Krishna A5, Sundari A4). The lessons are dated 30 Sep and say QC-only works, so later outcomes contradict them. Show this in the observation history.
- **Escalation story:** one ASIN lost to a third template POA and was permanently removed; three ASINs recovered by switching to structured POAs with new evidence.
- Every evidence item in an appeal is on that seller's evidence_on_file list (checked in the generator).

## Before the demo
1. `npx tsx scripts/seed.ts --reset`
2. Wait for consolidation to finish (poll the Operations API).
3. Confirm the lessons bank has nothing on `inauthentic`, then do a full dry run.
