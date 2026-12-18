<!-- SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors -->
<!-- SPDX-License-Identifier: MIT -->

# Date-time ranges in operations

In the AAS Editor or Submodel Editor, select an invokable Operation. Each
direct input with `modelType: Range` and `valueType: xs:dateTime` gets its own
picker. The operation name and parent submodel do not affect this choice.
The Viewer, standalone ranges, and output variables remain read-only.

## Choosing a range

- Select a shortcut such as **Today** or **Last 24 h** above the date fields.
  Select it again to refresh the interval. Editing a date or time clears
  the highlight and keeps the entered values.
- Use the rounded selector in the header to change the UTC offset. The
  calendar icon with an × clears the range.
- Type the dates or open **Select dates** with the calendar icon. Choose
  the dates in either order. Clicking the same day twice selects that day
  from 00:00:00.000 through 23:59:59.999.
- Type the time in a single 24-hour field per endpoint. The mask inserts
  separators as you type. For example, enter `0915` and press Tab to get
  `09:15:00.000`. Enter `091502125` to include seconds and milliseconds.
- Enter confirms a complete edit. Escape restores the original values,
  including offsets and fractional precision. Execute sends the arguments.
  Editing a range does not write to the submodel.

## Validation

| Behaviour | Ordinary date-time range | IDTA Timespan |
| --- | --- | --- |
| Missing start or end | Open bound, omitted from the request | Blocks Execute |
| No time zone | Preserves a date-time without an offset | Requires an explicit offset |
| Year 0001 or 9999 | Ordinary value | Recognizes the exact placeholder instants below |
| Clear range | Opens both bounds | Clears both dates and blocks Execute |
| Operation Clear | Restores the input definition | Leaves the range blank |

The stricter behaviour applies only if a semantic ID key has the value
`https://admin-shell.io/idta/TimeSeries/Timespan/1/1`. Its start placeholder
is midnight UTC on January 1, 0001. Its end placeholders are 23:59:59.000
and 23:59:59.999 UTC on December 31, 9999. The picker recognizes equivalent
offsets and higher-precision maximum fractions such as 23:59:59.999999.

Invalid dates, incomplete typed values, and reversed ranges block execution.
A missing bound differs from a partially entered date. **No offset** keeps
the entered wall time without adding a timezone. A fixed UTC offset does
not track daylight saving. For mixed timezone inputs, select a common
offset when editing. Unchanged bounds retain their original strings.
The editor supports years 0001 through 9999 and millisecond precision for edits.

The UI keeps selections and partial edits in memory per argument. Auto Sync
restores a draft only for the same operation path and argument definition.
Reloading the page or changing the active account or infrastructure clears
the drafts and temporary results.
