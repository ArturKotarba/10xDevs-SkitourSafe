# Skier Profile and Current Conditions Implementation Plan

## Overview

Give a logged-in user a `/plan` page where they save their skier profile (ABC gear, terrain familiarity, fitness level, available time) and their current conditions (avalanche level, wind direction, visibility) into their persistent `skier_profiles` row, pre-filled on return, with server-driven validation and redirect feedback. This is roadmap slice S-01: the first slice that writes domain data, and the input S-03's deterministic filter will read.

## Current State Analysis

The table this slice writes to already exists and is sufficient — **no migration and no `npm run types` regeneration**:

- `supabase/migrations/20261107120000_domain_schema_and_rls.sql:18-31` defines `public.skier_profiles` with `user_id uuid primary key references auth.users(id) on delete cascade` (one profile per user), the durable attributes `has_abc_gear boolean not null`, `terrain_familiarity experience_level not null`, `fitness_level experience_level not null`, `available_time_minutes integer not null check (> 0)`, and the **nullable** condition columns `avalanche_level`, `wind_direction`, `visibility`, plus `created_at`/`updated_at timestamptz not null default now()`.
- RLS is owner-scoped CRUD for `authenticated` (`:90-110`), so an upsert through the cookie client is automatically confined to the caller's row. `anon` has no privileges (`:139`).
- `src/lib/supabase.ts:10` already threads the `Database` generic into `createServerClient<Database>`, so `.from("skier_profiles")` is fully typed. `createClient()` returns `null` when `SUPABASE_URL`/`SUPABASE_KEY` are unset (`:7-9`).
- `src/types/database.types.ts:159-207` already carries the typed `Row`/`Insert`/`Update` shapes and the enum unions (`experience_level`, `avalanche_level`, `wind_direction`, `visibility`).
- **This will be the first table query in the repo.** A repo-wide search for `.from(` / `.rpc(` in `src/` returns zero matches; the only Supabase data access today is `supabase.auth.*` in `src/middleware.ts` and `src/pages/api/auth/*.ts`.
- The form contract is fixed by `.github/instructions/form-error-flow.instructions.md`: server-driven POST, redirect with `?error=<encodeURIComponent(message)>`, **no zod**, inline validation in the island, null-Supabase guard first.
- `src/components/ui/` contains only `Button` (`src/components/ui/button.tsx`) and `LibBadge.astro`. `src/components/auth/FormField.tsx` is text-input-only (hardcoded `<input>` + required left icon), so it cannot render selects, numbers or checkboxes.
- `src/middleware.ts:4` has `PROTECTED_ROUTES = ["/dashboard"]`; protection is a path-prefix match (`:19`).
- **No `updated_at` trigger exists** (F-01 plan: "the app sets the column on write"), so the upsert must set `updated_at` explicitly or a re-save leaves the old timestamp.
- `src/lib/services/`, `src/types.ts` and `src/components/hooks/` do not exist yet (`AGENTS.md:12`).

## Desired End State

A signed-in user opens `/plan`, sees their previously saved profile and conditions pre-filled (or an empty form on first visit), edits them, and submits. The form validates inline, posts to `/api/profile`, and the route upserts the row keyed on the authenticated user's id, then redirects back to `/plan?saved=1` with a success banner. Conditions may be left blank and are stored as `null`. The row is visible in Studio and survives a reload. `/plan` is reachable from the Topbar and the dashboard, and is protected by the middleware.

### Key Discoveries:

- `supabase/migrations/20261107120000_domain_schema_and_rls.sql:18-31` — the column set is fixed and sufficient; no `ALTER`, so no type regeneration.
- `src/lib/supabase.ts:10` — the `Database` generic is already applied; the service layer gets typed rows for free.
- `src/types/database.types.ts:159-207` — `Row`/`Insert`/`Update` and enum unions are already generated.
- `.github/instructions/form-error-flow.instructions.md` — the redirect-with-`?error=` protocol, null-Supabase guard, and no-zod rule are binding.
- `src/middleware.ts:4,19` — protection is prefix-based; `/api/profile` does **not** match `/plan`, so the API route must self-guard.
- `context/foundation/lessons.md` — no rule applies: this change touches no runtime secrets, no deployment, and no auth copy.

## What We're NOT Doing

