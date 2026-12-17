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
If a returned type or semantic ID differs from metadata, the returned field
governs parsing and label (table and CSV header) and units are not inferred.
References are compared structurally while preserving `keys` array order.
Colliding display names append `(idShort)` across table headers, Columns,
Filter, and CSV. Time filters validate calendar components strictly; `xs:decimal`
values are compared without floating-point rounding. Metadata example values
never become measurements. Additional returned fields are appended and marked
undeclared. Without usable metadata, columns use the union of returned fields.
Unsafe/nested structures use the generic element/value/type renderer instead.

## Architecture and persistence

`OperationResultValue.vue` selects the renderer only for output/inoutput
arguments actually returned by an invocation (definitions and omitted arguments
render as compact summaries). `OperationResultUtils.ts` pivots records;
`OperationRecordMetadata.ts` loads schema and units.
`OperationRecordsTable.vue`, `RecordFilterMenu.vue`, and `RecordExportMenu.vue`
provide controls with compact narrow-panel grouping, scrollable filter
conditions, and filtered-records export defaults when search or filters are
active. `RecordTableUtils.ts` implements comparison/filtering/CSV.
`OperationResultStore.ts` retains transient results across navigation in memory
and invalidates snapshots, displayed results, and pending invocations on Clear,
logout, or in-place account/session changes. Returned collection children are
resolved by unique `idShort`, list items by index; missing or ambiguous matches
show no result. Operation-owned tree nodes carry a fingerprint of their owning
Operation (computed once per Operation), so the Operation and output-node views
both hide a result after any definition change. Results are never repository
updates and disappear on browser reload.

## Demo operation

`examples/TimeSeriesData` provides a delegated `ReadRecords` Operation with the
standard `Timespan` Range input and a typed `Records` collection output. It uses
the same input contract as the Timespan picker contribution. `rpm`, `pressure`,
and `vibration` use distinct metric-specific references so they do not inherit
Temperature's `°C` unit.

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

The round-2 review candidate passed lint, whole-branch unit tests, typecheck,
production build, REUSE, and nine demo-service tests. Regression tests cover
semantic conflicts in table and CSV headers, structural reference comparison,
definition vs. omitted vs. empty returned results, Clear cancelling pending
invocations, in-place session/account invalidation, Record filter/sort across
late metadata, colliding display names, strict calendar date validation, exact
`xs:decimal` comparison, and single owner-fingerprint computation. Five
Playwright browser tests pass against a production Docker build of this branch,
including 566 px and 328 px toolbars, two filter conditions with a validation
error at 1366 × 768, dark-mode menu controls, filtered-records export defaults,
and Clear during a slow invocation. Reported deployed-system cases remain
unresolved. Test totals are not feature coverage or performance guarantees.
