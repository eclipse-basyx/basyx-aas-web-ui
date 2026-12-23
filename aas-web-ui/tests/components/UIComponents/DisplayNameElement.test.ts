// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { mount } from '@vue/test-utils'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { createVuetify } from 'vuetify'
import DisplayNameElement from '@/components/UIComponents/DisplayNameElement.vue'

const displayNameArray = [
  { language: 'en', text: 'Temperature sensor' },
  { language: 'de', text: 'Temperatursensor' },
  { text: 'Without language' },
]

const wrappers: Array<ReturnType<typeof mount>> = []

function mountElement (props: Record<string, unknown>) {
  const wrapper = mount(DisplayNameElement, {
    props,
    global: { plugins: [createVuetify()] },
  })
  wrappers.push(wrapper)
  return wrapper
}

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', class {
    disconnect () {}
    observe () {}
    unobserve () {}
  })
})

afterEach(() => {
  for (const wrapper of wrappers.splice(0)) {
    wrapper.unmount()
  }
})

describe('DisplayNameElement.vue', () => {
  it('renders the display name panel collapsed by default', () => {
    const wrapper = mountElement({ displayNameArray, displayNameTitle: 'Display Name' })

    expect(wrapper.find('.v-expansion-panel-title').text()).toBe('Display Name (3)')
    expect(wrapper.text()).not.toContain('Temperature sensor')
  })

  it('shows every language after expanding', async () => {
    const wrapper = mountElement({ displayNameArray })

    await wrapper.find('.v-expansion-panel-title').trigger('click')

    expect(wrapper.text()).toContain('Temperature sensor')
    expect(wrapper.text()).toContain('Temperatursensor')
    expect(wrapper.text()).toContain('no-lang')
  })

  it('drops the list item min height, like the description panel', async () => {
    const wrapper = mountElement({ displayNameArray })

    await wrapper.find('.v-expansion-panel-title').trigger('click')

    expect((wrapper.find('.v-list-item').element as HTMLElement).style.minHeight).toBe('0px')
  })

  it('renders nothing for an empty display name array', () => {
    const wrapper = mountElement({ displayNameArray: [] })

    expect(wrapper.find('.v-expansion-panel').exists()).toBe(false)
  })
})
