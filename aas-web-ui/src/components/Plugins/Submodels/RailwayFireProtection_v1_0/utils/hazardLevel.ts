// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { HazardLevel, HazardLevelCode } from '../types'
import { stripQuotes } from './text'

export interface HazardLevelMeta {
  code: HazardLevelCode
  /** Value as defined in IDTA 02102 Table 6 */
  label: string
  /** Short text for badges and filter chips */
  short: string
  /** Compliance statement shown below the badge */
  status: string
  color: string
  icon: string
  /** Hazard level 1–3 for compliant values, otherwise 0 */
  level: number
}

const META: Record<HazardLevelCode, HazardLevelMeta> = {
  NC: {
    code: 'NC',
    label: 'Not Compliant',
    short: 'NC',
    status: 'Not compliant',
    color: 'error',
    icon: 'mdi-shield-off-outline',
    level: 0,
  },
  MTR: {
    code: 'MTR',
    label: 'Missing Test Results',
    short: 'MTR',
    status: 'Missing test results',
    color: 'warning',
    icon: 'mdi-progress-alert',
    level: 0,
  },
  unknown: {
    code: 'unknown',
    label: 'Unknown hazard level',
    short: '?',
    status: 'Unknown',
    color: 'subtitleText',
    icon: 'mdi-help-circle-outline',
    level: 0,
  },
  AFNR: {
    code: 'AFNR',
    label: 'Approved Functional Necessity Report',
    short: 'AFNR',
    status: 'Approved functional necessity',
    color: 'info',
    icon: 'mdi-file-certificate-outline',
    level: 0,
  },
  HL1: {
    code: 'HL1',
    label: 'Compliant: Hazard Level 1',
    short: 'HL1',
    status: 'Compliant',
    color: 'success',
    icon: 'mdi-shield-check-outline',
    level: 1,
  },
  HL2: {
    code: 'HL2',
    label: 'Compliant: Hazard Level 2',
    short: 'HL2',
    status: 'Compliant',
    color: 'success',
    icon: 'mdi-shield-check-outline',
    level: 2,
  },
  HL3: {
    code: 'HL3',
    label: 'Compliant: Hazard Level 3',
    short: 'HL3',
    status: 'Compliant',
    color: 'success',
    icon: 'mdi-shield-check-outline',
    level: 3,
  },
}

/** Display order of the hazard level filter chips */
export const HAZARD_LEVEL_ORDER: HazardLevelCode[] = ['HL3', 'HL2', 'HL1', 'AFNR', 'MTR', 'NC', 'unknown']

/** A `valueId` of IDTA 02102 Table 6, e.g. `…/HazardLevelValue/HL3/1/0`; group 1 is the code */
const VALUE_ID = /\/HazardLevelValue\/(HL[1-3]|AFNR|MTR|NC)(?:\/|$)/i

/** The values of IDTA 02102 Table 6, which are the labels, in lower case */
const VALUES = new Map<string, HazardLevelCode>(
  (['HL1', 'HL2', 'HL3', 'AFNR', 'MTR', 'NC'] as const).map(code => [META[code].label.toLowerCase(), code]),
)

/**
 * Determines the hazard level of a `HazardLevel` Property. The `valueId` (IDTA 02102 Table 6) wins; otherwise the
 * value text must be one of the six values of Table 6, ignoring case, surrounding quotes and runs of whitespace.
 * Any other text is `unknown`, also if it mentions a level, e.g. "Hazard Level 3 not reached" or "HL2 pending".
 */
export function parseHazardLevel (value: string, valueIds: string[] = []): HazardLevel {
  const raw = stripQuotes(value)

  for (const valueId of valueIds) {
    const match = valueId.match(VALUE_ID)
    if (match) {
      return { code: match[1].toUpperCase() as HazardLevelCode, raw }
    }
  }

  return { code: VALUES.get(raw.replaceAll(/\s+/g, ' ').toLowerCase()) ?? 'unknown', raw }
}

export function hazardLevelMeta (code: HazardLevelCode): HazardLevelMeta {
  return META[code]
}

/**
 * Text of a hazard level: the `label` (or another text field) of a recognised level, otherwise the value
 * as stored in the submodel, which may be empty.
 */
export function hazardLevelText (hazardLevel: HazardLevel, field: 'label' | 'status' = 'label'): string {
  return hazardLevel.code === 'unknown' ? hazardLevel.raw : META[hazardLevel.code][field]
}

/** `hazardLevelText` for display: 'No hazard level' instead of an empty value */
export function hazardLevelDisplayText (hazardLevel: HazardLevel, field: 'label' | 'status' = 'label'): string {
  return hazardLevelText(hazardLevel, field) || 'No hazard level'
}
