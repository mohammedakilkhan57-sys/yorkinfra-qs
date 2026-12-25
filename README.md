# York QS

York QS is a local quantity takeoff and bill of quantities (BOQ) workbench. A fresh browser opens a blank estimate with 50 calculators. For a two-sheet practice villa, click the project name and choose **New sample project**. The example drawings and prices are illustrative.

## Start on Windows

1. Extract the whole ZIP. Keep the folders together.
2. Open **index.html** in a current desktop Chrome or Edge browser. No installation or account is required.
3. Click the project name at the top left to create a blank project, switch projects or open a JSON backup.
4. Use **Export → Project backup** before closing an important job. Local projects live in that browser profile. A new file path, a different browser or cleared site data can make them unavailable.

If you have the separate **YorkQS.html**, you can open it directly instead. Both editions run offline. For a consistent browser origin with the repository, run `python -m http.server 8080 --bind 127.0.0.1` in this folder and open http://127.0.0.1:8080/.

## Calculate by section and floor

Select a floor in **Calculator** or **Takeoff**. Ground, first and second floors are ready. Click **Add floor** for another level, including a basement or roof. New drawings and calculations belong to the current floor. Each floor can have several sheets, each with its own scale.

| Items | Section | Examples |
| --- | --- | --- |
| 01–10 | Site & structure | Excavation, footings, concrete and bar schedules |
| 11–20 | Walls & finishes | Formwork, masonry, plaster and paint |
| 21–30 | Interiors & glazing | Tiles, skirting, joinery and glass |
| 31–40 | Building services | Pipes, cables, fixtures and ducts |
| 41–50 | Fire & external works | Sprinklers, landscaping, scaffolding and roadwork |

1. Choose any section and one of its ten work items, or search by item name or number. **Try example** fills in practice values. Confirm the billing unit and use the units shown beside each input.
2. Enter measurements and an optional unit rate. Add or copy rows to combine locations with a common rate. Use **Deduct** for exclusions. Drafts stay separate by floor and work item.
3. Choose **Add to BOQ**. For a saved calculation, change the measurements and click **Update BOQ**. Choose **New bill line** for a different specification or rate. Review any existing draft before updating a price in the workbook.
4. **View section** and **Section Excel** use saved lines for the selected floor and section. In **Workbook**, combine the floor and section filters to see totals or export those rows. Select both “All” options for the full project. Manual items and measurement groups can be assigned a work item. Unassigned rows appear under **All sections**.
5. Use the numbered button on a workbook line to reopen a saved calculation. Older projects initially place existing measurements on G. The unused first-floor practice drawing opens on the first floor.

For example, item 12 calculates a 20 m × 3 m wall at 230 mm thick. Deducting two 1 m × 2.1 m doors and three 1.5 m × 1.2 m windows gives 11.592 m³. At a rate of 6,500 per m³ the line amount is 75,348.

## Units, scale and accuracy

Select metres, feet, inches, millimetres or feet and inches in the calculator, takeoff view or workbook. All three views share the same display setting. The drawing coordinates stay fixed. Lengths, areas, volumes and rates convert together. Quantity × rate gives the same cost. Weights and counts keep their original units. The rate library retains the units of the stored rates.

- **Feet and inches** accepts `10′-6″`, `10' 6 1/2"` and decimal feet. Areas and volumes use ft² and ft³. Exports use decimal feet so quantities can be multiplied by the rate per foot.
- **Reference dimension** starts on import. Pick two points on a known dimension, then enter the actual length and unit. Hold Alt to bypass an unwanted snap.
- **Drawing ratio** is in **Set scale**. Confirm the original paper size, then enter a ratio such as 1:50 or 1:100. For a PDF, the physical page size is read from the file. Use a reference dimension on cropped sheets, mixed scales and drawings that have been resized. An aspect mismatch over 0.5% blocks ratio calibration.
- **Manual scale factor** multiplies the current length calibration. On unscaled sheets the starting value is the PDF paper at 1:1, the declared DXF model unit where supported, or a known baseline in mm per source pixel that you supply. A multiplier alone cannot determine real dimensions from a photograph.
- **Verify scale** checks a second length. The displayed percentage is the absolute difference divided by the expected length, times 100. Accept the result, recalibrate to the expected dimension, or lock the scale. Check another direction too. One uniform scale cannot correct distortion or perspective.
- **Reset scale** retains marks but pauses scaled measurements until recalibration. The affected selection cannot be issued while quantities are paused. Each sheet has a separate calibration and lock. Panning, zooming and changing units leave it unchanged.

