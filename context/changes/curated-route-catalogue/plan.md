# Curated Route Catalogue Implementation Plan

## Overview

Populate the existing `routes` table with 15-20 hand-curated ski-tour routes across the Western and High Tatras, delivered as a committed Supabase seed file and switched on through `[db.seed]` in `supabase/config.toml`. No schema change, no application code, no new dependency. The catalogue is the data S-03's deterministic filter will run against, so the seed must be reproducible (`db reset`), exercised in CI, and wide enough that a beginner without ABC gear still gets a match in moderate conditions.

## Current State Analysis

The `routes` table already exists and is the only thing this change writes to:

- `supabase/migrations/20261107120000_domain_schema_and_rls.sql:33-47` defines `public.routes` with exactly ten columns: `id uuid pk default gen_random_uuid()`, `name text not null`, `region text not null`, `difficulty route_difficulty not null`, `requires_abc_gear boolean not null`, `duration_minutes integer not null check (> 0)`, `max_slope_degrees integer not null check (between 0 and 90)`, `aspect aspect_octant not null`, `above_treeline boolean not null`, `created_at`/`updated_at timestamptz not null default now()`. It carries `unique (name, region)` and an index on `region`.
- Enum values available to the seed: `route_difficulty` = `easy | moderate | hard`; `aspect_octant` = `none | n | ne | e | se | s | sw | w | nw` (`'none'` was added first in declaration order during F-01's review, so it can never satisfy an octant comparison by ordering). **Precondition:** the committed migration must be in its `HEAD` state — `git status` must show `supabase/migrations/20261107120000_domain_schema_and_rls.sql` unmodified. A working-tree edit that drops `'none'` (or the `revoke insert, update, delete on public.routes` line) makes every `aspect = 'none'` row fail `db reset` with `invalid input value for enum aspect_octant: "none"` and silently re-grants write access to `authenticated`. Verify with `git diff --exit-code -- supabase/migrations/` before starting Phase 1.
- RLS on `routes` grants `authenticated` **SELECT only** (`:113-115`); there is no insert/update/delete policy for any user role, and `insert, update, delete` are revoked from `authenticated` (`:146`). Seeding therefore must run as `postgres`/`service_role` — which is exactly what the Supabase CLI does when it applies seed files.
- `supabase/config.toml:60-67` has `[db.seed] enabled = false` with `sql_paths = []`. The hand-written comment at `:61-63` already points at `supabase/seeds/` and says seeding is disabled until files exist there. `supabase/seeds/` does not exist.
- `supabase/.gitignore` ignores only `.branches`, `.temp`, and dotenv files — a new `seeds/` directory is committed normally.
- `astro.config.mjs:24-27` declares only `SUPABASE_URL` and `SUPABASE_KEY` (anon). There is **no service-role key** in the project, so a seed cannot be an API route or a client-side script; it must be CLI-applied SQL.
- `.github/workflows/ci.yml:39-42` runs `supabase start` on a cold volume in the `smoke` job, which applies migrations **and** seeds. Enabling `[db.seed]` therefore exercises the seed in CI with no workflow change.
- `README.md` states "Seed data is not configured yet, so `routes` is empty locally. Populating the catalogue is tracked separately (`curated-route-catalogue`)." This change falsifies both sentences.
- `AGENTS.md:49` documents the migration convention but says nothing about seeds; `AGENTS.md:12` lists paths that do not exist yet.
- No test runner exists (`AGENTS.md:6`). Verification follows F-01's precedent: `psql` assertions against the local stack.

## Desired End State

`npx supabase db reset` leaves `public.routes` holding 15-20 routes, each with `region` in `('Western Tatras', 'High Tatras')`, and the catalogue satisfies the coverage invariants so that a beginner without ABC gear, planning a short outing in moderate conditions, still receives at least one candidate. `npx supabase db reset --no-seed` leaves the table empty, proving the rows come from the seed and not from a migration. CI's `smoke` job applies the same seed on a cold volume. The README describes the real seed workflow and the hosted-project step (`db push --include-seed`), and `AGENTS.md` records the seed convention.

### Key Discoveries:

- `supabase/migrations/20261107120000_domain_schema_and_rls.sql:33-47` — the column set is fixed and sufficient; no `ALTER` is needed, so no `npm run types` regeneration either.
- `supabase/config.toml:60-67` — the seed block is already scaffolded with a comment naming `supabase/seeds/`; only `enabled` and `sql_paths` change.
- Supabase docs (seeding guide) — seed files run **after** all migrations, on the first `supabase start` and on every `supabase db reset`; `db reset --no-seed` skips them; `db push --include-seed` is the hosted path. `sql_paths` are resolved relative to the `supabase/` directory.
- `supabase/migrations/...:146` — `insert, update, delete on public.routes` are revoked from `authenticated`, so the seed must not attempt to run as a user role.
- `context/foundation/lessons.md` — no rule applies: this change touches no runtime secrets, no deployment, and no auth copy.

## What We're NOT Doing

- **No schema change.** F-01's ten columns are used as-is. No `elevation_gain_m`, no `start_point`, no `description`. If S-04's recommendation card needs more, that is a separate change with its own migration and type regeneration.
- **No filter logic.** S-03 owns the deterministic filter. This change does not write matching code, thresholds, or a filter-matrix test.
- **No `FR-009` rejection reasons.** Parked by the roadmap.
- **No external data source or API.** No OSM import, no scraping, no weather/avalanche integration (PRD `## Non-Goals`).
- **No service-role key, no seed script.** The seed is SQL applied by the CLI, not a Node script and not an API route.
- **No hosted-project push.** `db push --include-seed` is documented as a manual step, not executed.
- **No third region.** The catalogue covers the Western and High Tatras only — both reached from the same Zakopane trailheads and covered by one avalanche bulletin. A user planning elsewhere gets NO-GO for lack of data, which is a documented product limitation. _(Amended during impl review: originally Western Tatras only; the High Tatras rows were relabelled rather than replaced — F1 Option B.)_
- **No `pgTAP` or test runner.** Verification is `psql` assertions.
- **No route descriptions or prose.** Facts only — no copied guidebook text.

## Implementation Approach

The seed is a single SQL file of `insert … values` statements, because that is what Supabase's seed mechanism expects and because a plain file is reviewable line by line — which matters when every row is a safety input. `[db.seed]` is switched on with an explicit `sql_paths` entry rather than relying on the legacy `supabase/seed.sql` default, so the file's location is stated rather than inferred.

Ordering is deliberate: the mechanism is proven with a handful of rows **before** the full catalogue is authored. A `[db.seed]` misconfiguration and a bad route attribute are different failures with different fixes, and discovering them together wastes a debugging cycle. Phase 1 therefore ends with a small but valid seed that `db reset` demonstrably applies; Phase 2 grows it to 15-20 rows and adds the coverage invariants that stop the catalogue from being technically valid but product-useless.

Coverage is expressed as SQL assertions rather than as prose, because the roadmap's stated risk is precisely "too small a set makes NO-GO appear in safe conditions". Each invariant is a one-line query, so a future contributor who edits the seed can re-run them. The central invariant is a **conjunction** — one row that is simultaneously `easy`, non-ABC and below treeline — because independent existential checks over the whole table do not compose into "a beginner gets a candidate".

## Critical Implementation Details

**`aspect_octant` and `wind_direction` are different types and `'none'` means different things.** `aspect_octant`'s `'none'` means "no meaningful single exposure" (a broad face, a valley traverse); `wind_direction`'s `'none'` means "calm". The seed may use `aspect = 'none'` for a route with no dominant exposure, but S-03 must decide separately how a wind direction maps onto candidate aspects. Do not invent a mapping here.

**`unique (name, region)` makes the seed non-idempotent by design.** A second `insert` of the same rows fails on the constraint. That is correct for a seed — `db reset` recreates the database first — but it means the seed must never be run twice against a live database. Do not add `on conflict do nothing` to paper over this; a silent no-op would hide a stale catalogue.

**`duration_minutes` is the route's own traversal time, not the user's.** The PRD's fitness-level time coefficients (Secondary success criterion) are applied at display time by a later slice. The seed stores the baseline **round-trip** duration for a conservative (slower) average pace; do not pre-multiply it by a fitness factor and do not store a one-way time. **S-03 compares this raw value against `available_time_minutes`; the fitness coefficient is display-only and never applied before filtering.** Because the comparison is raw, the seed must store a conservative (slower) baseline — a fast estimate would let a beginner's available time pass a filter the route does not actually fit, which is the unsafe direction for a safety product.

**Route names are ASCII transliterations of the Polish names.** `Wolowiec`, `Dolina Chocholowska`, `Czerwone Wierchy` — diacritics stripped, meaning preserved. This keeps the name recognisable against a Polish map while staying safe for any encoding. Do not translate the meaning into English (`Bear Valley`), because a translated name appears on no map and cannot be matched to terrain.

## Phase 1: Seed Mechanism

### Overview

Create `supabase/seeds/route_catalogue.sql` with a small, valid set of rows and switch on `[db.seed]` in `supabase/config.toml`. Prove that `db reset` applies the seed and that `db reset --no-seed` does not, before authoring the full catalogue.

### Changes Required:

#### 1. Seed file with an initial valid set

**File**: `supabase/seeds/route_catalogue.sql` (new)

**Intent**: Establish the seed file's shape — a header comment stating provenance and the facts-only policy, then `insert into public.routes (…) values (…)` rows — with enough rows to prove the mechanism works end to end.

**Contract**: A single `.sql` file containing only `insert` statements against `public.routes` (no DDL, per Supabase's seed guidance). It must supply every `not null` column without a default: `name`, `region`, `difficulty`, `requires_abc_gear`, `duration_minutes`, `max_slope_degrees`, `aspect`, `above_treeline`. `id`, `created_at`, `updated_at` are left to their defaults. `region` is the literal `'Western Tatras'` for every row in this phase (Phase 2 widens it to `'Western Tatras'` / `'High Tatras'`). The header comment records that attributes are factual data compiled from own touring knowledge and public guidebooks/maps, with no copied prose.

#### 2. Enable the seed in Supabase config

**File**: `supabase/config.toml`

**Intent**: Turn on the seed mechanism the file already scaffolds, pointing it at the new file explicitly rather than relying on the legacy `supabase/seed.sql` default.

**Contract**: In `[db.seed]` (`:60-67`), set `enabled = true` and `sql_paths = ["./seeds/route_catalogue.sql"]`. Replace the now-stale hand-written comment at `:61-63` with one sentence stating that the catalogue seed lives in `supabase/seeds/` and is applied by `db reset` and `supabase start`. Paths are relative to the `supabase/` directory.

### Success Criteria:

#### Automated Verification:

- Seed file exists at `supabase/seeds/route_catalogue.sql` and contains only `insert` statements (no `create`/`alter`/`drop`)
- `npx supabase db reset` exits 0 and its output names the seed file as applied
- Row count after reset is greater than zero: `docker exec supabase_db_skitoursafe psql -U postgres -d postgres -tAc "select count(*) from public.routes"`
- `npx supabase db reset --no-seed` exits 0 and leaves `public.routes` empty, proving the rows come from the seed
- Every seeded row satisfies the table's own constraints: `docker exec supabase_db_skitoursafe psql -U postgres -d postgres -tAc "select count(*) from public.routes where duration_minutes <= 0 or max_slope_degrees not between 0 and 90"`
- `npm run smoke` still passes against the local stack: `npm run build`, then `npm run preview -- --port 4321 &`, wait for the port, then `BASE_URL=http://localhost:4321 npm run smoke` (the smoke script needs a built app behind a running server; it does not start one itself)

#### Manual Verification:

- Open Studio at `http://localhost:54323`, open `public.routes`, and confirm the rows are present with enum-typed `difficulty` and `aspect` columns rather than text
- Confirm the seed file reads as a plain list of routes with no schema statements mixed in

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 2: Full Catalogue with Coverage Invariants

### Overview

Grow the seed to 15-20 routes across the Western and High Tatras and make the catalogue satisfy the coverage invariants, so the weakest plausible profile still receives a candidate in moderate conditions.

### Changes Required:

#### 1. Complete the route catalogue

**File**: `supabase/seeds/route_catalogue.sql`

**Intent**: Author the full set of 15-20 real Western and High Tatras ski-tour routes, each with honest attributes, so S-03's filter has a realistic population to reject and accept.

**Contract**: 15-20 rows, each `region` in `('Western Tatras', 'High Tatras')`, all `name` values unique within their region (the `unique (name, region)` constraint enforces it). `difficulty` spans all three enum values. `duration_minutes` reflects a realistic average-pace round-trip traversal. `max_slope_degrees` is the route's steepest sustained pitch, not its average. `aspect` uses `'none'` only where the route genuinely has no dominant exposure. `above_treeline` and `requires_abc_gear` are per-route facts, not defaults.

#### 2. Coverage invariants

**File**: `supabase/seeds/route_catalogue.sql`

**Intent**: Guarantee that the catalogue cannot be technically valid yet product-useless — the roadmap's stated risk is NO-GO appearing in safe conditions because the set is too narrow.

**Contract**: The finished catalogue must satisfy all of the following, each verifiable by a single query:

1. **Beginner conjunction (the central invariant).** At least one row is simultaneously `difficulty = 'easy'`, `requires_abc_gear = false`, and `above_treeline = false`. This is the only invariant that actually encodes "a beginner without ABC gear gets a candidate" — independent existential checks over the whole table do not compose into that guarantee.
2. **Difficulty spread.** At least one route per `difficulty` value (`easy`, `moderate`, `hard`), so the filter has something to reject at every level.
3. **Non-directional coverage.** At least one route with `aspect = 'none'`, so S-03's `'none'` branch has a fixture.
4. **Duration spread.** At least 3 routes with `duration_minutes <= 240`, so a short available-time window is not universally rejected.
5. **Slope spread.** At least 3 routes with `max_slope_degrees <= 30`, so a low avalanche level does not reject the whole catalogue.

Invariants 4 and 5 depend on S-03's thresholds, which do not exist yet. The seed header must record the assumed thresholds (or state explicitly that they are unknown and owned by S-03) next to these invariants, so a future editor can see what the distribution is calibrated against. The invariants are recorded as a comment block at the top of the seed file so a future editor sees the constraint before changing rows.

### Success Criteria:

#### Automated Verification:

- Row count is between 15 and 20: `docker exec supabase_db_skitoursafe psql -U postgres -d postgres -tAc "select count(*) from public.routes"`
- Every row belongs to a documented region: `… -tAc "select count(*) from public.routes where region not in ('Western Tatras', 'High Tatras')"` returns `0`
- Both documented regions are populated: `… -tAc "select count(distinct region) from public.routes"` returns `2`
- Invariant 1 — beginner conjunction: `… -tAc "select count(*) from public.routes where difficulty = 'easy' and requires_abc_gear = false and above_treeline = false"` is greater than 0
- Invariant 2 — every difficulty present: `… -tAc "select count(distinct difficulty) from public.routes"` returns `3`
- Invariant 3 — a non-directional route exists: `… -tAc "select count(*) from public.routes where aspect = 'none'"` is greater than 0
- Invariant 4 — short routes exist: `… -tAc "select count(*) from public.routes where duration_minutes <= 240"` is at least `3`
- Invariant 5 — gentle routes exist: `… -tAc "select count(*) from public.routes where max_slope_degrees <= 30"` is at least `3`
- No duplicate names: `… -tAc "select count(*) from (select name from public.routes group by name having count(*) > 1) d"` returns `0`
- `npx supabase db reset` exits 0 with the full catalogue applied
- `npm run lint`, `npx astro check`, `npm run build` all pass (nothing in `src/` changed, so this is a regression guard)

#### Manual Verification:

- Read the seed file top to bottom and confirm each route's attributes are plausible for that route — particularly that `max_slope_degrees` is not uniformly the same value and that `aspect` varies
- Confirm the invariants and the assumed thresholds are stated as a comment block at the top of the file
- Spot-check two or three routes against a Tatras map or guidebook and confirm the name, region and difficulty agree

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 3: Documentation and Hosted Rollout

### Overview

Replace the README statement this change falsifies, document the seed workflow and the hosted-project step, and record the seed convention in `AGENTS.md`.

### Changes Required:

#### 1. README seed section

**File**: `README.md`

**Intent**: Stop the README telling a contributor that `routes` is empty and that seeding is unconfigured, and give them the commands that matter.

**Contract**: Replace the two sentences beginning "Seed data is not configured yet, so `routes` is empty locally. Populating the catalogue is tracked separately (`curated-route-catalogue`)." with a short subsection stating that the catalogue is seeded from `supabase/seeds/route_catalogue.sql`, that `npx supabase db reset` applies it, that `npx supabase db reset --no-seed` skips it, and that the catalogue holds 15-20 routes across the Western and High Tatras. Note that editing the seed requires a `db reset` to take effect locally.

#### 2. Hosted-project seed step

**File**: `README.md`

**Intent**: Make the boundary explicit — the seed is not applied to the hosted project by `db push` alone.

**Contract**: In the existing "Applying migrations to the hosted project" subsection, extend the command block so the seed is included: `npx supabase db push --include-seed`. Add one sentence stating that without `--include-seed` the hosted `routes` table stays empty and every analysis returns NO-GO.

#### 3. Correcting the hosted catalogue

**File**: `README.md`

**Intent**: The seed is non-idempotent and `routes` is read-only for user roles, so a bad or stale hosted catalogue has no obvious repair path. Document one.

**Contract**: Add a short "Correcting the hosted catalogue" note stating that re-running `db push --include-seed` against a populated table fails on `unique (name, region)`, and that the repair path is to clear or update rows first via the dashboard SQL editor as `postgres` (`delete from public.routes;` for a full reload, or targeted `update`/`delete` for a single route), then re-run `db push --include-seed`. Also verify during this phase whether `db push --include-seed` applies the seed when **no migrations are pending** — the likely case here, since F-01 is already applied — and record the observed behaviour in the note.

#### 4. AGENTS.md seed convention

**File**: `AGENTS.md`

**Intent**: Record the seed convention next to the migration convention so a future agent does not invent a different mechanism.

**Contract**: Add a bullet in `## Conventions` immediately after the Supabase migrations bullet (`:49`) stating that the route catalogue is seeded from `supabase/seeds/route_catalogue.sql` via `[db.seed]` in `supabase/config.toml`, that seeds run after migrations on `db reset` and `supabase start`, that `routes` is read-only for user roles so the seed must be CLI-applied, and that the hosted project needs `db push --include-seed`.

### Success Criteria:

#### Automated Verification:

- `grep -c "Seed data is not configured yet" README.md` returns `0`
- `README.md` mentions `supabase/seeds/route_catalogue.sql` and `--include-seed`
- `README.md` documents the hosted-catalogue repair path and the no-pending-migrations behaviour
- `AGENTS.md` mentions `supabase/seeds/route_catalogue.sql`
- `npx prettier --check README.md AGENTS.md` passes

#### Manual Verification:

- Read the README database section start to finish as a first-time contributor and confirm no remaining statement contradicts the seeded catalogue
- Confirm the documented `db push --include-seed` command is copy-pasteable and names the real project ref

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Testing Strategy

### Unit Tests:

None. The repository has no test runner (`AGENTS.md:6`) and this change adds no application logic. The catalogue's correctness is asserted at the SQL level in Phases 1 and 2.

### Integration Tests:

The `smoke` CI job (`.github/workflows/ci.yml:26-56`) runs `supabase start` on a cold volume, which applies migrations and — once `[db.seed]` is enabled — the seed. This gives implicit integration coverage that the seed applies cleanly in a fresh environment. No workflow change is required.

### Manual Testing Steps:

1. `npx supabase start`, then `npx supabase db reset` — confirm the output names the seed file and the row count is 15-20.
2. `npx supabase db reset --no-seed` — confirm `public.routes` is empty.
3. Open Studio, inspect `public.routes`, confirm enum-typed columns and plausible attribute spread.
4. Run the five invariant queries and confirm each passes.
5. Spot-check two or three routes against a map or guidebook.
6. Run `npm run lint`, `npx astro check`, `npm run build`, then `npm run preview -- --port 4321 &` and `BASE_URL=http://localhost:4321 npm run smoke`, and confirm all pass.

## Performance Considerations

No load concerns — `target_scale` is `small` (`prd.md` frontmatter) with `qps: low`. The seed is 15-20 rows applied once per reset. The existing `routes_region_idx` covers the only access pattern the filter will use (read all routes in a region).

## Migration Notes

This change adds **no migration**, so there is nothing to roll back at the schema level. Operational notes:

- `supabase db reset` is destructive to the local database. Anyone with local data should `supabase db dump` first.
- The seed is not idempotent (`unique (name, region)`). Running it twice against the same database fails on the constraint, which is the intended behaviour — `db reset` recreates the database first. Do not add `on conflict do nothing`.
- The hosted project's `routes` table stays empty until someone runs `db push --include-seed`. Until then, every analysis against production returns NO-GO.
- Because the seed is non-idempotent and `routes` is read-only for user roles, correcting a bad hosted catalogue requires clearing or updating rows first as `postgres` (dashboard SQL editor), then re-running `db push --include-seed`. See Phase 3, step 3.
- **Precondition, not a rollback:** the committed migration must be unmodified (`git diff --exit-code -- supabase/migrations/`). A working-tree edit that drops `aspect_octant`'s `'none'` member breaks every `aspect = 'none'` row and Invariant 3.

## References

- Change identity: `context/changes/curated-route-catalogue/change.md`
- Roadmap item: `context/foundation/roadmap.md` — F-02 `curated-route-catalogue`
- PRD: `context/foundation/prd.md` — FR-007, `## Business Logic`, `## Non-Goals`
- Shaping decisions: `context/foundation/shape-notes.md` — "Western Tatras, 15-20 routes manually; no external APIs" (region widened to Western + High Tatras on 2026-11-30, see the `amended` note there)
- Table definition: `supabase/migrations/20261107120000_domain_schema_and_rls.sql:33-47`
- RLS and grants on `routes`: `supabase/migrations/20261107120000_domain_schema_and_rls.sql:113-115`, `:146`
- Seed config: `supabase/config.toml:60-67`
- CI Supabase startup: `.github/workflows/ci.yml:39-42`
- Falsified documentation: `README.md` — the "Seed data is not configured yet" sentences
- Prior foundation plan (schema rationale): `context/archive/2026-11-07-domain-schema-and-rls/plan.md`
- Supabase seeding guide: https://supabase.com/docs/guides/local-development/seeding-your-database
- Supabase `db push` flags (`--include-seed`): https://supabase.com/docs/reference/cli/supabase-db-push
- Lessons register (checked, no applicable rule): `context/foundation/lessons.md`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Seed Mechanism

#### Automated

- [x] 1.1 Seed file exists at `supabase/seeds/route_catalogue.sql` and contains only `insert` statements
- [x] 1.2 `npx supabase db reset` exits 0 and its output names the seed file as applied
- [x] 1.3 Row count after reset is greater than zero
- [x] 1.4 `npx supabase db reset --no-seed` exits 0 and leaves `public.routes` empty
- [x] 1.5 Every seeded row satisfies the table's own constraints
- [x] 1.6 `npm run smoke` still passes against the local stack

#### Manual

- [ ] 1.7 Studio shows the seeded rows with enum-typed `difficulty` and `aspect` columns
- [ ] 1.8 The seed file reads as a plain list of routes with no schema statements mixed in

### Phase 2: Full Catalogue with Coverage Invariants

#### Automated

- [x] 2.1 Row count is between 15 and 20
- [x] 2.2 Every row belongs to a documented region (Western or High Tatras)
- [x] 2.3 Invariant 1 — beginner conjunction (easy, non-ABC, below treeline)
- [x] 2.4 Invariant 2 — every difficulty present
- [x] 2.5 Invariant 3 — a non-directional route exists
- [x] 2.6 Invariant 4 — at least 3 routes with duration_minutes <= 240
- [x] 2.7 Invariant 5 — at least 3 routes with max_slope_degrees <= 30
- [x] 2.8 No duplicate names
- [x] 2.9 `npx supabase db reset` exits 0 with the full catalogue applied
- [x] 2.10 `npm run lint`, `npx astro check`, `npm run build` all pass

#### Manual

- [ ] 2.11 Each route's attributes are plausible, with `max_slope_degrees` and `aspect` varying across rows
- [ ] 2.12 The invariants and assumed thresholds are stated as a comment block at the top of the file
- [ ] 2.13 Two or three routes spot-checked against a Tatras map or guidebook

### Phase 3: Documentation and Hosted Rollout

#### Automated

- [x] 3.1 `grep -c "Seed data is not configured yet" README.md` returns 0
- [x] 3.2 `README.md` mentions `supabase/seeds/route_catalogue.sql` and `--include-seed`
- [x] 3.3 `README.md` documents the hosted-catalogue repair path and the no-pending-migrations behaviour
- [x] 3.4 `AGENTS.md` mentions `supabase/seeds/route_catalogue.sql`
- [x] 3.5 `npx prettier --check README.md AGENTS.md` passes

#### Manual

- [ ] 3.6 README database section reads consistently with no contradictory statements
- [ ] 3.7 Documented `db push --include-seed` command is copy-pasteable and names the real project ref
