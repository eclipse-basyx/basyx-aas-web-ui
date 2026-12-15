<!-- SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors -->
<!-- SPDX-License-Identifier: MIT -->

# Add a theme-aware date-time picker for Timespan operation arguments

## Summary

Edit Timespan Range inputs using an inline calendar, quick ranges, 24-hour time
controls through milliseconds, and a fixed UTC-offset selector.

- Valid selections update local invocation min/max automatically; Execute is explicit.
- Each Timespan argument has its own draft state; any incomplete argument or
  placeholder bounds (with or without fractions) block Execute.
- Draft bounds and validity survive a refresh of the same Operation together.
- Pickers are labelled with their argument name; scrolling never changes values.
- Colors derive from the active theme with WCAG AA text contrast in the shipped
  light and dark palettes; quick-range buttons retain 44px height.
- Time controls stack below the calendar in narrow containers.
- Read-only Operation and Range views show the original bounds unchanged, or
  "No timespan selected"; the Range view names its owning Operation.
- Opening the editor does not rewrite initial argument values or stored Submodels.

## Implementation

Operation.vue maps picker events to each Timespan Range argument and keeps one
session-only draft per argument in a Pinia store. Small calendar, form, and
time-control components compose the UI; utilities implement parsing, presets,
and offset calculations. See [feature documentation](TIMESPAN_DATE_PICKER.md).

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

- Review update: lint, 3,230 whole-branch tests (17 skipped), typecheck,
  production build, and REUSE passed.
- Regression tests reproduce each review case: two Timespan inputs, refresh
  after Clear, fractional placeholders with Escape, argument labels, wheel
  scrolling, exact read-only bounds, and the owning-Operation instruction.
- Browser tests (current-branch runtime, mocked Operation responses): invocation
  and unchanged initial bounds, refresh after Clear, shipped light/dark contrast
  (the old palette fails at 2.4:1), custom primaries, narrow panels, 44px presets,
  and a separate ALLOW_EDITING=false run. CI now runs the editing-disabled case.
- Browser mocks intercept backend API requests only, never the UI document.
- [x] Screenshot supplied: range picker with calendar, quick ranges, times, and offset.
- [x] Automated Eclipse ECA checks pass for all authors, including Erik Eicke.

Favorites, Result Table, Spatial Layout, and deployment configuration are excluded.

## Screenshot

User-supplied staging screenshot illustrates the feature, not final-commit validation.

![Timespan range picker](Figs/DatePicker/range-picker.png)
