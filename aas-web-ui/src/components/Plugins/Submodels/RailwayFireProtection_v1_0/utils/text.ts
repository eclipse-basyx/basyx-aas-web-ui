// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

/** Pairs of quotes, opening and closing: straight, English, German and French */
const QUOTE_PAIRS: Array<[open: string, close: string]> = [
  ['"', '"'],
  ['\'', '\''],
  ['“', '”'],
  ['‘', '’'],
  ['„', '“'],
  ['‚', '‘'],
  ['«', '»'],
  ['»', '«'],
]

/**
 * Removes whitespace and one pair of surrounding quotes, e.g. `"Compliant: Hazard Level 3"` →
 * `Compliant: Hazard Level 3`. The IDTA 02102 example stores several string values with literal quotes.
 * The quotes must be a pair, and the text inside must not contain either of them, so that a value such as
 * `"Flex" hose 3/4"` or `"Ds max" 74,0 "pass"` stays as it is.
 */
export function stripQuotes (value: string): string {
  const trimmed = value.trim()
  for (const [open, close] of QUOTE_PAIRS) {
    if (trimmed.length < 2 || !trimmed.startsWith(open) || !trimmed.endsWith(close)) {
      continue
    }
    const inner = trimmed.slice(1, -1)
    if (!inner.includes(open) && !inner.includes(close)) {
      return inner.trim()
    }
  }
  return trimmed
}
