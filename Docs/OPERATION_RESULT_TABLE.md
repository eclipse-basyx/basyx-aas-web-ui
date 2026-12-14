<!-- SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors -->
<!-- SPDX-License-Identifier: MIT -->

# Read-only operation result tables

Eligible collections of scalar record Properties are displayed as one row per
record. Search, AND-combined column filters, sorting, visible-column selection,
local pagination, counts, and CSV export help inspect the complete response.

## Schema and values

Usable `Metadata.Record` defines column order, labels, and types; Concept
Descriptions supply units. Missing measurements display as an em dash and export
as empty cells. Metadata example values never become measurements. Additional
returned fields are appended and marked undeclared. Without usable metadata,
columns use the union of returned fields. Unsafe/nested structures use the generic
element/value/type renderer instead.

## Architecture and persistence

`OperationResultValue.vue` selects the renderer. `OperationResultUtils.ts` pivots
records; `OperationRecordMetadata.ts` loads schema and units.
`OperationRecordsTable.vue`, `RecordFilterMenu.vue`, and `RecordExportMenu.vue`
provide controls. `RecordTableUtils.ts` implements comparison/filtering/CSV.
`OperationResultStore.ts` retains transient results across navigation in memory,
invalidating them on infrastructure/definition changes. Results are never
repository updates and disappear on browser reload.

## Limitations

- Exact idShort matching: `time` and `Time00` are not aliases.
- Datatype-driven time comparisons, not full UTC/TAI/relative-time semantics.
  Date.parse comparisons lose sub-millisecond precision; display/CSV retain strings.
- Full responses and exports are processed in browser memory, not streamed.
- Generic fallback does not offer the scalar table's complete toolbar.
- The reported real-system fallback and disabled-Execute cases remain unresolved.
- CSV escapes quotes and protects spreadsheet formulas; unsafe text may receive
  a protective apostrophe rather than being exported byte-for-byte.

## Validation

The upstream-synchronized candidate passed lint, 2,486 whole-branch tests,
typecheck, and production build. Tests include sparse/schema-only columns,
8,094 records, large integers, CSV, and transient navigation boundaries.
Standalone browser acceptance and investigation of the reported system cases
remain pending. Test totals are not feature coverage or performance guarantees.
