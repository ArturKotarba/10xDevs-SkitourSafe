<!-- PLAN-REVIEW-REPORT -->

# Plan Review: Curated Route Catalogue

- **Plan**: `context/changes/curated-route-catalogue/plan.md`
- **Mode**: Deep
- **Date**: 2026-11-30
- **Verdict**: REVISE
- **Findings**: 2 critical, 3 warnings, 2 observations

## Verdicts

| Dimension             | Verdict |
| --------------------- | ------- |
| End-State Alignment   | FAIL    |
| Lean Execution        | PASS    |
| Architectural Fitness | PASS    |
| Blind Spots           | WARNING |
| Plan Completeness     | FAIL    |

## Grounding

7/7 paths ✓, 4/5 symbols ✓ (`aspect_octant` `'none'` absent on disk at review time), brief↔plan ✓

## Findings

### F1 — `aspect_octant` has no `'none'` on disk; Invariant 4 cannot pass

- **Severity**: ❌ CRITICAL
- **Impact**: 🔬 HIGH — architectural stakes; think carefully before deciding
- **Dimension**: Plan Completeness
- **Location**: Current State Analysis `:12`, Phase 2 Invariant 4, Critical Implementation Details
- **Detail**: The plan states `aspect_octant` = `none | n | ne | …`. The file on disk declared `('n','ne','e','se','s','sw','w','nw')` — no `'none'`. An uncommitted `git diff` removed both `'none'` and the `revoke insert, update, delete on public.routes from authenticated` line the plan cites at `:126`. HEAD still had both, and `src/types/database.types.ts:210` still listed `"none"`. Every `aspect = 'none'` row would fail `db reset` with `invalid input value for enum aspect_octant: "none"`, and Invariant 4 could never pass. Restoring `'none'` would need `alter type … add value` — a migration — contradicting "No schema change".
- **Fix A ⭐ Recommended**: Restore the committed migration (`git checkout -- supabase/migrations/20261107120000_…sql`)
  - Strength: Returns the state the plan was written against; zero new migration; HEAD and generated types already agree.
  - Tradeoff: None meaningful — the revert looked accidental.
  - Confidence: HIGH — HEAD contains `'none'` and `database.types.ts` agrees.
  - Blind spot: Whether the revert was deliberate (an in-flight F-01 revision).
- **Fix B**: Drop Invariant 4 and all `aspect = 'none'` rows
  - Strength: Works regardless of enum state; no schema dependency.
  - Tradeoff: Loses the only seed coverage for the `'none'` branch S-03 must handle.
  - Confidence: MEDIUM — depends on whether S-03 needs a `'none'` fixture.
  - Blind spot: S-03's handling of `'none'` is unwritten.
- **Decision**: FIXED via Fix A — migration restored with `git checkout`; plan gained a precondition guard in Current State Analysis and Migration Notes.

### F2 — Four invariants do not guarantee the stated beginner outcome

- **Severity**: ❌ CRITICAL
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: End-State Alignment
- **Location**: Phase 2 — Coverage invariants; Desired End State
- **Detail**: The plan asserted "Together these mean a beginner without ABC gear has a below-treeline, non-ABC candidate available." That is a non-sequitur: the four invariants were independent existential claims over the whole table, so nothing required a single row to be simultaneously `easy`, `requires_abc_gear = false`, and `above_treeline = false`. A catalogue whose only non-ABC route is `hard` and above treeline passed all four, and the beginner still got NO-GO.
- **Fix**: Replace invariants 2–4 with one conjunction invariant (`requires_abc_gear = false and above_treeline = false and difficulty = 'easy'` > 0); keep difficulty spread and `aspect = 'none'` as separate code-path coverage.
  - Strength: Directly encodes the product claim in one query.
  - Tradeoff: Slightly narrower — forces one genuinely beginner-suitable row.
  - Confidence: HIGH — the claim and the query are the same statement.
  - Blind spot: "easy" is a judgement; the row still needs a plausible duration.
- **Decision**: FIXED — Phase 2 invariants rewritten around the beginner conjunction; Progress items 2.3–2.7 updated.

