// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import LanguageSwitch from '@/components/AppNavigation/Settings/LanguageSwitch.vue'
import { DEFAULT_LOCALE, i18n, LOCALE_STORAGE_KEY, setLocale } from '@/i18n'

describe('LanguageSwitch', () => {
  afterEach(() => {
    setLocale(DEFAULT_LOCALE)
    window.localStorage.clear()
  })

  it('changes and persists the global locale', async () => {
    setLocale('en')
    const wrapper = mount(LanguageSwitch, {
      global: {
        plugins: [i18n],
        stubs: {
          'v-container': { template: '<div data-testid="language-section"><slot /></div>' },
          'v-list-subheader': { template: '<div><slot /></div>' },
          'v-select': {
            emits: ['update:modelValue'],
            props: ['label', 'menuProps'],
            template: '<button data-testid="language-select" :data-menu-lang="menuProps.contentProps.lang" @click="$emit(\'update:modelValue\', \'ko\')">{{ label }}</button>',
          },
        },
      },
    })

    expect(wrapper.get('[data-testid="language-select"]').text()).toBe('Select Language')
    expect(wrapper.get('[data-testid="language-select"]').attributes('data-menu-lang')).toBe('en')
    expect(wrapper.get('[data-testid="language-section"]').attributes('lang')).toBe('en')

    await wrapper.get('[data-testid="language-select"]').trigger('click')

    expect(i18n.global.locale.value).toBe('ko')
    expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('ko')
    expect(wrapper.get('[data-testid="language-select"]').text()).toBe('언어 선택')
    expect(wrapper.get('[data-testid="language-select"]').attributes('data-menu-lang')).toBe('ko')
    expect(wrapper.get('[data-testid="language-section"]').attributes('lang')).toBe('ko')
  })
})
