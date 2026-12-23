// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { mount } from '@vue/test-utils'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { createVuetify } from 'vuetify'
import CompanyChipPanel from '@/pages/modules/CompanyLookup/components/detail/CompanyChipPanel.vue'

const copyToClipboard = vi.fn()

vi.mock('@/composables/ClipboardUtil', () => ({
  useClipboardUtil: () => ({ copyToClipboard }),
}))

const wrappers: Array<ReturnType<typeof mount>> = []

function mountPanel (values: string[]) {
  const wrapper = mount(CompanyChipPanel, {
    props: { title: 'Name Options', values },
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
  copyToClipboard.mockClear()
  for (const wrapper of wrappers.splice(0)) {
    wrapper.unmount()
  }
})

describe('CompanyChipPanel.vue', () => {
  it('starts collapsed with the title in the header', () => {
    const wrapper = mountPanel(['Example', 'Example Inc.'])

    expect(wrapper.find('.v-expansion-panel-title').text()).toBe('Name Options (2)')
    expect(wrapper.find('.v-expansion-panel--active').exists()).toBe(false)
  })

  it('shows every value as a chip after expanding', async () => {
    const wrapper = mountPanel(['Example', 'Example Inc.'])

    await wrapper.find('.v-expansion-panel-title').trigger('click')

    expect(wrapper.findAll('.v-chip').map(chip => chip.text())).toEqual(['Example', 'Example Inc.'])
  })

  it('copies the value of a chip on click', async () => {
    const wrapper = mountPanel(['Example', 'Example Inc.'])

    await wrapper.find('.v-expansion-panel-title').trigger('click')
    await wrapper.findAll('.v-chip [data-testid="copyable-value"] button')[1].trigger('click')

    expect(copyToClipboard).toHaveBeenCalledWith('Example Inc.', 'Name Options', expect.anything())
  })

  it('renders nothing without values', () => {
    const wrapper = mountPanel([])

    expect(wrapper.find('.v-expansion-panel').exists()).toBe(false)
  })
})
