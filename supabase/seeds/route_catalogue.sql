-- SkitourSafe route catalogue seed.
--
-- Provenance: every attribute below is factual data compiled from our own ski-touring
-- knowledge and from public guidebooks and maps. No guidebook prose is copied; the file
-- records facts only (name, region, difficulty, gear, duration, steepest sustained slope,
-- aspect, treeline) and carries no descriptions.
--
-- Applied by `supabase db reset` and `supabase start` via [db.seed] in supabase/config.toml.
-- `routes` is read-only for user roles, so the seed must be applied by the CLI as postgres.
-- `unique (name, region)` makes this file non-idempotent by design: it runs against a freshly
-- recreated database, never twice against a live one.
--
-- Route names are ASCII transliterations of the Polish names (diacritics stripped, meaning
-- preserved) so they stay recognisable against a Polish map.
--
-- duration_minutes is the route's own ROUND-TRIP traversal time at a conservative (slower)
-- average pace — not a one-way time and not a user-adjusted estimate. max_slope_degrees is the
-- steepest sustained pitch, not the average. aspect 'none' means no meaningful single exposure
-- (broad faces, valley traverses).
--
-- Regions: the catalogue covers two adjacent massifs, 'Western Tatras' and 'High Tatras'. Both
-- are reached from the same Zakopane trailheads and share one avalanche bulletin, so a
-- single-region catalogue would reject valid objectives for no safety reason. S-03 must treat
-- `region` as a filter input, not a constant.
--
-- ---------------------------------------------------------------------------------------
-- Coverage invariants. The catalogue must stay wide enough that a beginner without ABC gear
-- still gets a candidate in moderate conditions; a set that is technically valid but too
-- narrow makes NO-GO appear in safe conditions. Each invariant is one query:
--
--   1. Beginner conjunction (central): at least one row is simultaneously
--      difficulty = 'easy' AND requires_abc_gear = false AND above_treeline = false.
--   2. Difficulty spread: at least one route per difficulty value (easy, moderate, hard).
--   3. Non-directional coverage: at least one route with aspect = 'none'.
--   4. Duration spread: at least 3 routes with duration_minutes <= 240.
--   5. Slope spread: at least 3 routes with max_slope_degrees <= 30.
--
-- Invariants 4 and 5 are calibrated against assumed thresholds that are NOT yet defined:
-- the deterministic filter (S-03, `deterministic-route-match`) owns them. The values used
-- here (240 min "short window", 30 degrees "gentle slope") are the plan's working
-- assumptions. If S-03 picks different thresholds, re-check the distribution before editing
-- rows — do not silently narrow the catalogue.
-- ---------------------------------------------------------------------------------------

insert into public.routes
  (name, region, difficulty, requires_abc_gear, duration_minutes, max_slope_degrees, aspect, above_treeline)
values
  -- Easy, below treeline, no ABC gear: the beginner-safe core (Invariant 1).
  ('Dolina Chocholowska', 'Western Tatras', 'easy', false, 240, 15, 'none', false),
  ('Smreczynski Staw', 'Western Tatras', 'easy', false, 180, 12, 'none', false),
  ('Hala Gasienicowa', 'High Tatras', 'easy', false, 180, 18, 'none', false),
  ('Dolina Koscieliska', 'Western Tatras', 'easy', false, 210, 14, 'none', false),
  ('Dolina Starorobocianska', 'Western Tatras', 'easy', false, 240, 16, 'none', false),
  ('Dolina Lejowa', 'Western Tatras', 'easy', false, 180, 14, 'none', false),
  ('Hruby Regiel', 'Western Tatras', 'easy', false, 150, 22, 's', false),
  -- Moderate: mixed exposure, some above treeline, still no ABC gear.
  ('Przelecz Miedzy Kopami', 'High Tatras', 'moderate', false, 210, 25, 'n', false),
  ('Trzydniowianski Wierch', 'Western Tatras', 'moderate', false, 240, 28, 'se', true),
  ('Wolowiec', 'Western Tatras', 'moderate', false, 300, 30, 's', true),
  ('Czerwony Gronik', 'Western Tatras', 'moderate', false, 270, 28, 'sw', true),
  ('Baniste', 'Western Tatras', 'moderate', false, 260, 26, 'w', true),
  -- Hard: long, steep, above treeline; the ABC-gear routes are here.
  ('Czerwone Wierchy', 'Western Tatras', 'hard', true, 420, 32, 'none', true),
  ('Kominiarski Wierch', 'Western Tatras', 'hard', true, 360, 35, 'sw', true),
  ('Kasprowy Wierch', 'High Tatras', 'hard', true, 300, 34, 'n', true);
