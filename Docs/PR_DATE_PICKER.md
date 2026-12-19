<!-- SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors -->
<!-- SPDX-License-Identifier: MIT -->

# Date-time picker for operation inputs

`DateTimeRangePicker.vue` handles direct `xs:dateTime` Range inputs in editable
operations. The header includes a fixed UTC offset selector. The combined
date field opens `DateRangeCalendar.vue` for Vuetify range selection.
`DateTimeRangeForm.vue` uses Vuetify buttons for one-click presets and
one `v-mask-input` per time with an inline shortcut.

Ordinary ranges support open bounds and date-times without a timezone.
The IDTA Timespan semantic ID enables additional validation for placeholders,
missing endpoints and timezone offsets. See the [usage and validation rules](TIMESPAN_DATE_PICKER.md).

## Checking the UI

1. Open ReadRecords in the TimeSeries example. Select dates, type times,
   execute, and check the returned records. The action row stays above results.
2. On a date-time Range input without the Timespan semantic ID, remove one
   date. Execute sends only the remaining bound. Clearing the date field opens both.
3. Switch to the Viewer to check the read-only bounds. With editing disabled,
   the UI also omits instructions to open the editor.

![ReadRecords with masked start and end times](Figs/DatePicker/range-picker.png)
