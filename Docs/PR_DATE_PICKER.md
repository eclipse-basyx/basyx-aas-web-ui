<!-- SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors -->
<!-- SPDX-License-Identifier: MIT -->

# Add a theme-aware date-time picker for Timespan operation arguments

## Summary

Edit Timespan Range inputs using an on-demand Vuetify calendar, quick ranges,
24-hour Vuetify autocomplete time controls through milliseconds, and a fixed
UTC-offset selector.

- Valid selections update local invocation min/max automatically; Execute is explicit.
- Shared strict calendar validation and UTC-normalized placeholder detection
  (`Z`, fractional `Z`, `+00:00`) block Execute on incomplete, invalid,
  reversed, cleared, or placeholder bounds (including impossible dates such as
  `2026-02-29`).
- Both picker **Clear range** and Operation **Clear** above the outputs persist an explicit
  empty draft across Auto Sync / refreshes; active partial edits and exact
  byte-for-byte **Escape** rollback snapshots (preserving original offsets and
  sub-millisecond precision) also survive refreshes of the same definition.
- Drafts are keyed by argument identity and definition fingerprint so reordered,
  renamed, or changed definitions never inherit another argument's draft.
- Reversed calendar clicks order dates before applying start/end-of-day defaults
  so either click order produces identical full-day bounds; typed reversed dates
  show a visible range error and block Execute instead of silently swapping.
- Built on Vuetify components (`v-date-picker multiple="range"`,
  `v-autocomplete`, compact outlined `v-text-field`, `v-select`) inside a BaSyx
  `bg-cardHeader` card. **Select dates** opens the calendar. The time fields
  stack when the panel is too narrow to show both times on one line.
- Colors derive dynamically from the active theme / corporate design primary
  with WCAG AA contrast (≥ 4.5:1) in shipped light and dark palettes and custom
  primaries.
- Read-only Operation and Range views show the original bounds unchanged, or
  "No timespan selected"; the Range editing instruction is context-aware
  (editable direct inputs only, directing AAS Viewer users to AAS Editor and
  omitted for outputs or `ALLOW_EDITING=false` runtimes).
- Opening the editor does not rewrite initial argument values or stored Submodels.

## Implementation

Operation.vue maps picker events to each Timespan Range argument and keeps one
session-only draft (including mode, in-progress edit state, rollback strings,
and definition fingerprint) per argument in `OperationInputStore.ts`.
`ReadRecordsRangePicker.vue` owns the unified edit model, composed with
`ReadRecordsRangeForm.vue`, `DateRangeCalendar.vue` (`v-date-picker`),
`RangeTimeRow.vue`, and `RangeTimeControl.vue` (`v-autocomplete`), backed by
shared parsing, preset, and theme-contrast utilities (`fixedOffsetRange.ts`,
`timespan.ts`). See [feature documentation](TIMESPAN_DATE_PICKER.md).

## Scope and limitations

- Timespan Range<xs:dateTime> with the Timespan semantic ID only. No legacy
  StartTime/EndTime grouping or conversion.
- Fixed offsets, not named IANA zones or historical/future DST rules.
- Changed values use millisecond precision; no leap-second, TAI, or relative
  numeric-time editor. Definition bounds are initial values, not constraints.
- The earlier chart ReadRecords client and the wheel-based child-view picker
  were removed from this PR; chart integration can follow separately.
- English UI/parser; a complete accessibility/localization audit is not claimed.

## Validation

- Round-2 review update: lint, 3,232 whole-branch tests across 292 files
  (17 skipped), typecheck, production build, and REUSE (1,331 / 1,331) passed.
- Regression tests cover all 15 round-2 review items: normalized `Z` /
  fractional `Z` / `+00:00` placeholders, picker + Operation Clear persistence,
  argument reordering/renaming/definition changes, reversed calendar clicks,
  typed reversed-date blocking, Auto Sync survival of partial edits, exact
  Escape rollback of sub-millisecond/offset strings, strict invalid calendar
  dates (`2026-02-29`), Vuetify `v-autocomplete` keyboard time selection
  (Enter, Tab, auto-advance, ArrowDown), top-aligned outlined date fields with
  neutral first-click hint, live summary transitions, shipped light/dark and
  custom-primary WCAG AA contrast, compact `Quick range` selection, readable time
  fields at panel widths from 320 to 960 px, Vuetify `v-date-picker multiple="range"`, and context-aware
  `Range.vue` instructions across Editor / Viewer / Output / `ALLOW_EDITING=false`.
- Browser tests (production Docker builds on isolated ports, backend API
  interception only): 3/3 passed in editing-enabled runtime and 1/1 passed in
  separate `ALLOW_EDITING=false` runtime, plus manual browser verification in
  light and dark themes.
- [x] Screenshot supplied: range picker with quick ranges, times, and offset.
- [x] Automated Eclipse ECA checks pass for all authors, including Erik Eicke.

Favorites, Result Table, Spatial Layout, and deployment configuration are excluded.

## Screenshot

ReadRecords in the AAS Editor. The calendar icon opens the date selector.

![Timespan range picker](Figs/DatePicker/range-picker.png)
