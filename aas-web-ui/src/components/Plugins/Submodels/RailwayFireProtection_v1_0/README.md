<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

# Railway Fire Protection visualization

Submodel plugin for [IDTA 02102 *Fire Protection on Railway Vehicles* v1.0](https://github.com/admin-shell-io/submodel-templates/tree/main/published/Fire%20Protection%20on%20Railway%20Vehicles/1/0).
It shows the fire protection data of a railway component: which requirement sets the product meets, at which hazard level, and the test reports that prove it.

The entry component is [`RailwayFireProtection_v1_0.vue`](../RailwayFireProtection_v1_0.vue), one level up. Like every plugin in `Plugins/Submodels`, it is registered in `main.ts` through its `semanticId` and shown in the visualization panel for every submodel whose semanticId matches:

```text
https://admin-shell.io/idta/cds/RailwayFireProtection/1
```

## What it shows

1. **Product and material summary**
   - Product designation, manufacturer, order code and article number.
   - Material name and manufacturer, and the tested material combination.
   - `MaterialCharacteristics` (an index from 0 to 100) as a read-only slider, as a range when min and max differ.
   - Total and combustible mass per unit, with a donut chart of the combustible share. The masses are `xs:float`, so `12.324`, `.5`, `+1.5` and `1.0E-4` are read. `xs:float` has no decimal comma, so `1,543` isn't a number: it could mean 1.543 or 1543. The chart is left out when a mass is missing or isn't a number, and replaced by a note when the combustible mass exceeds the total.
2. **Requirement sets**, one tile each
   - Named by the requirement set code in the `Requirement` value (e.g. `R22`), otherwise by its idShort or `Set N`.
   - Sorted naturally by name (R1, R2, … R10), whatever the order in the submodel.
   - Hazard level as a badge and colored top border, plus a three-segment meter for HL1–HL3.
   - The first three tests of the linked reports (procedure and result), then `+ N more tests`.
   - The number of reports, with a warning icon when a report reference had to be repaired or couldn't be resolved.
   - Filter chips above the tiles, one per hazard level that occurs, with its count.
3. **Details dialog**, opened by clicking a tile
   - The full requirement text and the hazard level, with the original value when it differs from the standard label.
   - One card per linked report: report document (preview for PDFs and images, decided by the file's `contentType` only, and download), comment, a table of all tests (procedure, result, date, report number) and the laboratory (name, accreditation, author, address, email, phone, website).
   - A note on each report whose reference was repaired, and a warning with the key chain for each reference that couldn't be resolved. External references are shown as links.
   - The dialog zooms out of its tile and back into it when closed (Vuetify's dialog transition). Users who prefer reduced motion get a fade. On phones the dialog is fullscreen.
4. **FCIL download**, in the header of the requirement sets card
   - Fills the UNIFE *Fire Certificate Inventory List* template with the submodel data and downloads it as an Excel file. See [FCIL export](#fcil-export).

## Hazard levels

The values of `HazardLevel` are defined in IDTA 02102, Table 6. The plugin reads the `valueId` first. Without a matching `valueId`, the value text must be one of the six values of Table 6, ignoring case, surrounding quotes and runs of whitespace. Any other text is `unknown`, also if it mentions a level, such as `Hazard Level 3 not reached` or `HL3`: the FCIL export writes it to *Comments / Remarks*, not to *Hazard Level Met*.

| Code | Meaning | Color |
| --- | --- | --- |
| `HL1`–`HL3` | Compliant: Hazard Level 1–3 | success |
| `AFNR` | Approved Functional Necessity Report | info |
| `MTR` | Missing Test Results | warning |
| `NC` | Not Compliant | error |
| `unknown` | No value or an unrecognized value | subtitleText |

The filter chips show the levels in this order: HL3, HL2, HL1, AFNR, MTR, NC, unknown.

## Submodel structure read by the parser

[`parseRailwayFireProtection`](utils/parseRailwayFireProtection.ts) turns the submodel into the plain data model in [`types/index.ts`](types/index.ts). The components only render that model and never touch the submodel themselves.

```text
RailwayFireProtection
├── ManufacturerInformation
│   └── ManufacturerName, ManufacturerProductDesignation,
│       OrderCodeOfManufacturer, ProductArticleNumberOfManufacturer
├── Material
│   ├── MaterialName, MaterialManufacturer, TestedMaterialCombinationDescription
│   ├── MaterialCharacteristics            (Range, 0–100)
│   └── Masses
│       └── TotalMassPerUnit, CombustibleMassPerUnit, Unit
└── FireProtectionCertificates
    ├── RequirementsSets[]
    │   ├── Requirement
    │   ├── HazardLevel                     (value + valueId)
    │   └── ReportReferences[]              (ReferenceElements)
    └── Reports[]
        ├── ReportFile, ReportComment
        ├── Tests[]
        │   └── TestProcedure, TestResult, TestDate, TestComment, TestReportNumber
        └── LabInformation
            ├── LabName, LabAccreditation, ReportAuthor
            └── LabAddress                  (Contact Information 1.0)
```

Multi-language values are shown in English, otherwise in the first language available.

### Tolerance for flawed submodels

The official IDTA 02102 example has a few flaws, so the parser is lenient:

- **Lookup by idShort first.** A child is found by its idShort (a numeric suffix such as `Report01` is accepted), and only then by its semanticId (`…/<name>`, optionally followed by version and revision). The example gives some elements the wrong semanticId, e.g. `LabInformation` has the one of `ReportComment`. The lookup is [`child`](../shared/submodelElements.ts), shared with the Models3D plugin.
- **Quoted values.** One pair of surrounding quotes is removed, since the example stores some strings with literal quotes (`"Compliant: Hazard Level 3"`). Only a pair counts (`"…"`, `'…'`, `“…”`, `‘…’`, `„…“`, `‚…‘`, `«…»`, `»…«`), and only if the text inside contains neither of its quotes, so `"Flex" hose 3/4"` and `"Ds max" 74,0 "pass"` stay as they are.
- **Broken report references.** Each `ReportReference` is resolved by [`resolveReportLink`](utils/parseRailwayFireProtection.ts) to one of four statuses:

  | Status | When |
  | --- | --- |
  | `resolved` | The key path leads to an entry of `Reports`, or to an element inside one (e.g. its `ReportFile`, also with a trailing `FragmentReference` key such as `page=3`, which AASd-127 allows after a `File` or `Blob`). Also used for an external reference that names the `ReportFile` of a report, as in the IDTA 02102 example `[GlobalReference, file://report.pdf]`: its value matches with or without `file://`, otherwise its file name (case ignored) if exactly one report has that name. Targets with another scheme, e.g. `https:`, match only by their full value. |
  | `repaired` | The key path is broken, but the report can be found from the key after `Reports` (otherwise the last key), either as a list index or as a report idShort. The example uses `FCIL` instead of `FireProtectionCertificates`, so its references end up here. |
  | `external` | An `ExternalReference` or a `GlobalReference` key that names no `ReportFile` of a report, e.g. a URL to a report document. |
  | `unresolved` | None of the above, or the reference names another submodel. The note says which key couldn't be followed. |

## FCIL export

The *Download FCIL* button fills the UNIFE [*Fire Certificate Inventory List* template](https://www.unife.org/activities/standards-and-regulation/firesafetylist/) (UNIFE Doc TGFS.06, revision 06, English). Rail suppliers use that Excel workbook to list their combustible materials and the test reports that prove their fire protection.

### The template is not part of this repository

UNIFE grants no licence for the template, and its [terms of use](https://www.unife.org/terms-of-use/) forbid copying and distributing its content; the workbook also contains the registered UNIFE logo. The plugin therefore doesn't ship it:

1. The first export opens a dialog that links to the UNIFE page. The user downloads the template there and selects it.
2. The selected file is checked: the *Cover Sheet* must name `TGFS.06` and `Revision: 06`. The cell layout differs between revisions and languages, so other files are rejected, including the German version. A file larger than 10 MB is rejected before it is read, and one whose entries declare more than 50 MB before it is unpacked, since the browser would allocate that much at once; the template has 0.6 MB, 2.5 MB unpacked.
3. The export runs in the browser. Only if it succeeds, or fails only because the requirement sets need more rows than the template has (see [Filled cells](#filled-cells)), is the template remembered in the browser's IndexedDB ([`templateStorage.ts`](utils/templateStorage.ts)), so later exports download directly. *Choose another FCIL template* replaces it. Where IndexedDB is unavailable, e.g. in a private window, the export still runs, a warning says that the template could not be remembered, and it is asked for again next time.

The template never leaves the user's browser.

### Filled cells

Only the template's input cells, which it marks in light yellow, are written. [`fcilExport.ts`](utils/fcilExport.ts) checks the fill of every cell before writing it and fails otherwise. The grey cells are the template's own lookups, e.g. the requirement set (AM) and the test reference numbers, and keep their formulas. Texts are written without the control characters XML 1.0 does not allow (tab and line breaks stay), which would make Excel report the file as corrupt, and a text longer than Excel's limit of 32,767 characters per cell, e.g. many remarks in CA, is cut and ends with `…`.

The sheet *FCIL* gets one row per requirement set, in the order of the tiles, starting in row 11. Each row has room for six test methods of six columns each (AN–AS for test method 1, AT–AY for 2, … BR–BW for 6). If the template knows the requirement set, each test goes to the slot whose test reference (looked up by the template) is its test method, as in the template's *Requirements* sheet: for R22, T01 in slot 1, T10.03 in 2 and T12 or T11.02 in 3, whatever the order of the tests in the submodel. If `Requirement` names no requirement set the template knows (e.g. `interior wall, HL3`) but the tests leave a single product category (AK), the slots of that category's requirement set are used, since the template shows its test references. Slots without a test stay empty. Tests without a slot, because their method is unknown or its slot is taken, continue in the next row, where the template shows no test references. If none of the tests has a slot, they fill the slots in order. A continuation row repeats the product and material names but leaves the masses (T–X) empty, because the template calculates the combustible mass per product (Y) in every row and would count it again. The template prepares rows 11 to 481, so at most 471 rows fit. If the requirement sets need more, the export writes nothing and says so instead of asking for another template.

| Cell | Content |
| --- | --- |
| *Cover Sheet* K27 (System / Product) | `ManufacturerProductDesignation` |
| *Cover Sheet* F36 (Company details) | `ManufacturerName` |
| N (Supplier part number) | `ProductArticleNumberOfManufacturer`, otherwise `OrderCodeOfManufacturer` |
| P (Part name) | `ManufacturerProductDesignation` |
| Q, R (Material and manufacturer name) | `MaterialName`, `MaterialManufacturer` |
| T, U and V, W (Mass and combustible mass per unit) | `TotalMassPerUnit` and `CombustibleMassPerUnit` as numbers, each with `Unit` if it is an entry of the template's list (kg, kg/m, kg/m², kg/m³; case ignored). Any other unit stays empty here, because the list allows no other value, and goes to CA. A mass that isn't an `xs:float` number, e.g. `1,543`, stays empty and goes to CA: as text, Excel would still use it to calculate Y, read by the locale (1543 in English, 1.543 in German). Without V, the template counts the total mass as combustible. Not in continuation rows |
| X (Quantity per product) | `1` if `Unit` is `kg`: the submodel describes one product, so the template's combustible mass per product (Y) equals the combustible mass per unit. Masses in kg/m, kg/m² or kg/m³ need the product's length, area or volume, which the submodel does not contain: X stays empty and CA says so. Not in continuation rows |
| AJ (Material tested) | `TestedMaterialCombinationDescription` |
| AK (Product category) | Only if the test methods of the procedures leave exactly one, see below |
| AP–AS per test method (result, laboratory, report number, date) | `TestResult`, `LabName` of the report, `TestReportNumber` (otherwise the report's numbers), `TestDate` as dd/mm/yyyy, in the slot of the test's method |
| BY (Hazard Level Met) | `HazardLevel`, as the IDTA 02102 label; these are also the entries of the template's list. An unknown value stays empty here, because the list allows no other value, and goes to CA |
| CA (Comments / Remarks) | The requirement set, the test procedures by test method, the product category candidates or why there are none, an unknown `HazardLevel` as stored, `MaterialCharacteristics`, a mass that isn't an `xs:float` number, a `Unit` that isn't in the template's list, a missing quantity per product, `ReportComment`, links to external reports, the note of each repaired report reference and each report reference that could not be resolved, with its keys and why |

Also cleared: the sample product categories the template ships in AK, and the vehicle's hazard level in O6, which the customer chooses. S (Material characteristics) stays empty: it asks for the thickness or diameter in the final product in mm, but IDTA 02102 defines `MaterialCharacteristics` as a normalized index from 0 to 100, so that goes to CA.

The workbook is edited in its XML ([`xlsxTemplate.ts`](utils/xlsxTemplate.ts)), so formatting, lists, images and the other sheets stay as UNIFE made them. Excel recalculates all formulas on opening.

### Product category (column AK)

The template looks up the requirement set (AM) and the test methods from the product category, so [`fcilClassification.ts`](utils/fcilClassification.ts) works backwards from the tests:

1. **Test procedure → test method.** A code in the procedure counts (the official example writes `DIN EN ISO 5659-2; T10.03`). A procedure without one, e.g. `EN ISO 9239-1`, stands for the methods of its test standard, by the number of the standard (EN ISO 9239-1 → T04, EN ISO 5659-2 → T10.01–T10.04). Editions are ignored. NF X70-100, named for T12 in older test reports, is read as T12, UL 94 as T17.
2. **Test methods → requirement sets.** A requirement set fits if, at the row's hazard level, every method it requires has a test and every test belongs to it. Methods in parentheses or without a limit (`CITG: -`) are optional; `T02/T04` accepts either. These rules come from the template's *Requirements* sheet. For R22 and R23, the requirement in the third slot accepts CITG or CITnlp, but the test reference names only T12 (CITnlp). T11.02, the CITG test the template pairs with T10.03 elsewhere (e.g. R10), is accepted there too; the official example tests R22 with it. If the template knows the requirement set named in `Requirement` (e.g. `R10`), only that one is kept.
3. **Requirement sets → product categories**, from the template's sheet of product categories. The names are written exactly as in the template's list.

If exactly one product category is left, it goes into AK and the template fills the grey columns. Otherwise the candidates are listed in CA; if no test procedure names a test method or a test standard of one, CA says so. Often more than one is left: R10 at HL3 with T04, T10.03 and T11.02 leaves IN1C and IN15, R24 at HL1 with T01 leaves EL9 (R24) and *Grouping Rule 2*, R26 at HL2 with T17 leaves EL9 (R26) and EL10. The tests alone can't decide these; the product type and where it sits in the vehicle do.

Limitations:

- The test results aren't compared with the required values.
- The template has a single hazard level (O6) for all its lookups. Left empty, the lookups use the HL3 requirements, even in rows with another hazard level.

## Files

```text
RailwayFireProtection_v1_0.vue          Entry: loading, filter, tile grid, dialog
RailwayFireProtection_v1_0/
├── components/
│   ├── RailwayFireProtectionSummary.vue        Product and material cards
│   ├── RailwayFireProtectionMassChart.vue      Donut chart of the combustible share
│   ├── RailwayFireProtectionTile.vue           One requirement set tile
│   ├── RailwayFireProtectionDetails.vue        Dialog content of a requirement set
│   ├── RailwayFireProtectionHazardBadge.vue    Hazard level badge of the tile and the dialog
│   ├── RailwayFireProtectionReport.vue         One report with file, tests and laboratory
│   ├── RailwayFireProtectionFcilDownload.vue   FCIL download button
│   └── RailwayFireProtectionFcilTemplateDialog.vue  Asks for the FCIL template
├── types/index.ts                      Data model produced by the parser
└── utils/
    ├── parseRailwayFireProtection.ts   Submodel → data model, report reference resolution
    ├── hazardLevel.ts                  Hazard level parsing and display metadata
    ├── presentation.ts                 Sorting, filtering, counting and label helpers
    ├── text.ts                         Quote stripping
    ├── fcilExport.ts                   Data model → FCIL rows, fills the template
    ├── fcilClassification.ts           Product category from the tests
    ├── xlsxTemplate.ts                 Writes cells into an XLSX file's XML
    └── templateStorage.ts              Remembers the FCIL template in the browser
```

`fcilExport.ts` and the ZIP library `fflate` are loaded only when the user downloads an FCIL.

The entry component takes the height of the visualization panel from [`useVisualizationPanelHeight`](../../../../composables/useVisualizationPanelHeight.ts), like `SubmodelElementVisualization.vue`.

`main.ts` loads every `.vue` file below `Plugins/Submodels`, but registers only components with a `semanticId`. The sub-components therefore must not declare one.

## Tests

```bash
pnpm test:run tests/components/Plugins/Submodels/RailwayFireProtection_v1_0
```

- [`RailwayFireProtection_v1_0.parser.test.ts`](../../../../../tests/components/Plugins/Submodels/RailwayFireProtection_v1_0.parser.test.ts): the parser, report reference resolution, hazard levels and presentation helpers.
- [`RailwayFireProtection_v1_0.test.ts`](../../../../../tests/components/Plugins/Submodels/RailwayFireProtection_v1_0.test.ts): the mounted plugin, from the empty state to opening the details of a tile.
- [`RailwayFireProtection_v1_0.report.test.ts`](../../../../../tests/components/Plugins/Submodels/RailwayFireProtection_v1_0.report.test.ts): the report card, whose preview depends on the content type only, not on the file name.
- [`RailwayFireProtection_v1_0.fcil.test.ts`](../../../../../tests/components/Plugins/Submodels/RailwayFireProtection_v1_0.fcil.test.ts): the FCIL export, from reading the template to the filled workbook.
- [`RailwayFireProtection_v1_0.fcilDownload.test.ts`](../../../../../tests/components/Plugins/Submodels/RailwayFireProtection_v1_0.fcilDownload.test.ts): the download button with the export and the template storage mocked: no stored template opens the dialog, an invalid template shows the error, a row limit error shows the snackbar, and unavailable storage shows a warning.

The first two use the submodel of the official IDTA 02102 example, kept as a local fixture under CC BY 4.0 (source and attribution in [`fixtures/README.md`](../../../../../tests/components/Plugins/Submodels/fixtures/README.md)). The FCIL tests download the UNIFE template from unife.org with [`tests/helpers/unifeTemplates.ts`](../../../../../tests/helpers/unifeTemplates.ts), because UNIFE's terms of use do not allow redistributing it. The download must match a pinned SHA-256; if UNIFE publishes a new file, check it and update `FCIL_TEMPLATE_SHA256`. The template is downloaded only with `FCIL_TEMPLATE_REQUIRED=1`, and the run fails if it is unavailable. The workflow [`fcil-template.yml`](../../../../../../.github/workflows/fcil-template.yml) sets it, on pull requests that touch this plugin, its tests or their helpers, weekly and on demand, so a moved or changed template is noticed there. Without it, the tests that need the template are skipped, locally and in the build, so that neither depends on unife.org. To run them locally, in `aas-web-ui`: `FCIL_TEMPLATE_REQUIRED=1 pnpm exec vitest run tests/components/Plugins/Submodels/RailwayFireProtection_v1_0.fcil.test.ts`. `fcilRows` is tested offline with an empty catalogue too: rows, test and continuation rows, masses, BY and the remarks; only the product categories, the test slots by test method and the template's own cells need the template. The cell writing itself (input cell check, shared formulas, row limit, calculation chain) is also tested offline, on a small workbook built by [`tests/helpers/xlsxWorkbook.ts`](../../../../../tests/helpers/xlsxWorkbook.ts) that has only the cells of the template the export reads and writes.