## Take off items from drawings

1. Choose **Take off item** for a catalogue of construction elements. Choose **Custom items** to enter any description. Set a room, floor, colour, measurement type and unit rate. Create a separate group for each room, specification or type such as D1 or W2.
2. Choose **More tools** for a measurement method directly. Click along a polyline, around an irregular area or along a closed perimeter. For arc length, click the start, a point on the arc and the end. For openings enter width and height. For walls enter the height and, for volume, thickness. Height and thickness tools can also measure a scaled elevation or section.
3. Choose **Find similar** to match a selected trace, read supported opening tags from PDF or DXF text, or pick a sample box around a symbol. Review numbered suggestions and clear any unwanted points before confirming. Existing count locations are skipped. Click a marker in Measure to edit, move or delete it. A box search needs a similar size and orientation. Check any repeated tags in schedules or legends. The detector does not infer a door height from its plan symbol.
4. For **automatic opening deductions**, set width and height on the opening counts. When creating or editing a wall or surface, select the opening groups for that face and the number of faces. Correcting an opening count or size recalculates each linked deduction. Check the contractual deduction rule. Avoid manually subtracting the same opening again.
5. **Custom formula** calculates one result per mark. The engine accepts numbers, parentheses, addition, subtraction, multiplication and division. L, W, H, T are length, width, height and thickness in metres. N is one per mark. A is polygon area in m², P is perimeter in m, V is area × thickness in m³. For example, use `L * H * 2` on a wall line for two painted faces. Enter the result unit of the metric formula. A custom unit such as kg or packs is retained.
6. In **Workbook**, filter by room, category, section and floor. Set all filters to **All** for a project report. Expand the description or use **Show / hide details** for dimensions and the gross, deduction and net quantities. **Export visible rows** produces Excel. **PDF** opens the print dialog, where you can choose Save as PDF. Dimensions are recorded when supplied or calculated. For an irregular plan, rely on its measured area and boundary instead of assuming a rectangular length and width.

## Trace a drawing and edit it

1. Select a floor, then **Import 2D** or **Takeoff → Import drawing**. Pick the two ends of a known dimension and set the distance. Verify a second known length before measuring. Use **Calibrate** to change the scale. For a new sketch, choose **Blank drawing** and specify the sheet size.
2. Choose **Trace**. Supported DXF and vector PDF paths are editable immediately. **Hide original** isolates the trace layer. On an image or scanned PDF, **Auto trace** looks for horizontal and vertical ink runs. Review them against the original. Use a higher minimum length to skip small details. Repeating detection can duplicate paths.
3. Select an edge and drag a square grip to edit a vertex. To combine touching segments, select one, type **J** and press Enter, then click the next line. Repeat until the ends meet. Use **PL** to trace missing or diagonal edges.
4. Select a path and choose **Use in BOQ**. Pick a work item and billing unit. Closed paths support area, perimeter and volume. Enter volume depth in the displayed unit. **Add to BOQ** links the mark to the trace. **Linked item or formula** offers the full catalogue. Editing a linked trace or a linked measurement updates the corresponding geometry and quantities. Deleting a linked path removes its marks. The original underlay stays intact. Recalibration affects all measurements on the sheet.
5. Choose **DXF** to export editable paths in millimetres, relative to the sheet's lower-left corner. The file contains the trace geometry only. Use a project backup to retain the underlay, measurements, drafts and pricing.

