// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { describe, expect, it, vi } from 'vitest'
import { createVuetify } from 'vuetify'
import IdentificationElement from '@/components/UIComponents/IdentificationElement.vue'

vi.mock('@/composables/ClipboardUtil', () => ({
  useClipboardUtil: () => ({
    copyToClipboard: vi.fn(),
  }),
}))

function headingOf (props: Record<string, unknown>) {
  const wrapper = mount(IdentificationElement, {
    props,
    global: { plugins: [createPinia(), createVuetify()] },
  })
  const heading = wrapper.find('.text-primary').text()
  wrapper.unmount()
  return heading
}

describe('IdentificationElement.vue', () => {
  it('prefers the default name over the idShort without a display name', () => {
    expect(headingOf({ identificationObject: { idShort: 'harting' }, defaultName: 'HARTING' })).toBe('HARTING')
  })

  it('keeps the display name ahead of the default name', () => {
    const identificationObject = { idShort: 'harting', displayName: [{ language: 'en', text: 'HARTING Technology Group' }] }

    expect(headingOf({ identificationObject, defaultName: 'HARTING' })).toBe('HARTING Technology Group')
  })

  it('falls back to the idShort without a default name', () => {
    expect(headingOf({ identificationObject: { idShort: 'harting' } })).toBe('harting')
  })
})
