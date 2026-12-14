<!-- SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors -->
<!-- SPDX-License-Identifier: MIT -->

# Add metadata-driven read-only operation result tables

## Summary

Render scalar record collections as one row per record instead of flattening
each metric into a separate element row. Add search, multiple AND-combined
filters, sorting, column selection, local pagination/counts, and CSV export.

- Metadata.Record defines column order/types, including absent measurements.
- Missing values display as an em dash and export as empty cells.
- Undeclared fields remain visible and are explicitly marked.
- Sparse records remain independent; no interpolation, aggregation, or filling.
- Unsafe/nested structures retain the generic element/value/type fallback.

## Implementation

A result renderer selects the scalar table or generic fallback. Pure utilities
perform transformation, comparisons, filtering, and CSV serialization. A metadata
composable resolves schema and Concept Description units. An in-memory Pinia
store supports output-node navigation without modifying stored Submodels.
See [feature documentation](OPERATION_RESULT_TABLE.md).

## Scope and limitations

- Exact idShort matching, not semantic alias resolution.
- Date-time comparisons use Date.parse and lose sub-millisecond precision;
  display/export retain the original timestamp strings. Full time-scale and
  measurement-qualifier interpretation is not implemented.
- Whole responses/exports are processed in browser memory, not streamed.
- Results disappear on reload; no durable result history.
- CSV text includes necessary quoting and spreadsheet-formula protection.
- Real-system generic-fallback and disabled-Execute reports remain unresolved;
  mocked/local tests do not establish universal backend compatibility.
- Branch includes a delegated-operation demo and CI checks; their inclusion
  should be reviewed with maintainers.

## Validation

- Frozen-lockfile installation, lint, 3,178 whole-branch tests (17 skipped), typecheck, and
  production build passed on the upstream-synchronized candidate.
- Tests cover sparse/schema-only fields, 8,094 records, integer precision,
  CSV safety, metadata failures, and transient result boundaries.
- Standalone branch Vite browser acceptance passed (two tests): sorting,
  pagination/counts, search, filtering, column selection, CSV downloads,
  transient tree navigation/reload behavior, and sparse/schema-only values.
  Operation/schema responses are mocked; navigation uses the local example
  backend. This does not resolve reported deployed-system behavior.
- [ ] Narrow-panel browser acceptance.
- [ ] Investigate/reproduce the reported real-system cases.
- `reuse lint` and eight delegated-operation demo tests passed; standalone browser
  checks were rerun after merging upstream `242c6b90`.
- [x] Screenshots supplied: table, filters, columns, and export options.
- [ ] Automated Eclipse ECA check passes.

Date Picker, Favorites, Spatial Layout, and deployment configuration are excluded.

## Screenshots

User-supplied staging screenshots illustrate the feature, not final-commit validation.

![Record results](Figs/ResultTable/Result.png)
![Record filters](Figs/ResultTable/Filter.png)
![Visible columns](Figs/ResultTable/Columns.png)
![CSV export](Figs/ResultTable/Export.png)