### Trace shortcuts

Type the shortcut and press Enter, or use the toolbar. Use the command prompt below the drawing to follow the steps. Coordinates use the selected display unit with positive Y up. Explicit length suffixes such as mm are accepted. For example, start **REC**, click the first corner, enter `@3000mm,2000mm` and press Enter to make a 3 m × 2 m rectangle. For a line, `@2000mm<90` goes 2 m up. A single number sets a distance in the cursor direction.

| Shortcut | Action |
| --- | --- |
| V / Esc | Select or cancel |
| L / PL / REC / C | Line, polyline, rectangle or circle |
| Enter or C during PL | Finish open or close the polyline |
| M / CO / O | Move, copy or offset |
| RO / MI / SC | Rotate, mirror a copy or scale an object |
| J / X / E | Join touching ends, explode into lines or erase |
| TR / EX | Pick a boundary, then the end of a straight line to trim or extend |
| F3 / F8 | Toggle endpoint, midpoint and intersection snapping or orthogonal drawing |
| DI / CAL / Z | Check distance, calibrate the sheet or fit the view |
| Ctrl+Z / Ctrl+Y | Undo or redo |
| Space + drag / wheel | Pan or zoom |

## 3D engine: auto-trace 2D, edit, generate 3D

Importing a 2D drawing auto-detects candidate walls, rooms and openings and
traces them as a colour overlay. Open **3D Engine** (next to Measure/Trace)
to review: DXF/PDF vector linework is exact but wall/room meaning is
interpreted; PDF/DXF text supplies room names and D/W opening tags; raster
images produce low-confidence ink-run candidates. Every element shows a
confidence percentage and starts **pending** — accept, reject, drag to move,
drag white handles to reshape, or resize/rotate/nudge/delete/copy it, and
edit name, height, thickness and opening width. Areas, wall lengths and
volumes calculate automatically once the sheet scale is calibrated.
Raster-traced wall lengths are centreline lengths (one wall thickness
deducted for the two corner junctions, since ink runs span outer corner to
outer corner); paired-face vector walls already sit on the centreline.

**Floor detection:** on import the engine reads the filename, sheet title
and sheet text for Ground / First / Second / Basement / Roof (including
GF/FF and "first floor" style titles). A confident match auto-assigns the
sheet; if it is uncertain or conflicting, a dialog asks you to select the
floor before assigning. The floor sets the stacked 3D level (basement
-3 m, ground 0, first +3 m, second +6 m, roof +9 m at the default 3 m
floor height, editable) and sends engine BOQ groups to that floor — use
the Workbook floor filter for per-floor priced totals and **All floors**
for the grand total; the 3D Engine panel also summarises accepted
quantities per floor plus total. Floor assignment stays editable in the
3D Engine panel and restacks the model / moves its BOQ groups.

**Generate 3D from 2D** builds an editable 3D model (walls, floors/slab,
doors, windows) from accepted elements — or pending candidates, clearly
labelled, if none are accepted yet. In the Revit-style Modify editor, click
an element in 3D or the list to edit X/Y/Z, length, width, height, angle,
material and level; Move (drag selected element, or arrow buttons), Copy,
Rotate, Mirror and Delete are on the Modify bar. Drag the background to
orbit and scroll to zoom. **Add accepted to BOQ** sends verified walls
(volume), floor areas and opening counts to the workbook; nothing is priced
automatically. Estimate only — QS sign-off required.

## Try the included examples

| File | How to open it | What to check |
| --- | --- | --- |
| examples/schedule.csv | Start an empty project in INR. Choose Workbook → Import quantities → Revit or Excel schedule. Check the column mapping and import. | Five BOQ rows total ₹3,59,296.50 before tax and markup. |
| examples/rectangle.dxf | Use Import 2D and accept the linework. Use the long horizontal side to set a distance of 10 metres. Choose Trace, click the outline, then Use in BOQ. | The rectangle is 10 m × 8 m. A careful trace should give about 80 m². Use a 0.15 m depth in a Volume group to measure about 12 m³. |
| examples/studio.ifc | Choose IFC model. Drag to orbit, scroll to zoom, and click a wall to identify it. Select the slab NetVolume and import. | The slab schedule contains 12 m³. Enter 7,500 as its rate for a ₹90,000 amount. |

