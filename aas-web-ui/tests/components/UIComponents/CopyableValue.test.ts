// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createVuetify } from 'vuetify'
import CopyableValue from '@/components/UIComponents/CopyableValue.vue'

const copyToClipboard = vi.fn()

vi.mock('@/composables/ClipboardUtil', () => ({
  useClipboardUtil: () => ({ copyToClipboard }),
}))

const wrappers: Array<ReturnType<typeof mount>> = []

function mountValue (props: Record<string, unknown>, slots: Record<string, string> = {}) {
  const wrapper = mount(CopyableValue, {
    props,
    slots,
    global: { plugins: [createVuetify()] },
  })
  wrappers.push(wrapper)
  return wrapper
}

afterEach(() => {
  copyToClipboard.mockClear()
  for (const wrapper of wrappers.splice(0)) {
    wrapper.unmount()
  }
})

describe('CopyableValue.vue', () => {
  it('shows the value and the prepend slot', () => {
    const wrapper = mountValue({ copyTitle: 'ID', value: 'https://example.com/ids/1' }, { prepend: '<b>Label:</b>' })

    expect(wrapper.text()).toBe('Label:https://example.com/ids/1')
  })

  it('shows the copy icon only while hovering', async () => {
    const wrapper = mountValue({ copyTitle: 'ID', value: 'https://example.com/ids/1' })

    expect(wrapper.find('.v-icon').exists()).toBe(false)
    await wrapper.trigger('mouseenter')
    expect(wrapper.find('.v-icon').exists()).toBe(true)
    expect(wrapper.classes()).toContain('cursor-pointer')
    await wrapper.trigger('mouseleave')
    expect(wrapper.find('.v-icon').exists()).toBe(false)
  })

  it('copies the value with its title on click', async () => {
    const wrapper = mountValue({ copyTitle: 'ID', value: 'https://example.com/ids/1' })

    await wrapper.trigger('click')

    expect(copyToClipboard).toHaveBeenCalledWith(
      'https://example.com/ids/1',
      'ID',
      expect.objectContaining({ value: 'mdi-clipboard-file-outline' }),
    )
  })

  it('copies nothing for a blank value', async () => {
    const wrapper = mountValue({ copyTitle: 'ID', value: '  ' })

    await wrapper.trigger('click')

    expect(copyToClipboard).not.toHaveBeenCalled()
  })

  it('keeps a separate copy icon per instance', async () => {
    copyToClipboard.mockImplementation((_value, _title, icon) => {
      icon.value = 'mdi-check'
    })
    const first = mountValue({ copyTitle: 'ID', value: 'a' })
    const second = mountValue({ copyTitle: 'ID', value: 'b' })

    await first.trigger('click')
    await first.trigger('mouseenter')
    await second.trigger('mouseenter')

    expect(first.find('.v-icon').html()).toContain('mdi-check')
    expect(second.find('.v-icon').html()).toContain('mdi-clipboard-file-outline')
    copyToClipboard.mockReset()
  })
})
