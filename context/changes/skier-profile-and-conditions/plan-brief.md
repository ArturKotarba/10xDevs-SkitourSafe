# Skier Profile and Current Conditions — Plan Brief

> Full plan: `context/changes/skier-profile-and-conditions/plan.md`

## What & Why

Roadmap slice S-01: let a logged-in ski tourer save their skier profile (ABC gear, terrain familiarity, fitness level, available time) and their current conditions (avalanche level, wind direction, visibility) into a persistent profile tied to their account. This is the first slice that writes domain data and the input S-03's deterministic filter will read — without it, there is nothing to filter against.

## Starting Point

The `skier_profiles` table already exists from F-01 (`supabase/migrations/20261107120000_domain_schema_and_rls.sql:18-31`) with every column this slice needs, owner-scoped RLS, and generated TypeScript types. The Supabase client is already typed with the `Database` generic. What is missing is any application code that reads or writes it — there is not a single `.from()` query in `src/` today.

## Desired End State

A signed-in user opens `/plan`, sees their saved profile and conditions pre-filled (or an empty form on first visit), edits them, and submits. The form validates inline, posts to `/api/profile`, and the route upserts the row for the session user and redirects back with a success banner. Conditions may be left blank and are stored as `null`. The row survives a reload and is visible in Studio.

## Key Decisions Made

| Decision           | Choice                                   | Why (1 sentence)                                                                 | Source   |
| ------------------ | ---------------------------------------- | -------------------------------------------------------------------------------- | -------- |
| Available time     | Persistent profile field                 | Matches FR-004 and the existing column; no schema change.                        | Plan     |
| Conditions storage | Persist in the profile row               | Matches roadmap S-01's outcome and gives S-03 a persisted input.                 | Plan     |
| Form location      | New `/plan` page                         | Room to grow into S-02 (disclaimer) and S-03 (analysis) on the same page.        | Plan     |
| UI controls        | Hand-rolled native HTML + `cn()`         | No new dependency; consistent with the no-zod inline-validation contract.        | Plan     |
| Post-save UX       | Redirect back with success banner        | Matches the server-driven POST/redirect contract and confirms the saved state.   | Plan     |
| Required fields    | Conditions optional                      | Matches the nullable schema; lets a user save a profile before planning.         | Plan     |
| Time validation    | Integer 30–720 minutes                   | Prevents absurd values with a clear inline error.                                | Plan     |
| Navigation         | Topbar + dashboard links                 | Discoverable from both the landing page and the dashboard.                       | Plan     |

## Scope

**In scope:** profile service (`src/lib/services/profile.ts`), `POST /api/profile` route, `/plan` page, `ProfileForm` island, `/plan` in `PROTECTED_ROUTES`, nav links, smoke-test step, README and `AGENTS.md` updates.

**Out of scope:** schema changes, analysis/filtering (S-03), disclaimer/confirmation (S-02), AI justification and journal save (S-04), per-outing available time, shadcn primitives, zod, a test runner.

## Architecture / Approach

Three layers following existing patterns: a service module (`getProfile` + `saveProfile`) that S-03 can reuse; a `POST /api/profile` route that self-guards on `Astro.locals.user` (it is not under a protected prefix), validates untrusted form data, and upserts with `user_id` from the session; and a `/plan` page that server-reads the profile to pre-fill a `client:load` island. `user_id` always comes from the session, so RLS and the route agree.

## Phases at a Glance

| Phase                          | What it delivers                                          | Key risk                                                        |
| ------------------------------ | --------------------------------------------------------- | --------------------------------------------------------------- |
| 1. Data access and API route   | Profile service, `POST /api/profile`, `/plan` protection  | Forgetting `updated_at` on upsert; route not covered by middleware |
| 2. Planning page and form      | `/plan` page, `ProfileForm` island, nav links             | Native controls and inline validation matching the API rules    |
| 3. Verification and docs       | Smoke step, README route table, `AGENTS.md` pattern note  | Smoke step needs a real local database                          |

**Prerequisites:** F-01 done (it is); local Supabase stack for manual verification.
**Estimated effort:** ~2–3 sessions across 3 phases.

## Open Risks & Assumptions

- The schema comment "nullable until the user saves an outing" is superseded for S-01 by the roadmap's outcome; S-04 must decide whether to re-read or overwrite the condition columns.
- No `updated_at` trigger exists, so the upsert must set it explicitly or a re-save leaves a stale timestamp.
- `/api/profile` is not under a protected prefix, so it must self-guard on `Astro.locals.user`.

## Success Criteria (Summary)

- A signed-in user can save their profile and conditions and see them pre-filled on return.
- Invalid input is rejected inline and by the API route without writing a row.
- The write path is proven by the extended smoke test against a real database.
