# YorkInfra QS
Open-source CostX-style 2D/3D quantity takeoff, live-linked BOQ workbook, revision diffing, bid leveling and embodied carbon. Estimate only — QS sign-off required; AI extraction never computes final totals.

## Setup
```bash
cp .env.example .env.local
npm install
npm test
npm run dev # http://localhost:3000
```
Docker: `docker compose up --build`
Google AI Studio: import this repo, set GEMINI_API_KEY in env, run dev script.
GitHub: push repo (secrets only via env vars).

## Structure
- `src/app` Next.js App Router UI shells (split-view, revision drawer, rate modal, bid matrix)
- `src/lib/engine` deterministic takeoff/BOQ math (no LLM totals)
- `src/app/api/takeoff/parse-schedule` Gemini structured JSON endpoint, Zod validated
- `db/schema.sql`, `db/seed.sql` Postgres/SQLite-compatible schema + seed
- `tests/` node:test unit tests for deductions, conversions, waste, GST, rounding

## Features / limits
2D canvas calibration + linear/area/count/perimeter/slope, deduction voids; IFC element mapping shell (web-ifc/Three viewer to wire); hierarchical BOQ (NRM2/DSR/custom), rate build-up, revision Rev A/B delta + VO log, bid leveling CSV, carbon kgCO2e, CSV/JSON export. First pass shells — PDF/DXF/IFC parsers are integration points.
