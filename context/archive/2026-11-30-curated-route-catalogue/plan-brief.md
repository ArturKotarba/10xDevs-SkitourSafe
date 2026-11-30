# Curated Route Catalogue — Plan Brief

> Full plan: `context/changes/curated-route-catalogue/plan.md`

## What & Why

SkitourSafe's `routes` table exists but is empty, so S-03's deterministic filter has nothing to filter. This change fills it with 15-20 hand-curated ski-tour routes across the Western and High Tatras, delivered as a committed Supabase seed file. The catalogue is the invisible but most expensive part of the product: too small a set makes NO-GO appear in conditions that are genuinely safe, which is the failure mode the roadmap explicitly warns about.

## Starting Point

F-01 created `public.routes` with ten columns (`name`, `region`, `difficulty`, `requires_abc_gear`, `duration_minutes`, `max_slope_degrees`, `aspect`, `above_treeline`, plus `id`/timestamps), a `unique (name, region)` constraint, and RLS granting `authenticated` SELECT only — no user role can write to it. `supabase/config.toml:64-67` has `[db.seed] enabled = false` with `sql_paths = []`, and the hand-written comment above it already points at `supabase/seeds/`, which does not exist. `README.md:145-146` currently claims seeding is unconfigured and `routes` is empty.

## Desired End State

`npx supabase db reset` leaves 15-20 routes across the Western and High Tatras in `public.routes`, satisfying five coverage invariants so a beginner without ABC gear still gets a candidate in moderate conditions. `db reset --no-seed` leaves the table empty, proving the rows come from the seed. CI's `smoke` job applies the same seed on a cold volume with no workflow change. The README documents the seed workflow and the hosted step (`db push --include-seed`), and `AGENTS.md` records the convention.

## Key Decisions Made

| Decision                | Choice                                                                                                 | Why (1 sentence)                                                                                                                                 | Source |
| ----------------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------ |
| Data source & licensing | Own touring knowledge + public guidebooks/maps, factual attributes only                                | Facts are not copyrightable, so there is no licensing exposure and no attribution obligation, and every number is defensible                     | Plan   |
| Catalogue size & region | 15-20 routes, Western + High Tatras                                                                    | Both massifs share the Zakopane trailheads and one avalanche bulletin, so a single-region set would reject valid objectives for no safety reason | Plan   |
| Seed delivery           | `supabase/seeds/route_catalogue.sql` + `[db.seed] enabled = true`                                      | The config already scaffolds exactly this, and CI's `supabase start` applies seeds on cold init so the seed is exercised for free                | Plan   |
| Schema scope            | F-01's ten columns as-is, no migration                                                                 | Zero schema churn, no type regeneration, and the seed cannot drift from the table it targets                                                     | Plan   |
| Route name language     | ASCII transliteration of Polish names (`Wolowiec`, `Dolina Chocholowska`)                              | Recognisable against a Polish map while staying encoding-safe; translated names appear on no map and cannot be matched to terrain                | Plan   |
| Coverage guarantee      | Four invariants: every difficulty, a non-ABC route, a below-treeline route, an `aspect = 'none'` route | Directly prevents NO-GO in safe conditions because the catalogue is too narrow, and each invariant is a one-line SQL assertion                   | Plan   |
| Hosted rollout          | Documented `db push --include-seed`, not executed                                                      | Keeps the change reproducible and CI-verifiable without assuming hosted access                                                                   | Plan   |

## Scope

**In scope:**

- `supabase/seeds/route_catalogue.sql` with 15-20 Western and High Tatras routes and a provenance header
- `[db.seed]` enabled in `supabase/config.toml` with an explicit `sql_paths` entry
- Four coverage invariants recorded as a comment block and verified by SQL
- README seed section, hosted `--include-seed` step, `AGENTS.md` convention bullet

**Out of scope:**

- Any schema change (no `elevation_gain_m`, `start_point`, `description`)
- Filter logic, thresholds, or a filter-matrix test (S-03 owns these)
- `FR-009` rejection reasons
- External data sources, OSM imports, weather/avalanche APIs
- A service-role key or a Node seed script
- Running `db push --include-seed` against the hosted project
- A second region, `pgTAP`, any test runner

## Architecture / Approach

The seed is one SQL file of `insert … values` statements — what Supabase's seed mechanism expects, and reviewable line by line, which matters when every row is a safety input. `[db.seed]` is switched on with an explicit `sql_paths` entry rather than the legacy `supabase/seed.sql` default, so the file's location is stated rather than inferred. Seeds run after migrations on `db reset` and `supabase start`, as `postgres`, which is required because `authenticated` has no write grant on `routes`.

Ordering is deliberate: the mechanism is proven with a few rows before the full catalogue is authored, because a `[db.seed]` misconfiguration and a bad route attribute are different failures with different fixes.

## Phases at a Glance

| Phase                                      | What it delivers                                            | Key risk                                                                                    |
| ------------------------------------------ | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| 1. Seed mechanism                          | Seed file + `[db.seed]` config, proven on `db reset`        | A config path resolved relative to the wrong directory, so the seed silently does not run   |
| 2. Full catalogue with coverage invariants | 15-20 routes satisfying four invariants                     | A catalogue that passes every constraint yet is too narrow to serve a beginner without gear |
| 3. Documentation and hosted rollout        | Corrected README, `--include-seed` step, `AGENTS.md` bullet | Documenting a hosted command sequence that was never executed                               |

**Prerequisites:** Docker running locally; `npx supabase start` available. No requirement to reach the hosted Supabase project.
**Estimated effort:** ~1-2 sessions across 3 phases. Phase 2 carries nearly all the effort — it is content authoring, not code.

## Open Risks & Assumptions

- **Route attributes are authored, not sourced.** `max_slope_degrees` and `aspect` are judgements from maps and guidebooks; a wrong value feeds a safety decision. Mitigated by spot-checking, not eliminated.
- **Two regions still means coverage is a product limitation.** A user planning outside the Western and High Tatras gets NO-GO for lack of data, not for danger. This is accepted and documented.
- **The seed is not idempotent.** `unique (name, region)` means a second run fails. Correct for a seed, but it must never be run twice against a live database.
- **The hosted `routes` table stays empty until someone runs `db push --include-seed`.** Until then, production returns NO-GO for every input.
- **`aspect = 'none'` semantics are not yet defined for the filter.** S-03 must decide how a non-directional route interacts with a wind-direction filter; this change only guarantees such a route exists.
- **CI relies on implicit seed application.** `supabase start` applies seeds on cold volume init; a _modified_ seed is not re-verified in CI without a `db reset`.

## Success Criteria (Summary)

- `npx supabase db reset` produces 15-20 Western and High Tatras routes, and `db reset --no-seed` produces none — proving the seed is the source.
- The catalogue satisfies all four coverage invariants, so a beginner without ABC gear has a below-treeline, non-ABC candidate available.
- The README and `AGENTS.md` describe the real seed workflow, including the hosted `db push --include-seed` step.
