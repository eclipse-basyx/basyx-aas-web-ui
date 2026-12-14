<!-- SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors -->
<!-- SPDX-License-Identifier: MIT -->

# Add a theme-aware date-time picker for Timespan operation arguments

## Summary

Edit Timespan Range inputs using an inline calendar, quick ranges, 24-hour time
controls through milliseconds, and a fixed UTC-offset selector.

- Valid selections update local invocation min/max automatically; Execute is explicit.
- Incomplete/invalid drafts block invocation.
- Theme tokens supply colors and contrast; quick-range buttons retain 44px height.
- Time controls stack below the calendar in narrow containers.
- The read-only Operation view displays a summary without picker editing actions.
- Session-only input state reflects selections in corresponding detail views.
- Opening the editor does not rewrite initial argument values or stored Submodels.

## Implementation

Operation.vue maps picker events to the Timespan Range argument. Small calendar,
form, and time-control components compose the UI; utilities implement parsing,
presets, and offset calculations. Pinia holds cross-component session state.
The additional chart invocation delegates to ReadRecordsClient rather than
calling the added AAS endpoint directly from the component.
See [feature documentation](TIMESPAN_DATE_PICKER.md).

## Scope and limitations

- Timespan Range<xs:dateTime> with the Timespan semantic ID only. No legacy
  StartTime/EndTime grouping or conversion.
- Fixed offsets, not named IANA zones or historical/future DST rules.
- Changed values use millisecond precision; no leap-second, TAI, or relative
  numeric-time editor. Definition bounds are initial values, not constraints.
- Clear resets the draft; Escape can restore the edit-session snapshot.
- Chart parser supports a narrower JSON-record format than the generic result renderer.
- Older wheel-based controls remain for another rendering path.
- Multiple range inputs and the reported Execute lockout require further review.
- English UI/parser; a complete accessibility/localization audit is not claimed.

## Validation

- Frozen-lockfile installation, lint, tests, typecheck, and production build passed
  after upstream synchronization and the compliance changes.
- Focused client/viewer tests subsequently passed (34 tests across two files),
  including malformed responses, Timespan payloads, and read-only/edit-mode gating.
- Standalone branch Vite browser acceptance passed: Timespan invocation and
  unchanged initial bounds, light/dark theme tokens, narrow panels, 44px presets,
  Clear range invocation gating, and a separate VITE_ALLOW_EDITING=false runtime
  (four browser tests total). Backend operation/schema responses are mocked;
  navigation uses the local example backend. This is not deployed-system validation.
- Final upstream-synchronized candidate: 3,253 whole-branch tests passed (17 skipped),
  frozen installation, lint, typecheck, production build, and `reuse lint` passed.
  All four browser checks were rerun after merging upstream `242c6b90`.
- [x] Screenshot supplied: range picker with calendar, quick ranges, times, and offset.
- [ ] Automated Eclipse ECA checks pass for all authors, including Erik Eicke.

Favorites, Result Table, Spatial Layout, and deployment configuration are excluded.

## Screenshot

User-supplied staging screenshot illustrates the feature, not final-commit validation.

![Timespan range picker](Figs/DatePicker/range-picker.png)
