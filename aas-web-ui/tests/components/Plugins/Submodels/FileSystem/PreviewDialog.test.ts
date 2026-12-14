// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import PreviewDialog from '@/components/Plugins/Submodels/FileSystem/components/dialogs/PreviewDialog.vue'

const { fetchAttachmentFile } = vi.hoisted(() => ({ fetchAttachmentFile: vi.fn() }))
vi.mock('vue-router', () => ({ useRoute: () => ({ query: {} }) }))
vi.mock('@/composables/Client/SMRepositoryClient', () => ({ useSMRepositoryClient: () => ({ fetchAttachmentFile }) }))
vi.mock('@/composables/AAS/SubmodelElements/File', () => ({ useSMEFile: () => ({ downloadFile: vi.fn() }) }))

const png = new Uint8Array([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0x0D])
const script = '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'
const createObjectURL = vi.fn((_blob: Blob) => 'blob:preview')
const revokeObjectURL = vi.fn()
const slot = { template: '<div><slot /></div>' }

async function openPreview (contentType: string, bytes: BlobPart) {
  fetchAttachmentFile.mockResolvedValue(new Blob([bytes], { type: 'text/html' }))
  const wrapper = mount(PreviewDialog, {
    props: { previewDialog: false, previewFile: { idShort: 'file', contentType }, fileSubmodel: { path: '/submodels/sm' } },
    global: {
      stubs: {
        VDialog: slot, VCard: slot, VCardText: slot, VToolbar: slot, VToolbarTitle: slot, VSheet: slot, VSpacer: true,
        VBtn: true, VIcon: true, VProgressCircular: true, JSONPreview: true, XMLPreview: true,
        VEmptyState: { props: ['text'], template: '<p class="empty">{{ text }}</p>' },
      },
    },
  })
  await wrapper.setProps({ previewDialog: true })
  await flushPromises()
  return wrapper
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

describe('File system preview dialog', () => {
  it.each([
    ['image/png, text/html', png, 'image/png'],
    ['application/pdf', '%PDF-1.7', 'application/pdf'],
    ['video/mp4; codecs=avc1', script, 'video/mp4'],
  ])('previews a "%s" file with a fixed media type and revokes it on close', async (contentType, bytes, type) => {
    const wrapper = await openPreview(contentType, bytes)
    expect(fetchAttachmentFile).toHaveBeenCalledWith('/submodels/sm/submodel-elements/file')
    const [preview] = createObjectURL.mock.calls[0]
    expect(preview.type).toBe(type)
    expect(wrapper.find('[src="blob:preview"]').exists()).toBe(true)
    await wrapper.setProps({ previewDialog: false })
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:preview')
  })

  it.each([
    ['image/png, text/html', '<html><script>alert(1)</script>'],
    ['image/png', '<html><script>alert(1)</script>'],
    ['video/mp4, text/html', script],
    ['video/xé', script],
  ])('creates no object URL for a "%s" file whose content cannot be previewed safely', async (contentType, bytes) => {
    const wrapper = await openPreview(contentType, bytes)
    expect(createObjectURL).not.toHaveBeenCalled()
    expect(wrapper.find('.empty').text()).toContain('does not match a previewable type')
  })
})