The villa opens separately and totals ₹2,49,210.77 at the supplied rates. The first-floor sheet has no marks so you can practise. Imported rows append to the current project. Use separate projects to avoid double counting.

## Measure a plan

1. Import a PDF, PNG, JPEG, WebP or basic ASCII DXF. Choose up to ten PDF pages at a time. Each page becomes an independent sheet.
2. Select **Calibrate**, click the endpoints of a known dimension and enter its real length in your chosen unit. Verify with a second dimension before continuing. Calibration changes existing quantities on that sheet. Counts are independent of scale.
3. Use the **+** next to Measurement groups to name the scope, choose a measurement type and assign a rate. For volume, enter the depth in the displayed unit.
4. Select **Measure**, click each corner and choose **Finish** or press Enter. A polygon can also close on its first point. A count adds one item per click. Select **Deduct** to subtract a measured quantity from the group.
5. Select a mark and drag a vertex to change the shape. Use the three-dot menu to rename or remove a measurement. The group totals include all its measurements on that floor, even when a layer is hidden.
6. Use the overlapping-squares button below the drawing to compare a reference sheet. Alt-drag the overlay to align it and use the slider for opacity. The reference neither modifies quantities nor appears in a marked PNG. Alignment is temporary.
7. Use **Revisions → Save revision** before editing rates or geometry. Compare current and previous quantities, rates, added items, removals and cost differences. To preserve a full drawing version, save a JSON backup.

| Shortcut | Result |
| --- | --- |
| V / H / S | Select, pan or calibrate |
| A / L / B / C | Area, length, volume or count |
| Shift | Constrain the next segment to horizontal or vertical |
| Enter / Esc | Finish or cancel a measurement |
| Backspace / Delete | Remove the last draft point or a selected mark |
| Ctrl+Z / Ctrl+Y | Undo or redo a change |
| Ctrl+S | Download a JSON project backup |

## Price and issue a bill

- **Workbook** shows measured items and allows manual rows for work such as steel from a bar schedule. Enter independent rates or link matching units to **Rates**. Direct price edits on a BOQ item unlink its rate.
- **Rates** has a calculator beside each entry. Enter materials, labour, equipment and other direct costs per unit. Overhead applies to direct costs and profit applies to the resulting sum. A direct edit of the library price clears that calculation.
- Review the work description, unit and contractual deductions. Markup is a project-wide percentage of the subtotal. Tax applies after markup. Avoid including the same overhead twice. Changing the currency never converts the amounts.
- Export a two-sheet Excel workbook with calculated item amounts and totals, CSV line items, marked PNG, or a printable BOQ. For PDF, choose Save as PDF in the print dialog. The Excel quantities are snapshots. Save JSON to continue measuring later.

### Calculation rules

The scale is the real length in metres divided by the two-point pixel distance. Length sums successive segments. Area uses the absolute polygon area. Volume multiplies area by group depth. Deductions have a negative sign. New dimensional takeoffs keep the unrounded geometry, with up to 15 significant digits for quantities. Older saved groups keep their original three-decimal billing convention until edited. Calculator item 10 rounds the combined bar weight to two decimals using diameter² ÷ 162 kg/m. Steel plate examples assume 7,850 kg/m³. Amounts, markup and tax are rounded to two decimals. Drawing badges and the left list show rounded previews. Use Properties or Workbook for the billable quantity.

## Scope and limits

