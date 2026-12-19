// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest'
import {
  DEFAULT_LOCALE,
  i18n,
  LOCALE_STORAGE_KEY,
  resolveInitialLocale,
  resolveSupportedLocale,
  setLocale,
} from '@/i18n'

describe('global i18n', () => {
  afterEach(() => {
    setLocale(DEFAULT_LOCALE)
    window.localStorage.clear()
  })

  it('resolves supported language tags and falls back to English', () => {
    expect(resolveSupportedLocale('ko-KR')).toBe('ko')
    expect(resolveSupportedLocale('en-US')).toBe('en')
    expect(resolveSupportedLocale('de-DE')).toBe('en')
    expect(resolveSupportedLocale(null)).toBe('en')
  })

  it('prefers a stored locale over the browser language', () => {
    expect(resolveInitialLocale('en', 'ko-KR')).toBe('en')
    expect(resolveInitialLocale(null, 'ko-KR')).toBe('ko')
    expect(resolveInitialLocale('unsupported', 'de-DE')).toBe('en')
  })

  it('updates translations and persists the locale without changing the document language', () => {
    document.documentElement.lang = 'en'
    setLocale('ko')

    expect(i18n.global.t('navigation.infrastructure.manage')).toBe('인프라 관리')
    expect(document.documentElement.lang).toBe('en')
    expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('ko')
  })
})
