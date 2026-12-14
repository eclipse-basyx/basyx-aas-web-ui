// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

export const VIEW = {
  RULES: 'rules',
  DEFINITIONS: 'definitions',
} as const

export type ViewType = typeof VIEW[keyof typeof VIEW]