- This release is a single-user local tool. It has no cloud account, multiuser sync, external pricing feed or automatic drawing reconciliation. Use one browser tab per project. Local project data is unencrypted.
- The source PDF is stored once per import and re-rendered for the visible region when the camera settles. DXF uses a separate vector underlay. Images use their original pixels. Old backups with raster-only sheets need the original source reimported for high-detail PDF rendering. Previously copied traces have no link to recover. Keep prior backups before migrating. The separate trace layer supports common 2D commands. DXF input covers basic ASCII lines, straight polylines, circles and arcs. Curves use straight segments. DWG requires prior conversion to DXF or PDF. Blocks, text, hatches and curved polylines may be omitted. PDF extraction skips some clipped, very short or complex paths and limits the point count. Scan detection can miss edges or include text and dimensions. Review every trace before use.
- For Revit, export an IFC model with base quantities, or a CSV or tab-separated schedule with a single header row. Remove headers within the data, duplicates and totals. Use plain numbers, with a period for the decimal mark and no thousands separators.
- IFC viewing requires WebGL 2. The viewer reads STEP files up to 40 MB. Large or complex models can take time or exhaust memory. Import reads explicit IFC element quantity records for recognised SI length, area, volume, weight and count measures. It groups records by quantity set and property, skipping unsupported units and per-property unit overrides. It does not infer quantities from geometry, apply relationships to multiply repeated types, filter by selected element, or maintain a link to the original model. Check source totals before pricing.
- JSON backups store the drawing images, trace paths, floors, calculations, groups, rates and revision summaries, including imported numbers. New backups include source PDFs. CSV files and IFC geometry stay outside the backup. Keep source files separately.
- Use trusted project files. Confirm prices and measurement rules with the project documents before submitting a quote.

## Developer guide

The working tree contains all runtime assets. No package install is needed for normal use. With Node.js 20 or later run the following commands from the root.

```sh
node --test tests/*.test.cjs
node scripts/bundle.cjs
```

The build writes **dist/YorkQS.html** with embedded styles, scripts and licences. Use the original source files for changes. Rebuild after edits.

The optional browser tests require Python, Playwright and Chromium. The workflow test uses PyMuPDF to generate PDF and scan fixtures. Either install Playwright's Chromium or set the YORK_CHROME environment variable to an installed Chromium executable. The test uses a fresh profile and temporary downloads.

```sh
python -m pip install playwright pymupdf
python -m playwright install chromium
python tests/smoke.py
python tests/smoke.py dist/YorkQS.html
python tests/workflow.py
python tests/workflow.py dist/YorkQS.html
python tests/advanced.py
python tests/advanced.py dist/YorkQS.html
```

| Source | Responsibility |
| --- | --- |
| src/calculator.js, src/quantities.js, src/measure.css | Floor controls, 50 calculators, examples and workbook filters |
| src/geometry.js, src/trace.js, src/trace.css | Editable paths, tracing, CAD commands and DXF export |
| src/scale.js, src/units.js, src/display.js | Calibration, verification, conversion and imperial formatting |
| src/estimate.js, src/takeoff.js | Item methods, safe arithmetic, live links, openings and BOQ detail |
| src/quality.js, src/detect.js, src/detail.css | PDF detail rendering, DXF linework, match review and layouts |
| src/core.js | Geometry, pricing, validation, revision differences and sample data |
| src/drawing.js, src/plan.js | SVG drawing tools, calibration and original practice plans |
| src/workbook.js, src/review.js | BOQ editing, rates, imports, overlays and revision comparisons |
| src/files.js, src/model.js | PDF, delimited files, Excel, DXF, IFC and model viewing |
| src/ui.js, src/app.js, src/app.css | Local storage, history, controls, forms and layout |
| scripts/ifc-sample.cjs | Regenerates the IFC exercise |
| vendor | Local third-party modules, icon data and licence texts |

For dependency maintenance only, install three@0.179.1, web-ifc@0.0.72, dxf-parser@1.1.2 and esbuild@0.25.10 into a separate directory. Set YORK_MODULES to that directory's node_modules and run `node scripts/pack-model.cjs`. Keep licence files in sync. See NOTICE.md for third-party attributions.