### F3 — Invariants ignore duration and slope distribution

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 2 — Coverage invariants
- **Detail**: The filter compares `duration_minutes` to `available_time_minutes` and `max_slope_degrees` to avalanche-level thresholds. The invariants constrained neither. Fifteen routes all 480 minutes long and all 38° satisfied every invariant and still returned NO-GO for a beginner with three hours at level 2 — precisely the failure mode the plan exists to prevent. No assumed thresholds were recorded anywhere.
- **Fix**: Record the assumed thresholds (or "unknown, owned by S-03") in the seed header, and add distribution invariants: at least 3 routes with `duration_minutes <= 240` and at least 3 with `max_slope_degrees <= 30`.
  - Strength: Makes the coverage claim falsifiable against the real filter.
  - Tradeoff: Couples F-02 to S-03's thresholds before they exist.
  - Confidence: MEDIUM — thresholds are S-03's to set.
  - Blind spot: S-03's actual thresholds are unwritten.
- **Decision**: FIXED — invariants 4 and 5 added; seed header must record assumed thresholds.

### F4 — `duration_minutes` comparison semantics left undefined

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details
- **Detail**: The plan said store a baseline average-pace duration and "do not pre-multiply it by a fitness factor." It never stated whether S-03 compares the raw value to `available_time_minutes` or applies the coefficient first. If raw, a beginner's available time is compared against a faster-than-them estimate — the unsafe direction for a safety product.
- **Fix**: Add one sentence: `duration_minutes` is compared raw by S-03; the fitness coefficient is display-only; therefore the seed must use a conservative (slower) baseline.
  - Strength: Closes a safety-relevant ambiguity with one sentence.
  - Tradeoff: None.
  - Confidence: MEDIUM — depends on S-03's eventual design.
  - Blind spot: S-03 may choose to adjust before filtering.
- **Decision**: FIXED — raw-comparison sentence added to Critical Implementation Details.

### F5 — No remediation path for a bad hosted seed

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 3 — Hosted-project seed step; Migration Notes
- **Detail**: `db push --include-seed` was documented, but the seed is non-idempotent and `routes` is read-only for user roles. A second `--include-seed` run fails on `unique (name, region)`, and there was no documented way to correct or clear hosted rows. It was also unverified whether `db push --include-seed` seeds when no migrations are pending — the likely case here, since F-01 is already applied.
- **Fix**: Add a short "Correcting the hosted catalogue" note — use the dashboard SQL editor as `postgres` to `delete from public.routes` (or targeted updates) before re-running `db push --include-seed` — and verify the no-pending-migrations case during Phase 3.
  - Strength: Turns a documented-but-unusable step into a usable one.
  - Tradeoff: One extra paragraph.
  - Confidence: MEDIUM — the no-pending-migrations behaviour is unverified.
  - Blind spot: `db push --include-seed` with zero pending migrations.
- **Decision**: FIXED — Phase 3 gained step 3 ("Correcting the hosted catalogue") plus criterion 3.3 and Migration Notes bullet.

### F6 — Stale README line references

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 3
- **Detail**: Plan cited `README.md:145-146`; the "Seed data is not configured yet" sentences are at 148-149. `:150-163` was roughly right, but the command block is 160-161.
- **Fix**: Re-anchor Phase 3 to the quoted text rather than line numbers.
- **Decision**: FIXED — Phase 3 and References now quote the text instead of citing line numbers.

### F7 — `npm run smoke` criterion not runnable as written

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1 — Automated Verification
- **Detail**: `npm run smoke` needs a built app and a running server (`npm run build` + `npm run preview`); the criterion said only "still passes against the local stack". Nothing in `src/` changes in this plan, so the check is a weak regression guard anyway.
- **Fix**: Spell out `npm run build && npm run preview -- --port 4321 &` then `BASE_URL=http://localhost:4321 npm run smoke`, or drop the criterion.
- **Decision**: FIXED — Phase 1 criterion and Manual Testing step 6 now spell out the build+preview+smoke sequence.
