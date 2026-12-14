// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import BlobInput from '@/components/EditorComponents/InputTypes/BlobInput.vue'

const png = new Uint8Array([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0x0D])
const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')
const createObjectURL = vi.fn((_blob: Blob) => 'blob:preview')
const revokeObjectURL = vi.fn()

function mountInput (content: Uint8Array, contentType: string) {
  return mount(BlobInput, {
    props: { content, contentType, newBlob: false },
    global: {
      stubs: {
        VSheet: { template: '<div><slot /></div>' },
        VImg: { props: ['src'], template: '<img :src="src">' },
        VAlert: { template: '<div class="alert" />' },
        VBtnToggle: true, VBtn: true, VCombobox: true, VFileInput: true, VCard: true, VCardText: true, VTextarea: true, VFileUpload: true,
      },
    },
  })
}

enableAutoUnmount(afterEach)
beforeEach(() => {
  vi.resetAllMocks()
  createObjectURL.mockReturnValue('blob:preview')
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL = createObjectURL
    static revokeObjectURL = revokeObjectURL
  })
})
afterEach(() => vi.unstubAllGlobals())

describe('Blob input preview', () => {
  it('previews raster image bytes with their own media type and revokes the URL on unmount', async () => {
    const wrapper = mountInput(png, 'image/svg+xml')
    await flushPromises()
    expect(createObjectURL.mock.calls[0][0].type).toBe('image/png')
    expect(wrapper.get('img').attributes('src')).toBe('blob:preview')
    wrapper.unmount()
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:preview')
  })

  it('shows SVG bytes as a data URL, not as an object URL', async () => {
    const wrapper = mountInput(svg, 'image/svg+xml')
    await flushPromises()
    expect(createObjectURL).not.toHaveBeenCalled()
    const src = wrapper.get('img').attributes('src')!
    expect(src.startsWith('data:image/svg+xml;base64,')).toBe(true)
    expect(atob(src.split(',', 2)[1])).toBe(new TextDecoder().decode(svg))
    wrapper.unmount()
    expect(revokeObjectURL).not.toHaveBeenCalled()
  })

  it.each(['image/png, text/html', 'image/png'])('creates no object URL for script-capable bytes labelled "%s"', async contentType => {
    const wrapper = mountInput(svg, contentType)
    await flushPromises()
    expect(createObjectURL).not.toHaveBeenCalled()
    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.find('.alert').exists()).toBe(true)
  })
})
