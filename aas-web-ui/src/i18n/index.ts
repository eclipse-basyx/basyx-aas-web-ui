// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { App } from 'vue'
import { createI18n } from 'vue-i18n'
import { en } from './locales/en'
import { ko } from './locales/ko'

export const DEFAULT_LOCALE = 'en'
export const SUPPORTED_LOCALES = ['en', 'ko'] as const

export type SupportedLocale = typeof SUPPORTED_LOCALES[number]

export const i18n = createI18n({
  fallbackLocale: DEFAULT_LOCALE,
  legacy: false,
  locale: DEFAULT_LOCALE,
  messages: {
    en,
    ko,
  },
})

export function registerI18n (app: App): void {
  app.use(i18n)
  updateDocumentLanguage(i18n.global.locale.value)
}

export function resolveSupportedLocale (locale?: string | null): SupportedLocale {
  const language = locale?.trim().toLowerCase().split('-', 1)[0]
  return SUPPORTED_LOCALES.find(supported => supported === language) ?? DEFAULT_LOCALE
}

export function setLocale (locale: SupportedLocale): void {
  i18n.global.locale.value = locale
  updateDocumentLanguage(locale)
}

function updateDocumentLanguage (locale: string): void {
  document.documentElement.lang = locale
}
