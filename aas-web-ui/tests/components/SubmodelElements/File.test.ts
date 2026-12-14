// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import File from '@/components/SubmodelElements/File.vue'

const patchRequestMock = vi.fn()
const fetchAndDispatchSmeMock = vi.fn()
const getRequestMock = vi.fn()
const saveFileMock = vi.fn()
const putAttachmentFileMock = vi.fn()
const putSubmodelElementMock = vi.fn()
const fetchSmeMock = vi.fn()

vi.mock('@/composables/RequestHandling', () => ({
  useRequestHandling: () => ({
    getRequest: getRequestMock,
    patchRequest: patchRequestMock,
  }),
}))

vi.mock('@/composables/AAS/SMEHandling', () => ({
  useSMEHandling: () => ({
    fetchAndDispatchSme: fetchAndDispatchSmeMock,
  }),
}))

vi.mock('@/utils/generalUtils', () => ({ downloadFile: (...args: unknown[]) => saveFileMock(...args) }))

vi.mock('@/composables/Client/SMRepositoryClient', () => ({
  useSMRepositoryClient: () => ({
    putAttachmentFile: putAttachmentFileMock,
    putSubmodelElement: putSubmodelElementMock,
    fetchSme: fetchSmeMock,
  }),
}))

vi.mock('@/store/AASDataStore', () => ({
  useAASStore: () => ({
    getSelectedNode: { path: 'https://example.test/submodels/sm/submodel-elements/file-selected' },
  }),
}))

describe('File.vue', () => {
  beforeEach(() => {
    patchRequestMock.mockReset()
    fetchAndDispatchSmeMock.mockReset()
    getRequestMock.mockReset()
    saveFileMock.mockReset()
    putAttachmentFileMock.mockReset()
    putSubmodelElementMock.mockReset()
    fetchSmeMock.mockReset()

    patchRequestMock.mockResolvedValue({ success: true })
    getRequestMock.mockResolvedValue({ success: false })
  })

  it('uses the current file path after switching selection', async () => {
    const wrapper = mount(File, {
      props: {
        isEditable: true,
        fileObject: {
          path: 'https://example.test/submodels/sm/submodel-elements/file-a',
          modelType: 'File',
          idShort: 'FileA',
          value: 'file:/a.txt',
          contentType: 'text/plain',
        },
      },
      global: {
        stubs: {
          'v-container': true,
          'v-card': true,
          'v-list': true,
          'v-list-item': true,
          'v-list-item-title': true,
          'v-text-field': true,
          'v-btn': true,
          'v-icon': true,
          'v-divider': true,
          'v-file-input': true,
          'v-chip': true,
        },
      },
    })

    await wrapper.setProps({
      fileObject: {
        path: 'https://example.test/submodels/sm/submodel-elements/file-b',
        modelType: 'File',
        idShort: 'FileB',
        value: 'file:/b.txt',
        contentType: 'text/plain',
      },
    })

    await (wrapper.vm as any).updatePath()

    expect(patchRequestMock).toHaveBeenCalledTimes(1)
    expect(patchRequestMock.mock.calls[0][0]).toBe(
      'https://example.test/submodels/sm/submodel-elements/file-b/$value',
    )
  })
})

const file = { modelType: 'File', value: '/files/original-name.png', path: '/elements/logo', idShort: 'Logo' }

function mountDownload (value = file.value, operationOwned = false) {
  const container = { template: '<div><slot /><slot name="append" /></div>' }
  return mount(File, {
    props: { fileObject: { ...file, value }, isEditable: false, operationOwned },
    global: {
      stubs: {
        VContainer: container, VCard: container, VList: container, VListItem: container,
        VListItemTitle: container, VChip: true, VDivider: true, VTextField: { template: '<div />' }, VAlert: true,
        VBtn: { template: '<component :is="$attrs.href ? \'a\' : \'button\'"><slot /></component>' },
      },
    },
  })
}

describe('Download File', () => {
  beforeEach(() => {
    getRequestMock.mockReset().mockResolvedValue({ success: false })
    saveFileMock.mockClear()
  })

  it.each([
    ['attachment; filename=mobilis.png', 'mobilis.png'],
    ['attachment; filename="logos/blue; dark.png"', 'blue; dark.png'],
    ['attachment; filename=logo.png; filename*=UTF-8\'\'gr%C3%BCn.png', 'grün.png'],
    ['attachment; filename*=UTF-8\'\'broken%zz; filename=logo.png', 'logo.png'],
    [null, 'original-name.png'],
  ])('saves the original bytes with the suggested name %s', async (disposition, expected) => {
    const data = new Blob([new Uint8Array([0, 128, 255])], { type: 'image/png' })
    const headers = new Headers()
    if (disposition) {
      headers.set('Content-Disposition', disposition)
    }
    getRequestMock.mockResolvedValue({ success: true, data, raw: { headers } })

    const wrapper = mountDownload()
    expect(getRequestMock).not.toHaveBeenCalled()
    const button = wrapper.get('button')
    expect(button.attributes('target')).toBeUndefined()
    await button.trigger('click')
    await flushPromises()
    expect(getRequestMock).toHaveBeenCalledTimes(1)
    expect(getRequestMock.mock.calls[0][0]).toBe('/elements/logo/attachment')
    expect(getRequestMock.mock.calls[0][5]).toBe('blob')
    expect(saveFileMock).toHaveBeenCalledWith(expected, data)
  })

  it('disables the button during a download, ignores a second click and permits a retry', async () => {
    let finish!: (response: unknown) => void
    getRequestMock.mockReturnValueOnce(new Promise(resolve => {
      finish = resolve
    }))
    const button = mountDownload().get('button')
    await Promise.all([button.trigger('click'), button.trigger('click')])
    expect(getRequestMock).toHaveBeenCalledTimes(1)
    expect(button.element.disabled).toBe(true)
    expect(button.attributes('aria-busy')).toBe('true')

    finish({ success: false })
    await flushPromises()
    expect(button.element.disabled).toBe(false)
    await button.trigger('click')
    expect(getRequestMock).toHaveBeenCalledTimes(2)
  })

  it('does not save a failed request', async () => {
    const wrapper = mountDownload()
    await wrapper.get('button').trigger('click')
    await flushPromises()
    expect(saveFileMock).not.toHaveBeenCalled()
  })

  it('keeps an external HTTPS file as a direct link', () => {
    const url = 'https://documents.example/logo.png'
    const wrapper = mountDownload(url)
    expect(wrapper.get('a').attributes('href')).toBe(url)
    expect(wrapper.get('a').attributes('target')).toBe('_blank')
    expect(getRequestMock).not.toHaveBeenCalled()
  })

  it('does not offer an attachment download for an Operation variable', () => {
    const wrapper = mountDownload(file.value, true)
    expect(wrapper.text()).not.toContain('Download File')
    expect(getRequestMock).not.toHaveBeenCalled()
  })
})
