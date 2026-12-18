// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { adjustColorBrightness } from '@/utils/ThemeUtils'
import { isUnselectedTime, parseTimespanTimestamp } from './fixedOffsetRange'

export const TIMESPAN_SEMANTIC_ID = 'https://admin-shell.io/idta/TimeSeries/Timespan/1/1'

export function isTimespanRange (element: any): boolean {
  return element?.modelType === 'Range' && element.valueType === 'xs:dateTime'
    && element.semanticId?.keys?.some((key: any) => key.value === TIMESPAN_SEMANTIC_ID) === true
}

// Placeholder bounds (0001/9999 in any UTC-equivalent form) mean "nothing selected";
// impossible calendar dates (e.g. 2026-02-29) are also rejected here and in the picker.
export function timespanHasBounds (element: any): boolean {
  if (!isTimespanRange(element)) {
    return false
  }
  const start = parseTimespanTimestamp(element.min)
  const end = parseTimespanTimestamp(element.max)
  return start !== null && end !== null
    && !isUnselectedTime(element.min, 'start') && !isUnselectedTime(element.max, 'end')
    && start.getTime() <= end.getTime()
}

function parseHexColor (hex: string): [number, number, number] | null {
  const clean = hex.trim().replace(/^#/, '')
  const full = clean.length === 3 ? clean.split('').map(ch => ch + ch).join('') : clean
  if (!/^[0-9a-f]{6}$/i.test(full)) {
    return null
  }
  const num = Number.parseInt(full, 16)
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255]
}

function relativeLuminance ([r, g, b]: [number, number, number]): number {
  const [rl, gl, bl] = [r, g, b].map(channel => {
    const s = channel / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * rl! + 0.7152 * gl! + 0.0722 * bl!
}

function contrastRatio (first: [number, number, number], second: [number, number, number]): number {
  const l1 = relativeLuminance(first)
  const l2 = relativeLuminance(second)
  const [light, dark] = l1 >= l2 ? [l1, l2] : [l2, l1]
  return (light + 0.05) / (dark + 0.05)
}

/**
 * Returns `'primary'` unchanged whenever the active theme's configured primary color already
 * meets WCAG AA contrast (>= 4.5:1) against the card/button surfaces. Only when a configured
 * primary is too light (light theme) or too dark (dark theme) does it adjust brightness along
 * the primary's own hue, so any corporate design color (red, green, purple, etc.) is preserved.
 */
export function readablePrimaryColor (primaryHex: unknown, isDark: boolean): string {
  if (typeof primaryHex !== 'string') {
    return 'primary'
  }
  const rgb = parseHexColor(primaryHex)
  if (!rgb) {
    return 'primary'
  }
  // Check against both the filled button foreground and the tinted card/header background.
  const references: [number, number, number][] = isDark
    ? [[39, 39, 39], [52, 52, 52]] // buttonText #272727 and elevatedCard #343434
    : [[255, 255, 255], [241, 241, 241]] // white #FFFFFF and elevatedCard #F1F1F1
  const meetsTarget = (candidate: [number, number, number]) =>
    references.every(ref => contrastRatio(candidate, ref) >= 4.5)

  if (meetsTarget(rgb)) {
    return 'primary'
  }
  const direction = isDark ? 1 : -1
  for (let step = 1; step <= 18; step++) {
    const adjusted = adjustColorBrightness(primaryHex, direction * step * 0.05)
    const parsed = parseHexColor(adjusted)
    if (parsed && meetsTarget(parsed)) {
      return adjusted
    }
  }
  return 'primary'
}
