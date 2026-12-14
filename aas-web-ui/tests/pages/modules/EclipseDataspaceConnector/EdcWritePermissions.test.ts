// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { flushPromises } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { useEdcWritePermissions } from '@/pages/modules/EclipseDataspaceConnector/composables/EdcWritePermissions'

const mocks = vi.hoisted(() => ({
  fetchStatus: vi.fn(),
}))

vi.mock('@/composables/Client/CatenaXEdcClient', () => ({
  useCatenaXEdcClient: () => ({ fetchStatus: mocks.fetchStatus }),
}))

describe('useEdcWritePermissions', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it.each([
    ['management writes', { managementWritesAllowed: true }, { managementWritesAllowed: true, dataPushAllowed: false }],
    ['data push', { dataPushAllowed: true }, { managementWritesAllowed: false, dataPushAllowed: true }],
    ['both', { managementWritesAllowed: true, dataPushAllowed: true }, { managementWritesAllowed: true, dataPushAllowed: true }],
  ])('allows %s when the BFF status allows them', async (_, status, expected) => {
    mocks.fetchStatus.mockResolvedValue(status)

    const { managementWritesAllowed, dataPushAllowed } = useEdcWritePermissions('default')
    expect(managementWritesAllowed.value).toBe(false)
    expect(dataPushAllowed.value).toBe(false)
    await flushPromises()

    expect(mocks.fetchStatus).toHaveBeenCalledWith('default')
    expect({ managementWritesAllowed: managementWritesAllowed.value, dataPushAllowed: dataPushAllowed.value }).toEqual(expected)
  })

  it.each([
    ['disabled writes', { managementWritesAllowed: false, dataPushAllowed: false }],
    ['a BFF without the status fields', {}],
    ['a failed status request', null],
  ])('denies writes for %s', async (_, status) => {
    mocks.fetchStatus.mockResolvedValue(status)

    const { managementWritesAllowed, dataPushAllowed } = useEdcWritePermissions('default')
    await flushPromises()

    expect(managementWritesAllowed.value).toBe(false)
    expect(dataPushAllowed.value).toBe(false)
  })

  it('follows the selected proxy and ignores the status of the previous one', async () => {
    let resolveFirstStatus: (status: unknown) => void = () => {}
    mocks.fetchStatus
      .mockReturnValueOnce(new Promise(resolve => (resolveFirstStatus = resolve)))
      .mockResolvedValueOnce({ managementWritesAllowed: false, dataPushAllowed: false })
    const proxyId = ref('writable')

    const { managementWritesAllowed, dataPushAllowed } = useEdcWritePermissions(proxyId)
    proxyId.value = 'read-only'
    await flushPromises()
    resolveFirstStatus({ managementWritesAllowed: true, dataPushAllowed: true })
    await flushPromises()

    expect(mocks.fetchStatus).toHaveBeenNthCalledWith(2, 'read-only')
    expect(managementWritesAllowed.value).toBe(false)
    expect(dataPushAllowed.value).toBe(false)
  })

  it('tells a loaded status from one that is loading or failed', async () => {
    let resolveStatus: (status: unknown) => void = () => {}
    mocks.fetchStatus
      .mockReturnValueOnce(new Promise(resolve => (resolveStatus = resolve)))
      .mockResolvedValueOnce(null)
    const proxyId = ref('read-only')

    const { managementWritesAllowed, statusLoaded } = useEdcWritePermissions(proxyId)
    expect(statusLoaded.value).toBe(false)
    resolveStatus({ managementWritesAllowed: false })
    await flushPromises()
    expect({ managementWritesAllowed: managementWritesAllowed.value, statusLoaded: statusLoaded.value })
      .toEqual({ managementWritesAllowed: false, statusLoaded: true })

    proxyId.value = 'unreachable'
    await flushPromises()
    expect(statusLoaded.value).toBe(false)
  })
})
