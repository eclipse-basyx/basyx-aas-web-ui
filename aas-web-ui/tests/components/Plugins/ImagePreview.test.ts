// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ImagePreview from '@/components/Plugins/ImagePreview.vue'

const { getRequest } = vi.hoisted(() => ({ getRequest: vi.fn() }))
vi.mock('@/composables/RequestHandling', () => ({ useRequestHandling: () => ({ getRequest }) }))

const file = { modelType: 'File', value: '/logo.png', path: '/elements/logo', contentType: 'image/png' }
const png = new Uint8Array([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0x0D])
const svg = '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'
const createObjectURL = vi.fn((_blob: Blob) => 'blob:preview')
const revokeObjectURL = vi.fn()

function mountPreview (overrides = {}) {
  return mount(ImagePreview, {
    props: { submodelElementData: { ...file, ...overrides } },
    global: {
      plugins: [createPinia()],
      stubs: {
        VContainer: { template: '<div><slot /></div>' },
        VCard: { template: '<div><slot /></div>' },
        VImg: { props: ['src'], template: '<img :src="src">' },
        VAlert: { template: '<div class="alert" />' },
      },
    },
  })
}

function serve (bytes: BlobPart, type: string) {
  getRequest.mockResolvedValue({ success: true, data: new Blob([bytes], { type }) })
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

describe('Image preview', () => {
  it.each([
    ['image/png', png],
    ['image/jpeg', new Uint8Array([0xFF, 0xD8, 0xFF, 0xE0])],
    ['image/gif', 'GIF89a'],
    ['image/webp', 'RIFF\0\0\0\0WEBPVP8 '],
  ])('previews %s bytes with the detected media type and releases the URL on unmount', async (type, bytes) => {
    serve(bytes, 'text/html')
    const wrapper = mountPreview()
    await flushPromises()
    expect(getRequest.mock.calls[0][0]).toBe(file.path + '/attachment')
    expect(getRequest.mock.calls[0][5]).toBe('blob')
    expect(wrapper.get('img').attributes('src')).toBe('blob:preview')
    const [preview] = createObjectURL.mock.calls[0]
    expect(preview.type).toBe(type)
    expect(preview.size).toBe(new Blob([bytes]).size)
    wrapper.unmount()
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:preview')
  })

  it.each(['image/svg+xml', 'image/svg+xml; charset=utf-8'])('shows a "%s" attachment as a data URL, not as an object URL', async type => {
    serve(svg, type)
    const wrapper = mountPreview({ contentType: 'image/svg+xml' })
    await flushPromises()
    expect(createObjectURL).not.toHaveBeenCalled()
    const src = wrapper.get('img').attributes('src')!
    expect(src.startsWith('data:image/svg+xml;base64,')).toBe(true)
    expect(atob(src.split(',', 2)[1])).toBe(svg)
    wrapper.unmount()
    expect(revokeObjectURL).not.toHaveBeenCalled()
  })

  it.each([
    ['image/svg+xml, text/html', svg],
    ['text/html', '<script>alert(1)</script>'],
    ['image/png', '<html><script>alert(1)</script>'],
    ['image/png', ''],
  ])('creates no object URL for a "%s" attachment that is no raster image', async (type, bytes) => {
    serve(bytes, type)
    const wrapper = mountPreview({ contentType: type })
    await flushPromises()
    expect(createObjectURL).not.toHaveBeenCalled()
    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.find('.alert').exists()).toBe(true)
  })

  it('revokes the previous URL when the element changes', async () => {
    serve(png, 'image/png')
    const wrapper = mountPreview()
    await flushPromises()
    createObjectURL.mockReturnValue('blob:second')
    await wrapper.setProps({ submodelElementData: { ...file, path: '/elements/other' } })
    await flushPromises()
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:preview')
    expect(wrapper.get('img').attributes('src')).toBe('blob:second')
  })

  it('revokes a late response after switching elements', async () => {
    let finishRequest!: (response: unknown) => void
    getRequest.mockReturnValueOnce(new Promise(resolve => {
      finishRequest = resolve
    }))
    const wrapper = mountPreview()
    await wrapper.setProps({ submodelElementData: { ...file, value: 'https://images.example/logo.png' } })
    finishRequest({ success: true, data: new Blob([png], { type: 'image/png' }) })
    await flushPromises()
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:preview')
    expect(wrapper.get('img').attributes('src')).toBe('https://images.example/logo.png')
  })

  it('shows external images by URL without a request', async () => {
    const wrapper = mountPreview({ value: 'https://images.example/logo.png' })
    await flushPromises()
    expect(getRequest).not.toHaveBeenCalled()
    expect(createObjectURL).not.toHaveBeenCalled()
    expect(wrapper.get('img').attributes('src')).toBe('https://images.example/logo.png')
  })
})
