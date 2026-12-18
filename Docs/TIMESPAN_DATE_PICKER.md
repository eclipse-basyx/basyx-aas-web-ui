<!-- SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors -->
<!-- SPDX-License-Identifier: MIT -->

# Timespan date-time picker

In the editable Operation view, a Timespan Range with xs:dateTime and the
`https://admin-shell.io/idta/TimeSeries/Timespan/1/1` semantic ID receives an
on-demand Vuetify calendar, quick ranges, 24-hour controls through milliseconds,
and a fixed UTC-offset selector. Complete valid selections update local min/max;
**Execute** remains an explicit action. Both the picker's **Clear range** button
and the Operation **Clear** button above the outputs persist an explicit empty draft so
refreshing or Auto Sync keeps the argument blank and Execute disabled. Pressing
**Escape** rolls back to the exact original argument strings (preserving offsets
and sub-millisecond precision). Opening does not rewrite initial argument values.

## Validity

Each Timespan argument has its own draft state keyed by argument identity and
definition fingerprint (so reordering, renaming, or changing definitions cannot
attach an older draft to the wrong argument). Shared strict calendar parsing
and UTC-normalized placeholder detection cover `Z`, fractional `Z`, and `+00:00`
placeholders (`0001-01-01T00:00:00Z` / `9999-12-31T23:59:59Z`) as well as
impossible calendar dates such as `2026-02-29`. Execute is blocked whenever any
argument is cleared, incomplete, invalid, reversed, or holds placeholder bounds.
Active partial edits and rollback snapshots survive Auto Sync refreshes of the
same Operation definition intact.

## UI and architecture

`ReadRecordsRangePicker.vue` owns the unified edit model (original strings,
visible draft texts, validation, applied bounds, and rollback);
`ReadRecordsRangeForm.vue`, `DateRangeCalendar.vue` (adapting Vuetify
`<v-date-picker multiple="range">`), `RangeTimeRow.vue`, and
`RangeTimeControl.vue` (using Vuetify `<v-autocomplete>`) render the inputs.
Compact outlined `<v-text-field>` date inputs stay top-aligned when inline
errors appear, and clicking the first calendar day shows a neutral prompt until
the second day is chosen. Reversed calendar clicks order both dates before
applying start-of-day / end-of-day defaults so either click order produces the
same full-day bounds; typed reversed dates show a range error and block Execute
instead of silently swapping. Each picker's heading and region name use the
argument's display name. Time values change only through typing, the option
list, or the keyboard; scrolling never changes them. `OperationInputStore.ts`
keeps session-only drafts per argument and shares them with detail views. No
Submodel PUT is performed by choosing a range.

The read-only Operation view and the Range detail view show the original bounds
unchanged (including seconds, fractions, and offsets), or "No timespan
selected". In `Range.vue`, the editing instruction appears only for editable
direct Timespan inputs when editing is enabled — pointing AAS Viewer users to
AAS Editor and omitting the instruction for outputs, standalone Ranges, or
`ALLOW_EDITING=false` runtimes.

All colors derive dynamically from the active theme / corporate design primary
color with WCAG AA contrast (≥ 4.5:1) in shipped light and dark palettes as
well as custom primaries. The **Quick range** and **Fixed UTC offset** selectors stay
visible. Time rows stack when the panel cannot fit both side by side.
Choose **Select dates** in the header to open the calendar. It closes after
the second date and moves focus to the end hour.

## Limitations

- Timespan Range only; no grouping/conversion of legacy StartTime/EndTime Properties.
- Fixed offsets, not IANA zones or historical/future DST calculations.
- Changed values use milliseconds; no general leap-second/sub-millisecond editor.
- No semantic handling of TAI or relative numeric times/durations.
- Session-only drafts are lost on browser reload by design.
- English UI/parser; a complete localization and accessibility audit is not claimed.
- Time-series chart integration with ReadRecords is not part of this change.
