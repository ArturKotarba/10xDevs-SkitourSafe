# 10x Astro Starter

![](./public/template.png)

A modern, opinionated starter template for building fast, accessible web applications.

## Tech Stack

- [Astro](https://astro.build/) v7 - Modern web framework with server-first rendering
- [React](https://react.dev/) v19 - UI library for interactive components
- [TypeScript](https://www.typescriptlang.org/) v6 - Type-safe JavaScript
- [Tailwind CSS](https://tailwindcss.com/) v4 - Utility-first CSS framework
- [Supabase](https://supabase.com/) - Authentication and backend-as-a-service
- [Cloudflare Workers](https://workers.cloudflare.com/) - Edge deployment runtime

## Prerequisites

- Node.js v22.14.0 (as specified in `.nvmrc`)
- npm (comes with Node.js)

## Getting Started

1. Clone the repository:

```bash
git clone https://github.com/przeprogramowani/10x-astro-starter.git
cd 10x-astro-starter
```

2. Install dependencies:

```bash
npm install
```

3. Set up Supabase and configure environment variables — see [Supabase Configuration](#supabase-configuration) below.

4. Create a `.dev.vars` file for local Cloudflare dev secrets:

```bash
cp .env.example .dev.vars
```

5. Run the development server:

```bash
npm run dev
```

## Available Scripts

- `npm run dev` - Start development server (Cloudflare workerd runtime)
- `npm run build` - Build for production
- `npm run preview` - Preview production build
- `npm run deploy` - Build and deploy to Cloudflare Workers (production)
- `npm run preview:worker` - Build and upload a non-live Worker version
- `npm run lint` - Run ESLint with type-checked rules
- `npm run lint:fix` - Auto-fix ESLint issues
- `npm run format` - Run Prettier
- `npm run smoke` - Smoke test the auth flow against a running server (`BASE_URL`, defaults to `http://localhost:4321`)

## Project Structure

```md
.
├── src/
│ ├── layouts/ # Astro layouts
│ ├── pages/ # Astro pages
│ │ └── api/ # API endpoints
│ ├── components/ # UI components (Astro & React)
│ └── assets/ # Static assets
├── public/ # Public assets
├── wrangler.jsonc # Cloudflare Workers config
```

## Supabase Configuration

This project uses [Supabase](https://supabase.com/) for authentication. Environment variables are declared via Astro's `astro:env` schema and are treated as **server-only secrets** — they are never exposed to the client.

### First-time setup (local, no cloud project needed)

Requires [Docker](https://www.docker.com/) and ~7 GB RAM.

1. Create your `.env` file:

```bash
cp .env.example .env
```

2. Initialize the local Supabase project (creates a `supabase/` config folder):

```bash
npx supabase init
```

3. Start the local stack (downloads Docker images on first run):

```bash
npx supabase start
```

4. Copy the credentials printed by the CLI into your `.env` and `.dev.vars`:

```
SUPABASE_URL=http://127.0.0.1:54321
SUPABASE_KEY=<anon key from CLI output>
```

5. To stop the stack when done:

```bash
npx supabase stop
```

The local Studio UI is available at `http://localhost:54323`.

### Database schema

Domain tables live in `supabase/migrations/` and are applied by the CLI. The first
migration creates three tables, all protected by row-level security:

| Table            | Purpose                                                                  | Access                  |
| ---------------- | ------------------------------------------------------------------------ | ----------------------- |
| `skier_profiles` | Durable skier attributes (gear, terrain familiarity, fitness, time)      | Owner-scoped CRUD       |
| `routes`         | Curated route catalogue (difficulty, ABC gear, duration, slope, aspect)  | Authenticated read-only |
| `outings`        | Outing journal with snapshotted route attributes and recorded conditions | Owner-scoped CRUD       |

To apply the migrations to a fresh local database:

```bash
npx supabase db reset
```

This is destructive — it drops and recreates the local database. Use
`npx supabase db dump` first if you have local data worth keeping.

TypeScript types are generated from the running schema, not hand-written:

```bash
npm run types
```

That rewrites `src/types/database.types.ts`, which the Supabase client in
`src/lib/supabase.ts` is parameterized with, so `.from("outings")` returns typed
rows with enum unions instead of `any`. The file must never be hand-edited —
regenerate it whenever a migration changes the schema.

### Route catalogue seed

The curated route catalogue is seeded from `supabase/seeds/route_catalogue.sql`
(15-20 routes across the Western and High Tatras), wired up through `[db.seed]` in
`supabase/config.toml`. Seed files run **after** all migrations:

```bash
npx supabase db reset            # recreate the database, apply migrations, then the seed
npx supabase db reset --no-seed  # same, but leave `routes` empty
```

Editing the seed has no effect until the next `db reset` — the file is applied by
the CLI, not read at runtime. The seed is not idempotent (`unique (name, region)`),
so it is meant for a freshly recreated database, never a second run against a live
one.

### Applying migrations to the hosted project

The committed migration is the source of truth. This repository is **not**
linked to the hosted Supabase project, and CI does not push migrations — applying
them there is a deliberate manual act.

The hosted project ref is `omrqppuyoadtjwbybnol`. To link and push:

```bash
npx supabase link --project-ref omrqppuyoadtjwbybnol
npx supabase db push --include-seed
```

`--include-seed` is required: without it the hosted `routes` table stays empty and
every analysis returns NO-GO.

#### Correcting the hosted catalogue

`db push --include-seed` only applies the seed when it is also applying migrations.
With no pending migrations the CLI reports "up to date" and skips the seed entirely
(observed with CLI v2.117.0), so it is **not** a re-seed command. Because the seed
is non-idempotent and `routes` is read-only for user roles, repairing a bad or
stale hosted catalogue means clearing or updating rows first as `postgres` in the
dashboard SQL editor:

```sql
delete from public.routes; -- full reload
-- or a targeted fix:
-- update public.routes set max_slope_degrees = 28 where name = 'Wolowiec';
-- delete from public.routes where name = 'Stale Route';
```

Then re-apply the seed by pasting `supabase/seeds/route_catalogue.sql` into the
same SQL editor, or by running `npx supabase db push --include-seed` while a
migration is pending. A bare `db push --include-seed` against an up-to-date
database will not re-run it.

### Using a cloud Supabase project instead

If you prefer to use a hosted Supabase project, add these variables to your `.env` and `.dev.vars` files:

| Variable       | Description                                                |
| -------------- | ---------------------------------------------------------- |
| `SUPABASE_URL` | Project URL from Supabase dashboard → Settings → API       |
| `SUPABASE_KEY` | `anon` public key from Supabase dashboard → Settings → API |

```
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_KEY=<anon-key>
```

### Email confirmation in local development

By default Supabase requires email confirmation before a user can sign in. To skip this during local development:

1. Open the Supabase dashboard for your project
2. Go to **Authentication → Email → Confirm email**
3. Toggle it **off**

Users can then sign in immediately after sign-up without clicking a confirmation link.

### Auth routes

| Route                 | Description                                                                        |
| --------------------- | ---------------------------------------------------------------------------------- |
| `/auth/signin`        | Email/password sign-in form                                                        |
| `/auth/signup`        | Email/password sign-up form                                                        |
| `/auth/confirm-email` | Post-signup "check your inbox" page                                                |
| `/dashboard`          | Example protected page (redirects to `/auth/signin` if unauthenticated)            |
| `/plan`               | Skier profile and conditions form (redirects to `/auth/signin` if unauthenticated) |

Route protection is handled in `src/middleware.ts`. Add paths to the `PROTECTED_ROUTES` array there to require authentication.

## Deployment

This project deploys to [Cloudflare Workers](https://workers.cloudflare.com/) as a live SSR
auth demo at **https://skitoursafe.skitoursafe.workers.dev**.

> **Node ≥ 22 is required by Wrangler 4.x.** If `npx wrangler` exits 1 with a Node-version
> message, run `source "$HOME/.nvm/nvm.sh" && nvm use default` first — sourcing `nvm.sh` alone
> does not switch an inherited `PATH`.

### One-time setup

Set the two Supabase values as Worker secrets. They are **write-only** — no tool can read them
back, so confirm with `secret list` (names only):

```bash
npx wrangler secret put SUPABASE_URL
npx wrangler secret put SUPABASE_KEY   # anon/publishable key (sb_publishable_…), never sb_secret_…
npx wrangler secret list               # expect both names
```

### Deploy

```bash
npm run deploy          # astro build && wrangler deploy  → production
npm run preview:worker  # astro build && wrangler versions upload → non-live version
```

`versions upload` publishes a version **without** serving it, so a `workers.dev` URL returns
`404 error code: 1042` until something is promoted with `wrangler deploy`. That error means
"no Worker is serving this hostname", not that the build is broken.

### Secrets must be duplicated locally

`.dev.vars` (local, gitignored) and the Worker secrets (production) are **separate stores** with
no synchronisation. Change one without the other and local dev disagrees with production.
Cloudflare loads **either** `.dev.vars` **or** `.env` — when `.dev.vars` exists, `.env` is
ignored entirely, so do not create both.

### Rollback

```bash
npx wrangler deployments list     # record the version ID before every deploy
npx wrangler rollback <VERSION_ID>
```

`rollback` is **refused if bindings differ** between the two versions. Supabase schema and Auth
settings do **not** roll back with the Worker — revert those deliberately.

## Smoke test

`scripts/smoke.mjs` is a dependency-free Node script that walks the whole auth flow (sign-up, sign-in, protected page, sign-out) over HTTP. Run it against the dev server or the production preview after dependency upgrades:

```bash
npm run dev            # or: npm run build && npm run preview
BASE_URL=http://localhost:4321 npm run smoke
```

It needs a reachable Supabase instance (local or cloud) with email confirmation disabled.

> **Note:** this script exists primarily to guard the development of the starter itself — it is a fast sanity check that dependency upgrades did not break the build, the Cloudflare adapter or the Supabase auth flow. It is **not** a substitute for a real test suite. Once you build your own product on top of this starter, add proper tests (unit, integration, end-to-end) suited to your application.

## CI

GitHub Actions runs two jobs on every push and PR to `main`:

- **ci** — lint, `astro check` and build. Configure `SUPABASE_URL` and `SUPABASE_KEY` as repository secrets for the build step.
- **smoke** — starts a local Supabase via the Supabase CLI, builds, serves the production preview on the Cloudflare runtime and runs `npm run smoke` against it. No secrets required.

> **Note:** this Worker is also connected to **Cloudflare Workers Builds**, so a push to `main` deploys to production directly. The CI workflow above runs **in parallel with** that deploy and does not gate it — run `npm run lint` and `npx astro check` locally, or open a PR, before merging to `main`.

## License

MIT
