<!-- IMPL-REVIEW-REPORT -->

# Implementation Review: Curated Route Catalogue

- **Plan**: context/changes/curated-route-catalogue/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3
- **Date**: 2026-11-30
- **Verdict**: REJECTED
- **Findings**: 1 critical 3 warnings 2 observations

## Verdicts

| Dimension           | Verdict |
| ------------------- | ------- |
| Plan Adherence      | FAIL    |
| Scope Discipline    | WARNING |
| Safety & Quality    | WARNING |
| Architecture        | PASS    |
| Pattern Consistency | PASS    |
| Success Criteria    | WARNING |

## Findings

### F1 — Four to five rows are High Tatras routes labelled Western Tatras

- **Severity**: ❌ CRITICAL
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Plan Adherence / Safety & Quality
- **Location**: supabase/seeds/route_catalogue.sql:52,55,68,70,71
- **Detail**: Hala Gasienicowa, Przelecz Miedzy Kopami, Kasprowy Wierch, Koscielec and Swinica are High Tatras, but every row carried region = 'Western Tatras'. The plan required "real Western Tatras ski-tour routes" and forbade a second region. Region is the only scoping key S-03 uses, so a Western Tatras user could be recommended a route in another massif. README.md:151 and AGENTS.md:50 repeated the claim. Manual criterion 2.13 (spot-check against a map) was unchecked.
- **Fix A**: Replace the five rows with genuine Western Tatras objectives (Jarzabcza Kopa, Baraniec, Rakon, Grzes, Malolaczniak, Krzesanica, Ciemniak, Bobrowiec) and re-check the invariants.
  - Strength: Restores the plan's contract and the single-region guarantee S-03 depends on.
  - Tradeoff: Authoring attributes for 5 replacement rows.
  - Confidence: HIGH — the region error is unambiguous for all five.
  - Blind spot: Replacements need the same plausibility pass (F2).
- **Fix B ⭐ Recommended**: Keep the rows, change region to 'High Tatras', document a second region.
  - Strength: Preserves the authored attributes; both massifs share the Zakopane trailheads and one avalanche bulletin.
  - Tradeoff: Amends the "No second region" barrier and shape-notes.md:19; S-03 must treat region as a filter input.
  - Confidence: HIGH — the rows are genuinely High Tatras and the attributes are usable.
  - Blind spot: Whether S-03's region handling is written yet (it is not).
- **Decision**: FIXED via Fix B — 5 High Tatras rows relabelled `region = 'High Tatras'`; plan (Overview, Desired End State, "No third region", Phase 2 contract, region criteria, Progress 2.2), README.md and AGENTS.md amended; shape-notes.md:19 amended in place.

### F2 — Several rows are not realistic ski-tour objectives

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: supabase/seeds/route_catalogue.sql:62,70,71
- **Detail**: Giewont (moderate, 30°), Koscielec (hard, 36°) and Swinica (hard, 38°) are rocky summit/climbing objectives, not ski descents. Recording them as skiable tours implies terrain that does not exist.
- **Fix**: Drop or replace these three rows with routes that are actually skied, folding the work into F1.
  - Strength: Makes the catalogue defensible against a guidebook.
  - Tradeoff: Same authoring effort as F1 — do them together.
  - Confidence: HIGH — these summits are not ski descents.
  - Blind spot: Whether any has a legitimate ski line on a flank.
- **Decision**: FIXED — Giewont, Koscielec and Swinica dropped; catalogue is now 15 rows.

### F3 — requires_abc_gear = false on hard, above-treeline routes

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: supabase/seeds/route_catalogue.sql:66
- **Detail**: Czerwone Wierchy was hard, 420 min, 32°, above treeline, yet requires_abc_gear = false. Per prd.md:39 the only gear filter is this column and difficulty is not a hard filter, so a gearless user could be recommended a 7-hour above-treeline route. No rationale was recorded.
- **Fix**: Set requires_abc_gear = true for Czerwone Wierchy, or record in the seed header why an above-treeline hard route is exempt.
- **Decision**: FIXED — `Czerwone Wierchy` set to `requires_abc_gear = true`.

### F4 — duration_minutes semantics unstated; values look optimistic

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: supabase/seeds/route_catalogue.sql:17-18,49-55
- **Detail**: The header claimed a "conservative (slower) average pace" and the plan requires a conservative baseline because S-03 compares the raw value. The file never stated round-trip vs one-way, and Smreczynski Staw 120 / Hruby Regiel 140 / Hala Gasienicowa 150 / Dolina Chocholowska 180 read as one-way or fast round trips.
- **Fix**: State the convention explicitly in the header (round trip) and re-baseline the short rows upward to conservative round-trip times.
  - Strength: Closes the exact ambiguity plan-review F4 raised.
  - Tradeoff: Touches most rows' duration values.
  - Confidence: MEDIUM — depends on the intended convention.
  - Blind spot: Whether S-03 will double a one-way value instead.
- **Decision**: FIXED — header states the round-trip convention; short durations re-baselined upward (120→180, 140→150, 150→180, 160→180, 180→240, 200→210, 220→240); plan's Critical Implementation Details updated.

### F5 — Manual verification unchecked, including the gate that catches F1

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: context/changes/curated-route-catalogue/plan.md (Progress 1.7, 1.8, 2.11, 2.12, 2.13, 3.6, 3.7)
- **Detail**: All automated boxes were [x]; every manual box is [ ]. Criterion 2.13 is the check that would have caught F1 and F2.
- **Fix**: Run 2.13 before ticking anything, then complete 1.7/1.8, 2.11/2.12 and 3.6/3.7.
- **Decision**: PENDING

### F6 — Six of seven easy routes have aspect = 'none'

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: supabase/seeds/route_catalogue.sql:49-55
- **Detail**: Only Hruby Regiel gives the beginner tier a directional exposure. If S-03's wind mapping excludes 'none', the beginner tier collapses to one candidate — the NO-GO-in-safe-conditions failure the invariants exist to prevent.
- **Fix**: Add one or two easy, below-treeline routes with a real octant so the beginner tier survives a wind filter.
- **Decision**: PENDING
