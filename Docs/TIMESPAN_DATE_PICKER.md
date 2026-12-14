<!-- SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors -->
<!-- SPDX-License-Identifier: MIT -->

# Timespan date-time picker

In the editable Operation view, a Timespan Range with xs:dateTime and the
`https://admin-shell.io/idta/TimeSeries/Timespan/1/1` semantic ID receives an
inline calendar, quick ranges, 24-hour controls through milliseconds, and a
fixed UTC-offset selector. Complete valid selections update local min/max;
**Execute** remains an explicit action. Invalid/incomplete drafts block it.
Clear resets the draft, not the last applied parent bounds. Escape rolls back
the edit-session snapshot. Opening does not rewrite initial argument values.

## UI and architecture

The read-only Operation view shows a summary without picker editing actions.
`ReadRecordsRangePicker.vue` owns selection state; `ReadRecordsRangeForm.vue`,
`DateRangeCalendar.vue`, `RangeTimeRow.vue`, and `RangeTimeControl.vue` render
the inputs. Utilities handle parsing, presets, and fixed-offset conversion.
`OperationInputStore.ts` shares session-only argument selections with detail
views. No Submodel PUT is performed by choosing a range.

Theme tokens supply colors and contrast. Preset buttons retain 44px height;
time controls stack under the calendar when their container is narrow.
The optional chart path delegates invocation to `ReadRecordsClient.ts` and
submits Timespan plus Fields, converting half-open chart bounds to inclusive max.

## Limitations

- Timespan Range only; no grouping/conversion of legacy StartTime/EndTime Properties.
- Fixed offsets, not IANA zones or historical/future DST calculations.
- Changed values use milliseconds; no general leap-second/sub-millisecond editor.
- No semantic handling of TAI or relative numeric times/durations.
- The chart parser expects JSON-encoded records with time and numeric metrics,
  not every typed AAS collection result format.
- English UI/parser; complete localization and accessibility acceptance pending.
- Multiple-range edit-state behavior and the reported Execute lockout need review.

## Validation

The synchronized candidate passed lint, tests, typecheck, and production build;
the compliance changes were also checked with the full suite. Client/component
regressions cover payload shape, malformed results, viewer gating, and selection.
Edit-mode/ALLOW_EDITING browser acceptance remains pending. Mocked requests do
not establish compatibility with every production backend.
