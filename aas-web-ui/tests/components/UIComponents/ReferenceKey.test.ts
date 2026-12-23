// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createVuetify } from 'vuetify'
import ReferenceKey from '@/components/UIComponents/ReferenceKey.vue'

const copyToClipboard = vi.fn()

vi.mock('@/composables/ClipboardUtil', () => ({
  useClipboardUtil: () => ({ copyToClipboard }),
}))

const wrappers: Array<ReturnType<typeof mount>> = []

function mountKey () {
  const wrapper = mount(ReferenceKey, {
    props: {
      copyTitle: 'Semantic ID',
      referenceKey: { type: 'GlobalReference', value: 'https://example.com/ids/cd/Semantic' },
    },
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

describe('ReferenceKey.vue', () => {
  it('shows the key type and value', () => {
    const wrapper = mountKey()

    expect(wrapper.text()).toContain('GlobalReference')
    expect(wrapper.text()).toContain('https://example.com/ids/cd/Semantic')
  })

  it('copies the key value on click', async () => {
    const wrapper = mountKey()

    await wrapper.find('[data-testid="copyable-value"] button').trigger('click')

    expect(copyToClipboard).toHaveBeenCalledWith(
      'https://example.com/ids/cd/Semantic',
      'Semantic ID',
      expect.objectContaining({ value: 'mdi-clipboard-file-outline' }),
    )
  })
})
