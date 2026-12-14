// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

export const Locales = {
  DE: 'de',
  EN: 'en',
} as const

export type Locale = (typeof Locales)[keyof typeof Locales]
