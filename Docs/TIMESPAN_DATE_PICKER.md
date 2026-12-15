<!-- SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors -->
<!-- SPDX-License-Identifier: MIT -->

# Timespan date-time picker

In the editable Operation view, a Timespan Range with xs:dateTime and the
`https://admin-shell.io/idta/TimeSeries/Timespan/1/1` semantic ID receives an
inline calendar, quick ranges, 24-hour controls through milliseconds, and a
fixed UTC-offset selector. Complete valid selections update local min/max;
**Execute** remains an explicit action. Clear resets the draft, not the last
applied parent bounds. Escape rolls back the edit-session snapshot. Opening
does not rewrite initial argument values.

## Validity

Each Timespan argument has its own draft state. Execute is blocked while any
argument is incomplete or holds placeholder bounds (`0001-01-01T00:00:00Z` /
`9999-12-31T23:59:59Z`, with or without fractions). Draft bounds and validity
are stored together for the session, so refreshing the same Operation keeps a
cleared range blank and blocked instead of restoring older executable bounds.

## UI and architecture

`ReadRecordsRangePicker.vue` owns selection state; `ReadRecordsRangeForm.vue`,
`DateRangeCalendar.vue`, `RangeTimeRow.vue`, and `RangeTimeControl.vue` render
the inputs. Each picker's heading and region name use the argument's display
name. Time values change only through typing, the option list, or the
keyboard; scrolling never changes them. `OperationInputStore.ts` keeps
session-only drafts per argument and shares them with detail views. No Submodel
PUT is performed by choosing a range.

The read-only Operation view and the Range detail view show the original bounds
unchanged (including seconds, fractions, and offsets), or "No timespan
selected". The Range view names its owning Operation; standalone Ranges have no
Operation instruction.

Colors derive from the active theme. The accent mixes the theme primary with
the on-surface color and uses surface-colored text, so text reaches WCAG AA
contrast in the shipped light and dark palettes and with custom primaries.
Preset buttons retain 44px height; time controls stack under the calendar when
their container is narrow.

## Limitations

- Timespan Range only; no grouping/conversion of legacy StartTime/EndTime Properties.
- Fixed offsets, not IANA zones or historical/future DST calculations.
- Changed values use milliseconds; no general leap-second/sub-millisecond editor.
- No semantic handling of TAI or relative numeric times/durations.
- Session-only drafts are lost on browser reload by design.
- English UI/parser; a complete localization and accessibility audit is not claimed.
- Time-series chart integration with ReadRecords is not part of this change.
