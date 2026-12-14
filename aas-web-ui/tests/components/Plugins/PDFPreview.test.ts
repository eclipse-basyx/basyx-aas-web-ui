// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import PDFPreview from '@/components/Plugins/PDFPreview.vue'

const { getRequest } = vi.hoisted(() => ({ getRequest: vi.fn() }))
vi.mock('@/composables/RequestHandling', () => ({ useRequestHandling: () => ({ getRequest }) }))

const file = { modelType: 'File', value: '/manual.pdf', path: '/elements/manual', contentType: 'application/pdf' }
const pdf = '%PDF-1.7\n%%EOF'
const createObjectURL = vi.fn((_blob: Blob) => 'blob:preview')
const revokeObjectURL = vi.fn()

function mountPreview (overrides = {}) {
  return mount(PDFPreview, {
    props: { submodelElementData: { ...file, ...overrides } },
    global: {
      plugins: [createPinia()],
      stubs: {
        VContainer: { template: '<div><slot /></div>' },
        VCard: { template: '<div><slot /></div>' },
        VAlert: { template: '<div><slot /></div>' },
      },
    },
  })
}

enableAutoUnmount(afterEach)
beforeEach(() => {
  vi.resetAllMocks()
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL = createObjectURL
    static revokeObjectURL = revokeObjectURL
  })
})
afterEach(() => vi.unstubAllGlobals())

describe('PDF preview', () => {
  it('previews repository PDF bytes with a fixed PDF media type and releases the URL on unmount', async () => {
    getRequest.mockResolvedValue({ success: true, data: new Blob([pdf], { type: 'application/pdf;version=1.7' }) })
    const wrapper = mountPreview({ contentType: 'Application/PDF; version=1.7' })
    await flushPromises()
    expect(getRequest.mock.calls[0][0]).toBe(file.path + '/attachment')
    expect(wrapper.get('iframe').attributes('src')).toBe('blob:preview')
    const [preview] = createObjectURL.mock.calls[0]
    expect(preview.type).toBe('application/pdf')
    expect(await preview.text()).toBe(pdf)
    wrapper.unmount()
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:preview')
  })

  it.each([
    ['image/png', pdf],
    ['', pdf],
    ['application/pdf', 'plain text'],
  ])('rejects an attachment with media type "%s" or missing PDF header', async (type, bytes) => {
    getRequest.mockResolvedValue({ success: true, data: new Blob([bytes], { type }) })
    const wrapper = mountPreview()
    await flushPromises()
    expect(wrapper.find('iframe').exists()).toBe(false)
    expect(createObjectURL).not.toHaveBeenCalled()
  })

  it('ignores a late response after switching to a non-PDF element', async () => {
    let finishRequest!: (response: unknown) => void
    getRequest.mockReturnValue(new Promise(resolve => {
      finishRequest = resolve
    }))
    const wrapper = mountPreview()
    await wrapper.setProps({ submodelElementData: { ...file, contentType: 'text/plain; name=pdf' } })
    finishRequest({ success: true, data: new Blob([pdf], { type: 'application/pdf' }) })
    await flushPromises()
    expect(getRequest).toHaveBeenCalledTimes(1)
    expect(wrapper.find('iframe').exists()).toBe(false)
    expect(createObjectURL).not.toHaveBeenCalled()
  })

  it.each(['application/pdf', 'image/png'])('checks external %s responses without sending credentials', async type => {
    const fetch = vi.fn().mockResolvedValue({ ok: true, blob: async () => new Blob([pdf], { type }) })
    vi.stubGlobal('fetch', fetch)
    const url = 'https://documents.example/manual.pdf'
    const wrapper = mountPreview({ value: url })
    await flushPromises()
    expect(fetch).toHaveBeenCalledWith(url, expect.objectContaining({ credentials: 'omit' }))
    expect(getRequest).not.toHaveBeenCalled()
    expect(wrapper.find('iframe').exists()).toBe(type === 'application/pdf')
    expect(wrapper.find('a').exists()).toBe(type !== 'application/pdf')
  })

  it('offers the original external document when anonymous preview is unavailable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Network error')))
    const url = 'https://documents.example/manual.pdf'
    const wrapper = mountPreview({ value: url })
    await flushPromises()
    expect(wrapper.find('iframe').exists()).toBe(false)
    const link = wrapper.get('a')
    expect(link.text()).toBe('Open original document')
    expect(link.attributes('href')).toBe(url)
    expect(link.attributes('target')).toBe('_blank')
    expect(link.attributes('rel')).toContain('noopener')
    await wrapper.setProps({ submodelElementData: { ...file, value: new URL('/manual.pdf', window.location.href).href } })
    await flushPromises()
    expect(wrapper.find('a').exists()).toBe(false)
    await wrapper.setProps({ submodelElementData: file })
    await flushPromises()
    expect(wrapper.find('a').exists()).toBe(false)
  })

  it('rejects malformed inline data', async () => {
    const wrapper = mountPreview({ modelType: 'Blob', value: 'invalid!' })
    await flushPromises()
    expect(wrapper.find('iframe').exists()).toBe(false)
  })

  it.each([btoa(pdf), btoa(btoa(pdf))])('previews inline PDF bytes, including legacy double encoding', async value => {
    const wrapper = mountPreview({ modelType: 'Blob', value })
    await flushPromises()
    expect(wrapper.get('iframe').attributes('src')).toBe('data:application/pdf;base64,' + btoa(pdf))
  })
})
