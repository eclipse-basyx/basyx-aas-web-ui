<!-- SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors -->
<!-- SPDX-License-Identifier: MIT -->

# Read-only operation result tables

Eligible collections of scalar record Properties are displayed as one row per
record. Search, AND-combined column filters, sorting, visible-column selection,
local pagination, counts, and CSV export help inspect the complete response.

## Schema and values

Usable `Metadata.Record` defines column order, labels, and declared types;
Concept Descriptions supply units. Columns are keyed by field `idShort`, so late
or reordered metadata keeps filters, sorting, and selections on the same field.
Rows store only the fields present in each record. Absent measurements are
excluded from search, filtering, and sorting; they display as an em dash and
export as empty cells. Literal text such as `(no value)` remains ordinary data.
If a returned type differs from metadata, the returned type is used for parsing
and units are not inferred. Metadata example values never become measurements.
Additional returned fields are appended and marked undeclared. Without usable
metadata, columns use the union of returned fields. Unsafe/nested structures use
the generic element/value/type renderer instead.

## Architecture and persistence

`OperationResultValue.vue` selects the renderer. `OperationResultUtils.ts` pivots
records; `OperationRecordMetadata.ts` loads schema and units.
`OperationRecordsTable.vue`, `RecordFilterMenu.vue`, and `RecordExportMenu.vue`
provide controls. `RecordTableUtils.ts` implements comparison/filtering/CSV.
`OperationResultStore.ts` retains transient results across navigation in memory.
Returned collection children are resolved by unique `idShort`, list items by
index; missing or ambiguous matches show no result. Operation-owned tree nodes
carry a fingerprint of their owning Operation, so the Operation and output-node
views both hide a result after any definition change. Results are never
repository updates and disappear on browser reload.

## Demo operation

`examples/TimeSeriesData` provides a delegated `ReadRecords` Operation with the
standard `Timespan` Range input and a typed `Records` collection output. It uses
the same input contract as the Timespan picker contribution.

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

The review-update candidate passed lint, 3,187 whole-branch tests (17 skipped),
typecheck, production build, and nine demo-service tests. Regression tests cover
each review case: reordered children, late metadata, type mismatches, literal
missing-value text, stale owning Operations, sparse distinct metrics, shared
Concept Description lookups, narrow-panel pagination, and readable operators.
Three standalone browser tests run against mocked operation responses.
Reported deployed-system cases remain unresolved. Test totals are not feature
coverage or performance guarantees.
