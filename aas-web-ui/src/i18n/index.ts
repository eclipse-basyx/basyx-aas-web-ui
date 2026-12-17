// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { App } from 'vue'
import { createI18n } from 'vue-i18n'
import { en } from './locales/en'
import { ko } from './locales/ko'

export const DEFAULT_LOCALE = 'en'
export const SUPPORTED_LOCALES = ['en', 'ko'] as const
export const LOCALE_STORAGE_KEY = 'basyx.ui.locale'

export type SupportedLocale = typeof SUPPORTED_LOCALES[number]

const initialLocale = resolveInitialLocale(
  readStoredLocale(),
  typeof navigator === 'undefined' ? undefined : navigator.language,
)

export const i18n = createI18n({
  fallbackLocale: DEFAULT_LOCALE,
  legacy: false,
  locale: initialLocale,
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
  return language && isSupportedLocale(language) ? language : DEFAULT_LOCALE
}

export function isSupportedLocale (locale: string): locale is SupportedLocale {
  return SUPPORTED_LOCALES.includes(locale as SupportedLocale)
}

export function resolveInitialLocale (
  storedLocale?: string | null,
  browserLocale?: string | null,
): SupportedLocale {
  const stored = storedLocale?.trim().toLowerCase()
  if (stored && isSupportedLocale(stored)) {
    return stored
  }
  return resolveSupportedLocale(browserLocale)
}

export function setLocale (locale: SupportedLocale): void {
  i18n.global.locale.value = locale
  storeLocale(locale)
  updateDocumentLanguage(locale)
}

function readStoredLocale (): string | null {
  if (typeof window === 'undefined') {
    return null
  }
  try {
    return window.localStorage.getItem(LOCALE_STORAGE_KEY)
  } catch {
    return null
  }
}

function storeLocale (locale: SupportedLocale): void {
  if (typeof window === 'undefined') {
    return
  }
  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, locale)
  } catch {
    // Keep the active locale when browser storage is unavailable.
  }
}

function updateDocumentLanguage (locale: string): void {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = locale
  }
}
