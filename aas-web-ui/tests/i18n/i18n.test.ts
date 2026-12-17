// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest'
import {
  DEFAULT_LOCALE,
  i18n,
  resolveSupportedLocale,
  setLocale,
} from '@/i18n'

describe('global i18n', () => {
  afterEach(() => {
    setLocale(DEFAULT_LOCALE)
  })

  it('resolves supported language tags and falls back to English', () => {
    expect(resolveSupportedLocale('ko-KR')).toBe('ko')
    expect(resolveSupportedLocale('en-US')).toBe('en')
    expect(resolveSupportedLocale('de-DE')).toBe('en')
    expect(resolveSupportedLocale(null)).toBe('en')
  })

  it('updates translations and the document language together', () => {
    setLocale('ko')

    expect(i18n.global.t('navigation.infrastructure.manage')).toBe('인프라 관리')
    expect(document.documentElement.lang).toBe('ko')
  })
})
