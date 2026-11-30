---
change_id: curated-route-catalogue
title: Seed the popular route catalogue
status: archived
created: 2026-11-30
updated: 2026-11-30
archived_at: 2026-11-30T00:00:00Z
---

## Notes

F-02 from `context/foundation/roadmap.md` (Change ID: `curated-route-catalogue`).

Roadmap foundation F-02 — prerequisites: F-01 (`domain-schema-and-rls`, archived 2026-11-08); parallel with: S-01 (`skier-profile-and-conditions`); unlocks: S-03 (`deterministic-route-match`); PRD refs: `FR-007`, `## Business Logic`, `## Non-Goals` (no automatic GIS analysis).

Scope guardrail from the roadmap: the catalogue is hand-curated content, not code. Routes are catalogued as wholes — no per-meter geometry, no external weather/avalanche integration.

Roadmap unknowns resolved during planning:

- **How many routes and from how many regions?** 15-20 routes, all in the Western Tatras (matches the shaping decision in `context/foundation/shape-notes.md`).
- **Where does the data come from and is its use permissible?** Own touring knowledge plus public guidebooks and maps, storing factual attributes only (name, region, difficulty, duration, max slope, aspect, treeline, ABC requirement). Facts are not copyrightable, so no licensing exposure and no attribution obligation.
