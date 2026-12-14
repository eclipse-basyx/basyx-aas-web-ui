// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useFileSystemOperations } from '@/components/Plugins/Submodels/FileSystem/composables/useFileSystemOperations'

const { getRequest } = vi.hoisted(() => ({ getRequest: vi.fn() }))
vi.mock('vue-router', () => ({ useRoute: () => ({ query: {} }) }))
vi.mock('@/composables/RequestHandling', () => ({ useRequestHandling: () => ({ getRequest }) }))

const createObjectURL = vi.fn((_blob: Blob) => 'blob:grid')

beforeEach(() => {
  vi.resetAllMocks()
  createObjectURL.mockReturnValue('blob:grid')
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL = createObjectURL
  })
  return () => vi.unstubAllGlobals()
})

describe('File system grid object URLs', () => {
  it.each([
    ['text/html', 'application/octet-stream'],
    ['video/mp4, text/html', 'application/octet-stream'],
    ['video/mp4', 'video/mp4'],
  ])('gives a "%s" attachment the media type %s', async (served, expected) => {
    getRequest.mockResolvedValue({ success: true, data: new Blob(['<script>alert(1)</script>'], { type: served }) })
    const { fileUrls, getFileUrl } = useFileSystemOperations(() => ({ path: '/submodels/sm' }) as never)
    await getFileUrl('report')
    expect(getRequest.mock.calls[0][0]).toBe('/submodels/sm/submodel-elements/report/attachment')
    expect(createObjectURL.mock.calls[0][0].type).toBe(expected)
    expect(fileUrls.value.report).toBe('blob:grid')
  })
})
