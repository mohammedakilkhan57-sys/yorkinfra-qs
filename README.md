# YorkInfra QS
Open-source, CostX-style (no CostX branding/assets) 2D/3D quantity takeoff, dimension groups, live-linked BOQ workbook, revision diffing, subcontractor bid leveling and embodied carbon. Estimate only — QS sign-off required; AI extraction never computes final totals, all math is deterministic code.

Repo: https://github.com/mohammedakilkhan57-sys/yorkinfra-qs
Live Muse Space MVP: YorkInfra QS (separate hosted copy).

## Feature status
| Feature | Status | Where |
|---|---|---|
| PDF and image drawing import | ✅ | UI: pdf.js renders PDF page 1; image renders on canvas |
| Basic AutoCAD DXF import | ✅ | `src/lib/importers/dxf.mjs` (LINE/LWPOLYLINE/CIRCLE/TEXT) |
| Drawing scale calibration | ✅ | `engine.calibrate`, locked X/Y aspect |
| Area and length measurement | ✅ | `engine.scaledArea/scaledLength/perimeter` |
| Volume calculation | ✅ | `engine.volume` (area × depth, voids deducted) |
| Item counting and deductions | ✅ | `engine.countItems/areaWithDeductions` |
| Automatic BOQ preparation | ✅ | dimension groups → `engine.autoBoq` live into workbook |
| Material and labour rate analysis | ✅ | `engine.rateBuildUp` (material+labour+plant+subcontract+overhead/profit, GST in totals) |
| Interactive 3D IFC viewer | ✅ | UI 3D/IFC tab: Three.js orbit/zoom/click-select + GlobalId/storey/material table (box geometry) |
| IFC quantity import | ✅ | `src/lib/ifc.mjs` (GlobalId/type/name; QS confirms quantities) |
| Drawing overlay and comparison | ✅ | `engine.overlayCompare` |
| Cost revision tracking | ✅ | `engine.revisionDiff` Rev A/B delta, variance %, VO log |
| Excel, CSV and printable PDF export | ✅ | `src/lib/export.mjs` (Excel XML live formulas, CSV, PDF, audit CSV) |
| Multiple currencies, including INR and SAR | ✅ | `src/lib/currency.mjs` INR/SAR/AED/USD/GBP/EUR, editable rates |
| Local project saving | ✅ | `src/lib/storage.mjs` localStorage |

Plus: hierarchical BOQ (Indian DSR/CPWD, NRM2, Uniclass, CSI MasterFormat, custom), estimate summary (preliminaries/contingency/discount/GST), bid leveling matrix, carbon kgCO2e rollup, audit metadata on every quantity (`sourceType, drawingId, rev, confidence, verifiedBy`), Gemini schedule endpoint with Zod validation + QS sign-off warnings.

## Live website (GitHub Pages)
Live app: https://mohammedakilkhan57-sys.github.io/yorkinfra-qs/

The repo deploys the actual Next.js app (not this README) via GitHub Actions
(`.github/workflows/deploy-pages.yml`): on push to `main` it runs tests, builds a
static export (`output: 'export'`, `basePath: '/yorkinfra-qs'`) into `out/`, and
publishes `out/` with `actions/deploy-pages`. One-time repo setting required:
**Settings → Pages → Build and deployment → Source: GitHub Actions**.

Local check: `npm run build:pages` then serve `out/` under `/yorkinfra-qs/`.
Note: the Gemini `POST /api/takeoff/parse-schedule` route cannot run on static
Pages hosting; `scripts/build-pages.sh` excludes it from the Pages build only.
It stays available in local dev / a server deployment.

## Setup
```bash
cp .env.example .env.local
npm install
npm test
npm run dev # http://localhost:3000
```
Docker: `docker compose up --build`
Google AI Studio: import this repo, set `GEMINI_API_KEY` in env, run dev script.
GitHub: secrets only via env vars, never commit `.env.local`.

## Structure
- `src/app` Next.js App Router UI (split-view viewer/workbook, revision drawer, rate modal, bid matrix)
- `src/components/IfcViewer.tsx` interactive 3D viewer shell
- `src/lib/engine` deterministic takeoff/BOQ math (no LLM totals)
- `src/lib/importers` PDF/image register, DXF parser
- `src/lib/ifc|currency|export|storage|features` IFC, currencies, exports, local saving, feature table
- `src/app/api/takeoff/parse-schedule` Gemini structured JSON endpoint, Zod validated
- `db/schema.sql`, `db/seed.sql` schema + seed
- `tests/` node:test — deductions, calibration, volume, dimension groups, DXF/IFC, currency, exports, storage

## Limits (honest)
UI-verified explorer/dimension groups, 3D IFC, PDF/DXF/image render, calibration, measure tools, live BOQ, rate analysis, overlay, revision/VO, bid leveling, exports, INR/SAR, local save, commands, pan. Limits: PDF page 1 only, DXF basic entities, IFC box geometry not B-rep, DWG needs DXF/PDF export. Exchange rates are editable indicative values, not live FX. IFC quantities need QS confirmation before applying.
