<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Skier Profile and Current Conditions

- **Plan**: context/changes/skier-profile-and-conditions/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3
- **Date**: 2026-12-07
- **Verdict**: NEEDS ATTENTION
- **Findings**: 0 critical, 2 warnings, 8 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | WARNING |
| Safety & Quality | WARNING |
| Architecture | PASS |
| Pattern Consistency | WARNING |
| Success Criteria | WARNING |

## Findings

### F1 — Read failure renders an empty editable form that can overwrite the stored profile

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/pages/plan.astro:21-26, src/components/profile/ProfileForm.tsx:105-116
- **Detail**: On a transient `getProfile` error, `initialProfile` stays `null`, so the island initializes every field to `""`/`false`. The user sees a blank form (plus an error banner) and, if they fill it in and submit, `saveProfile` upserts the whole row, setting `avalanche_level`/`wind_direction`/`visibility` to `null` and overwriting previously saved values. The plan required the read error to be surfaced distinctly from "no profile" — it is surfaced, but the form is still editable, so the distinction does not protect the data.
- **Fix A ⭐ Recommended**: Disable the form (or hide the submit button) when `serverError` is set from a read failure, rendering a "couldn't load your profile, retry" state instead of an editable empty form.
  - Strength: Preserves the plan's intent (distinguish error from empty) and closes the overwrite path with a small, local change.
  - Tradeoff: A user with a transient error cannot save until they retry — acceptable, since saving blind would corrupt data.
  - Confidence: HIGH — the error path already exists in `plan.astro`; only the island needs a disabled state.
  - Blind spot: None significant.
- **Fix B**: Make the upsert partial (send only fields the user actually changed).
  - Strength: Allows saving even after a read failure without clobbering untouched columns.
  - Tradeoff: Larger change — the island must track dirty fields and the service must build a partial payload; more surface for bugs.
  - Confidence: MEDIUM — depends on whether partial updates are wanted for S-04 too.
  - Blind spot: Haven't checked how S-04 will re-read/overwrite these columns.
- **Decision**: PENDING

### F2 — Validation rules duplicated between the island and the API route

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Pattern Consistency
- **Location**: src/pages/api/profile.ts:12-17, src/components/profile/ProfileForm.tsx:19-56
- **Detail**: The enum allowlists (`EXPERIENCE_*`, `AVALANCHE_*`, `WIND_*`, `VISIBILITY_*`) and `MIN/MAX_AVAILABLE_TIME_MINUTES` are defined twice with identical values. The plan explicitly required re-checking in the API route (never trust the client), so server-side validation is correct — the issue is only that the two copies can drift silently (e.g., adding an enum value in a migration updates one file only).
- **Fix A ⭐ Recommended**: Extract the allowlists and bounds to one shared module (e.g. `src/lib/profile-options.ts`) imported by both the island and the route.
  - Strength: Single source of truth; the island and route cannot disagree.
  - Tradeoff: One new module; the island must import a plain data module (safe — no `astro:env/server`).
  - Confidence: HIGH — the values are pure data with no server-only imports.
  - Blind spot: None significant.
- **Fix B**: Keep the duplication and add a comment cross-referencing both files.
  - Strength: No new module; zero risk of import cycles.
  - Tradeoff: Drift risk remains; relies on a human reading the comment.
  - Confidence: MEDIUM — acceptable for a small enum set that rarely changes.
  - Blind spot: None significant.
- **Decision**: PENDING

### F3 — Raw database error message reflected to the user

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/lib/services/profile.ts:16,36, src/pages/api/profile.ts:107, src/pages/plan.astro:23
- **Detail**: `getProfile`/`saveProfile` return `error.message`, which the route puts into `?error=` and the page renders. Postgres/Supabase messages can leak constraint/column names. Consistent with the existing auth routes (`signin.ts:16`, `signup.ts:16`), so not a regression — but DB errors are more schema-revealing than auth errors.
- **Fix**: Map DB errors to a generic "Could not save your profile" and log the detail server-side.

### F4 — No CSRF/origin check on the state-changing POST

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/pages/api/profile.ts:39
- **Detail**: `astro.config.mjs` does not set `security.checkOrigin`. Mitigated in practice by Supabase SSR's `SameSite=Lax` cookies (a cross-site POST will not carry the session), and consistent with `signin`/`signup`/`signout`.
- **Fix**: Enable `security: { checkOrigin: true }` in `astro.config.mjs` as defense-in-depth.

### F5 — API route hardening: formData parsed before auth, lenient numeric parsing

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/pages/api/profile.ts:39,67
- **Detail**: `formData()` runs before the null-Supabase and user guards, so an anonymous request forces body parsing before rejection (same ordering as the auth routes; low risk). `Number(availableTimeRaw)` accepts `"1e3"`, `"0x10"`, `" 120 "` — all still land in-range or get rejected, so no security impact, but a `/^\d+$/` check would match the `type="number"` intent.
- **Fix**: Move the guards above `formData()` and validate the time with `/^\d+$/` before `Number()`.

### F6 — Server-side validation failure discards the user's input

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/pages/api/profile.ts:60-93
- **Detail**: Validation failures redirect to `/plan?error=…`; the full-page POST reload re-initializes the island from `initialProfile` (last saved DB values), not what the user typed. Client validation catches most cases, but a bypassed/edge case loses input.
- **Fix**: Accept as-is given client validation, or echo submitted values back through the redirect.

### F7 — `src/types.ts` sits beside the generated `src/types/` directory

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/types.ts:3
- **Detail**: `@/types` resolves to the file (there is no `src/types/index.ts`), so it works — but it is ambiguous next to the generated `src/types/database.types.ts` that AGENTS.md calls out as generated.
- **Fix**: Rename to `src/types/domain.ts` (or re-export from `src/types/index.ts`) to avoid the file-vs-folder collision.

### F8 — Middleware prefix matching is over-broad

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/middleware.ts:4,18
- **Detail**: `pathname.startsWith("/plan")` also matches `/planning`, `/plans`. Fails closed (over-protects), so safe, but imprecise.
- **Fix**: Use `pathname === route || pathname.startsWith(route + "/")`.

### F9 — Documentation drift in README

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: README.md:69,233,287
- **Detail**: The "Project Structure" block still lists non-existent `src/assets/` and omits `src/lib/services/` and `src/types.ts`; the smoke description still says "sign-up, sign-in, protected page, sign-out" (now also covers profile save); `/plan` is listed under "Auth routes" though it is a protected app page, not an auth route.
- **Fix**: Update the structure block, the smoke description, and move `/plan` to a protected-pages note.

### F10 — `npm run lint` fails on pre-existing `.github/skills/**` files

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: .github/skills/10x-plan/scripts/metadata-guard.mjs (and 4 sibling files)
- **Detail**: `npm run lint` reports 5 parsing errors ("not found by the project service") in `.github/skills/**` scripts. These files are managed by `@przeprogramowani/10x-cli` and were committed in `c622efe` — untouched by this change. `npx eslint src scripts` passes clean (exit 0), and `npx astro check` / `npm run build` / `npx prettier --check` all pass. The criterion "npm run lint passes" therefore fails for a reason unrelated to this slice.
- **Fix**: Add `.github/skills/**` to the ESLint ignores (or the tsconfig `allowDefaultProject`) so `npm run lint` reflects only project code.
