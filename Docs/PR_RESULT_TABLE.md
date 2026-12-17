<!-- SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors -->
<!-- SPDX-License-Identifier: MIT -->

# Add metadata-driven read-only operation result tables

## Summary

Render scalar record collections as one row per record instead of flattening
each metric into a separate element row. Add search, multiple AND-combined
filters, sorting, column selection, local pagination/counts, and CSV export.

- Columns are keyed by field `idShort`; Metadata.Record defines order and declared
  types, but returned types always govern parsing.
- Absent values stay absent in rows; they display as an em dash and export as
  empty cells. Literal text such as `(no value)` is preserved.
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
- The delegated-operation demo uses the standard Timespan Range input and typed
  Records output; its inclusion and CI checks should be reviewed with maintainers.

## Validation

- Review round 2: lint, whole-branch tests, typecheck, production build, REUSE,
  and nine demo-service tests passed.
- Regression tests (verified failing before each fix) cover semantic conflicts in
  table and CSV headers, structural reference equality, definition vs. omitted
  vs. empty returned results, Clear cancelling delayed invocations, in-place
  session/account invalidation, `Record` filter/sort surviving late metadata,
  disambiguated display names, calendar date validation, exact `xs:decimal`
  comparison, and single owner-JSON computation.
- Five Playwright browser tests pass against a production Docker build of this
  branch, covering sorting, pagination in 320/328 px panels, search, filters
  with two conditions and a validation error at 1366 × 768, grouped toolbar
  actions at 566/328 px, dark-mode menu styling, filtered-records export
  defaults, transient output-node navigation, sparse records, and Clear during a
  slow invocation. Responses are mocked; this does not resolve reported
  deployed-system behavior.
- [ ] Investigate/reproduce the reported real-system cases.
- [x] Screenshots supplied: table, filters, columns, and export options.
- [x] Automated Eclipse ECA check passes.

Date Picker, Favorites, Spatial Layout, and deployment configuration are excluded.

## Screenshots

User-supplied staging screenshots illustrate the feature, not final-commit validation.

![Record results](Figs/ResultTable/Result.png)
![Record filters](Figs/ResultTable/Filter.png)
![Visible columns](Figs/ResultTable/Columns.png)
![CSV export](Figs/ResultTable/Export.png)