- **No schema change.** The existing `skier_profiles` columns are used as-is. No new column, no migration, no `npm run types`.
- **No analysis, filtering or recommendation.** S-03 owns the deterministic filter; this slice only persists inputs.
- **No disclaimer or confirmation gate.** S-02 owns FR-006/FR-010; `/plan` here is the data-entry form only.
- **No AI justification or journal save.** S-04 owns those.
- **No per-outing available time.** Available time stays a persistent profile field (decision below); a per-outing override is out of scope and would need a schema change.
- **No shadcn select/radio/checkbox primitives.** Controls are native HTML styled with `cn()`; no new Radix dependency.
- **No zod.** Validation is inline in the island and re-checked in the API route, per the form contract.
- **No test runner.** Verification is `npm run lint`, `npx astro check`, `npm run build`, and the extended smoke test.
- **No Polish UI copy.** The app's existing UI is English (`AGENTS.md` gotcha); the new page matches it.

## Implementation Approach

Four layers, each following an existing pattern:

1. **Shared type** (`src/types.ts`) — `SkierProfileRow`, the one name for the profile row, imported type-only by the service, the page and the island so client code never pulls in `astro:env/server`.
2. **Service** (`src/lib/services/profile.ts`) — the first `src/lib/services/` module. Two functions: `getProfile` (read the caller's row) and `saveProfile` (upsert keyed on `user_id`). It accepts the non-null Supabase client and the user id, so S-03 can reuse it to read the profile before filtering.
3. **API route** (`src/pages/api/profile.ts`) — a `POST` handler that parses `formData()`, self-guards on `Astro.locals.user` (the route is not under a protected prefix), validates every field against the enum sets and the time range, upserts with `user_id` taken from the session (never from the form), and redirects to `/plan?saved=1` or `/plan?error=…`.
4. **Page + island** (`src/pages/plan.astro` + `src/components/profile/ProfileForm.tsx`) — the page server-reads the profile to pre-fill the island and passes `serverError`/`saved` from the query string; the island renders native controls with inline validation and reuses `SubmitButton` and `ServerError`.

The `user_id` is always the session user's id, so RLS and the route agree and a forged form field cannot write another user's row.

## Critical Implementation Details

**`updated_at` must be set explicitly on upsert.** There is no trigger. On the first insert the column defaults to `now()`, but on a conflict-update it keeps its old value unless the payload sets it. The upsert payload must include `updated_at: new Date().toISOString()`.

**`/api/profile` is not covered by `PROTECTED_ROUTES`.** The middleware matches path prefixes and `/api/profile` does not start with `/plan`. The route must check `Astro.locals.user` itself and redirect to `/auth/signin` when it is null — do not rely on the middleware.

**Conditions are optional and stored as `null`.** An empty select value (`""`) must be converted to `null` before the upsert, not stored as an empty string (the columns are enum-typed and would reject `""`). The schema comment "nullable until the user saves an outing" is superseded for S-01 by the roadmap's outcome; S-04 decides later whether to re-read or overwrite these columns.

**`has_abc_gear` arrives as a checkbox.** A checked box posts `"on"`; an unchecked box posts nothing. Parse it as `form.get("has_abc_gear") === "on"`, never as a truthy string.

## Phase 1: Data Access and API Route

### Overview

Create the shared row type, the profile service and the `POST /api/profile` route, and protect `/plan` in the middleware. This phase makes the write path work end to end before any UI exists, so the form in Phase 2 has a proven target.

### Changes Required:

#### 1. Shared row type

**File**: `src/types.ts` (new)

**Intent**: Give the service, the page and the island one shared name for the profile row so the island never has to import from a module that pulls in `astro:env/server`.

**Contract**: `export type SkierProfileRow = Database["public"]["Tables"]["skier_profiles"]["Row"];` importing `Database` type-only from `@/types/database.types`. Consumers import it with `import type { SkierProfileRow } from "@/types"` — never a value import from `@/lib/services/profile` in client code.

#### 2. Profile service

**File**: `src/lib/services/profile.ts` (new)

**Intent**: Centralize reading and upserting the caller's profile so the page and S-03 share one typed access path instead of scattering `.from("skier_profiles")` calls.

**Contract**: Exports `getProfile(supabase, userId)` returning `Promise<{ profile: SkierProfileRow | null; error: string | null }>` (uses `.select("*").eq("user_id", userId).maybeSingle()`; `profile` is `null` only when the query succeeded and no row exists, and `error` carries the Supabase message on failure), and `saveProfile(supabase, userId, input)` returning `Promise<{ error: string | null }>` from the upsert. `supabase` is the non-null client from `createClient` typed as `SupabaseClient<Database>`; `userId` is `string`. `input` is the `Insert`/`Update`-shaped payload minus `user_id` (the service injects `user_id` and `updated_at`). Row type is `SkierProfileRow` from `@/types`.

**Error handling**: A read error must not be collapsed into "no profile" — the caller distinguishes `error !== null` (surface it) from `profile === null` (first visit, render empty). A failed upsert must not be reported as success.

#### 3. Profile API route

**File**: `src/pages/api/profile.ts` (new)

**Intent**: Accept the form POST, validate untrusted input, and upsert the row for the session user, redirecting with `?saved=1` or `?error=…`.

**Contract**: `export const POST: APIRoute`. Order: parse `await context.request.formData()`; if `createClient(...)` is `null` redirect `/plan?error=Supabase is not configured`; if `Astro.locals.user` is `null` redirect `/auth/signin`; validate `terrain_familiarity` and `fitness_level` against `["beginner","intermediate","advanced"]`, `available_time_minutes` as an integer in `[30,720]`, and each optional condition against its enum set (`avalanche_level`, `wind_direction`, `visibility`) with `""` → `null`; on any validation failure redirect `/plan?error=<encodeURIComponent(message)>`; otherwise call `saveProfile` with `user_id = user.id` and, **if it returns an error**, redirect `/plan?error=<encodeURIComponent(message)>` (never `?saved=1`); only on a clean upsert redirect `/plan?saved=1`. `has_abc_gear` is `form.get("has_abc_gear") === "on"`.

#### 4. Protect the planning page

**File**: `src/middleware.ts`

**Intent**: Require authentication for `/plan`, following the existing prefix convention rather than a per-page guard.

**Contract**: Add `"/plan"` to the `PROTECTED_ROUTES` array at `:4`. Do not add `/api/profile` — the route self-guards.

### Success Criteria:

#### Automated Verification:

- `src/types.ts` exists and exports `SkierProfileRow`
- `src/lib/services/profile.ts` exists and exports `getProfile` and `saveProfile`
- `src/pages/api/profile.ts` exists and exports `POST`
- `PROTECTED_ROUTES` in `src/middleware.ts` contains `"/plan"`
- `npm run lint` passes
- `npx astro check` passes
- `npm run build` passes

#### Manual Verification:

- A signed-in `POST /api/profile` with valid data redirects to `/plan?saved=1` and the row appears in Studio (`http://localhost:54323`) with the expected values
- A `POST /api/profile` with an out-of-range `available_time_minutes` redirects to `/plan?error=…` and writes no row
- An unauthenticated `POST /api/profile` redirects to `/auth/signin`

> The form island does not exist until Phase 2, so drive these checks with a cookie-authenticated `curl` POST (copy the `sb-*` session cookie from the browser after signing in) or a REST client. Phase 2's manual checks then re-verify the same paths through the UI.

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 2: Planning Page and Form Island

### Overview

Build the `/plan` page with server-side pre-fill and the `ProfileForm` island with native controls and inline validation, then link to it from the Topbar and the dashboard.

### Changes Required:

#### 1. Planning page

**File**: `src/pages/plan.astro` (new)

**Intent**: Render the form pre-filled from the user's saved profile, and surface the success/error state from the query string.

**Contract**: Frontmatter reads `Astro.locals.user`, `Astro.url.searchParams.get("error")` and `get("saved")`, and calls `getProfile` (guarding a null client) to obtain `initialProfile`; a read error is surfaced as `serverError` (falling back to an empty form) rather than silently treated as "no profile". Renders `<Layout title="Plan an outing">` with the `bg-cosmic` container and card pattern from `src/pages/auth/signin.astro:9-10`, and mounts `<ProfileForm initialProfile={…} serverError={error} saved={saved === "1"} client:load />`. Unlike `signin.astro`, render `<Topbar />` above the card so a signed-in user can navigate back to `/dashboard`.

#### 2. Profile form island

**File**: `src/components/profile/ProfileForm.tsx` (new)

**Intent**: Collect the profile and conditions with native controls, validate inline, and post to `/api/profile`.

**Contract**: `interface Props { initialProfile: SkierProfileRow | null; serverError?: string | null; saved?: boolean }` (import `SkierProfileRow` type-only from `@/types`), `export default function`. Local `useState` per field seeded from `initialProfile`; a `validate()` enforcing the same rules as the API route (enum membership, integer `30–720`); `onSubmit` calls `e.preventDefault()` only when invalid. Renders `<form method="POST" action="/api/profile" noValidate>` with: a checkbox for `has_abc_gear`; `<select>` for `terrain_familiarity` and `fitness_level`; `<input type="number">` for `available_time_minutes`; optional `<select>`s (with an empty "—" option) for `avalanche_level`, `wind_direction`, `visibility`. Reuses `SubmitButton` and `ServerError` from `@/components/auth/`; a small local label/error wrapper (or inline markup) styled with `cn()` replaces `FormField`, which is text-only. Shows a success banner when `saved` is true.

**Empty-state defaults**: On first visit (`initialProfile === null`) the required selects `terrain_familiarity` and `fitness_level` start on a disabled placeholder option (`value=""`, e.g. "Select…") and `available_time_minutes` starts empty — never pre-selected to a valid enum value, so the user makes an explicit choice. `validate()` emits "Select your terrain familiarity", "Select your fitness level" and "Enter a time between 30 and 720 minutes" for empty values, in addition to the out-of-range message.

**Success banner**: When `saved` is true, render the banner and strip `saved` from the URL on mount (`history.replaceState`) so a reload does not re-show it.

#### 3. Navigation links

**File**: `src/components/Topbar.astro` and `src/pages/dashboard.astro`

**Intent**: Make `/plan` discoverable from the landing page and the dashboard.

**Contract**: In `Topbar.astro`, add a `/plan` link next to the existing `/dashboard` link in the signed-in branch (`:8-18`), using the same `text-purple-300 … hover:underline` style. In `dashboard.astro`, add a link to `/plan` inside the card (`:9-25`).

### Success Criteria:

#### Automated Verification:

- `src/pages/plan.astro` exists and mounts `ProfileForm` with `client:load`
- `src/components/profile/ProfileForm.tsx` exists and posts to `/api/profile`
- `Topbar.astro` and `dashboard.astro` both link to `/plan`
- `npm run lint` passes
- `npx astro check` passes
- `npm run build` passes

#### Manual Verification:

- `/plan` renders pre-filled from an existing profile and empty on first visit
- Inline validation blocks an out-of-range time and shows a field error without posting
- Inline validation blocks an empty required select or empty time on first visit and shows the field error without posting
- A successful save shows the success banner after the redirect
- The form is legible and usable on a narrow portrait phone viewport

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 3: Verification and Documentation

### Overview

Extend the smoke test with a profile-save step, add `/plan` to the README route table, and record the service/API pattern in `AGENTS.md`.

### Changes Required:

#### 1. Smoke test profile step

**File**: `scripts/smoke.mjs`

**Intent**: Prove the profile write path works against a built app and a real local database, alongside the existing auth steps.

**Contract**: After the "dashboard renders for signed-in user" step, add a `POST /api/profile` step with a valid form (`has_abc_gear: "on"`, `terrain_familiarity: "beginner"`, `fitness_level: "beginner"`, `available_time_minutes: "120"`) expecting `302` to `/plan?saved=1`, and a `GET /plan` step expecting `200`. Keep the dependency-free style and the existing `request` helper.

#### 2. README route table

**File**: `README.md`

**Intent**: Document the new protected page next to the existing auth routes.

**Contract**: Add a `/plan` row to the "Auth routes" table (`:228-234`) describing it as the skier profile and conditions form (redirects to `/auth/signin` if unauthenticated).

#### 3. AGENTS.md pattern note

**File**: `AGENTS.md`

**Intent**: Record that `src/lib/services/` now exists and that the first table query follows the service + API-route pattern, so a future agent extends it rather than inventing a new one.

**Contract**: Update the `AGENTS.md:12` line that lists `src/lib/services/` as not existing, and add a short bullet in `## Architecture` stating that domain reads/writes go through `src/lib/services/` and that `/api/profile` self-guards on `Astro.locals.user` because it is not under a protected prefix. Also drop `src/types.ts` from the same `AGENTS.md:12` "do not exist yet" list, since Phase 1 creates it.

### Success Criteria:

#### Automated Verification:

- `scripts/smoke.mjs` includes a `/api/profile` step and a `/plan` step
- `README.md` route table includes `/plan`
- `AGENTS.md` no longer lists `src/lib/services/` as non-existent and records the service/API pattern
- `npx prettier --check README.md AGENTS.md scripts/smoke.mjs` passes

#### Manual Verification:

- Full flow against a running server: sign in → `/plan` → save → reload shows the saved values
- `npm run smoke` passes against the built app

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Testing Strategy

### Unit Tests:

None. The repository has no test runner (`AGENTS.md:6`). Validation logic is exercised through the API route and the smoke test.

### Integration Tests:

The `smoke` CI job (`.github/workflows/ci.yml`) starts a local Supabase, builds, serves the preview and runs `npm run smoke`. The new profile steps exercise the write path against a real database with RLS.

### Manual Testing Steps:

1. `npx supabase start`, `npx supabase db reset`, then `npm run dev`.
2. Sign in, open `/plan`, fill the form, save, and confirm the success banner and the row in Studio.
3. Reload `/plan` and confirm the values are pre-filled.
4. Submit an out-of-range time and confirm the inline error blocks the post.
5. Leave the conditions blank, save, and confirm the row stores `null` conditions.
6. Open `/plan` on a narrow viewport and confirm it is usable.

## Performance Considerations

No load concerns — `target_scale` is `small` with `qps: low` (`prd.md` frontmatter). The page performs one indexed primary-key read; the save is a single upsert.

## Migration Notes

No migration. The `skier_profiles` table already exists from F-01. Existing users have no profile row until they save once; `getProfile` returns `{ profile: null, error: null }` and the form renders empty.

## References

- Roadmap slice: `context/foundation/roadmap.md` (S-01, `skier-profile-and-conditions`)
- Schema: `supabase/migrations/20261107120000_domain_schema_and_rls.sql:18-31`
- Form contract: `.github/instructions/form-error-flow.instructions.md`
- Similar page/island: `src/pages/auth/signin.astro`, `src/components/auth/SignInForm.tsx`
- Similar API route: `src/pages/api/auth/signin.ts`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Data Access and API Route

#### Automated

- [x] 1.1 `src/types.ts` exists and exports `SkierProfileRow`
- [x] 1.2 `src/lib/services/profile.ts` exists and exports `getProfile` and `saveProfile`
- [x] 1.3 `src/pages/api/profile.ts` exists and exports `POST`
- [x] 1.4 `PROTECTED_ROUTES` in `src/middleware.ts` contains `"/plan"`
- [x] 1.5 `npm run lint` passes
- [x] 1.6 `npx astro check` passes
- [x] 1.7 `npm run build` passes

#### Manual

- [x] 1.8 Valid `POST /api/profile` redirects to `/plan?saved=1` and the row appears in Studio
- [x] 1.9 Out-of-range `available_time_minutes` redirects to `/plan?error=…` and writes no row
- [x] 1.10 Unauthenticated `POST /api/profile` redirects to `/auth/signin`

### Phase 2: Planning Page and Form Island

#### Automated

- [x] 2.1 `src/pages/plan.astro` exists and mounts `ProfileForm` with `client:load`
- [x] 2.2 `src/components/profile/ProfileForm.tsx` exists and posts to `/api/profile`
- [x] 2.3 `Topbar.astro` and `dashboard.astro` both link to `/plan`
- [x] 2.4 `npm run lint` passes
- [x] 2.5 `npx astro check` passes
- [x] 2.6 `npm run build` passes

#### Manual

- [x] 2.7 `/plan` renders pre-filled from an existing profile and empty on first visit
- [x] 2.8 Inline validation blocks an out-of-range time and shows a field error without posting
- [x] 2.9 A successful save shows the success banner after the redirect
- [x] 2.10 The form is legible and usable on a narrow portrait phone viewport
- [x] 2.11 Inline validation blocks an empty required select or empty time on first visit and shows the field error without posting

### Phase 3: Verification and Documentation

#### Automated

- [x] 3.1 `scripts/smoke.mjs` includes a `/api/profile` step and a `/plan` step
- [x] 3.2 `README.md` route table includes `/plan`
- [x] 3.3 `AGENTS.md` no longer lists `src/lib/services/` or `src/types.ts` as non-existent and records the service/API pattern
- [x] 3.4 `npx prettier --check README.md AGENTS.md scripts/smoke.mjs` passes

#### Manual

- [x] 3.5 Full flow: sign in → `/plan` → save → reload shows the saved values
- [x] 3.6 `npm run smoke` passes against the built app
