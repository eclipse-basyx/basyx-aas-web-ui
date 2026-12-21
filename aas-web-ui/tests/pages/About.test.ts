// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { shallowMount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import About from '@/pages/About.vue'

const fundedFeatures = vi.hoisted((): string[] => [])

vi.mock('@/utils/FundedFeatures', () => ({ fundedFeatures }))
vi.mock('vuetify', () => ({
  useTheme: () => ({ global: { current: { value: { dark: false } } } }),
}))

function aboutText (...features: string[]) {
  fundedFeatures.push(...features)
  return shallowMount(About, {
    global: { plugins: [createPinia()], stubs: { VContainer: { template: '<div><slot /></div>' } } },
  }).text()
}

describe('About funding notice', () => {
  beforeEach(() => {
    fundedFeatures.length = 0
  })

  it('names all funded features', () => {
    expect(aboutText('A module', 'B visualization'))
      .toContain('The A module and the B visualization were developed in the Railway-X project.')
  })

  it('names a single funded feature', () => {
    expect(aboutText('A module')).toContain('The A module was developed in the Railway-X project.')
  })

  it('is hidden without funded features', () => {
    const text = aboutText()

    expect(text).not.toContain('Funding')
    expect(text).toContain('Important Links')
  })
})
