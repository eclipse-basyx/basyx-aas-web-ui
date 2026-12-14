// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useCatenaXEdcClient } from '@/composables/Client/CatenaXEdcClient'

const mocks = vi.hoisted(() => ({
  consumeLastRequestFailureDetails: vi.fn(),
  deleteRequest: vi.fn(),
  getRequest: vi.fn(),
  postRequest: vi.fn(),
  putRequest: vi.fn(),
  basePath: '/ui/',
}))

vi.mock('@/composables/RequestHandling', () => ({
  useRequestHandling: () => ({
    consumeLastRequestFailureDetails: mocks.consumeLastRequestFailureDetails,
    deleteRequest: mocks.deleteRequest,
    getRequest: mocks.getRequest,
    postRequest: mocks.postRequest,
    putRequest: mocks.putRequest,
  }),
}))

vi.mock('@/store/EnvironmentStore', () => ({
  useEnvStore: () => ({
    getEnvBasePath: mocks.basePath,
  }),
}))

describe('CatenaXEdcClient', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.basePath = '/ui/'
    mocks.consumeLastRequestFailureDetails.mockReturnValue(undefined)
  })

  it('fetches proxy status through the same-origin base path', async () => {
    mocks.getRequest.mockResolvedValue({
      success: true,
      data: { id: 'default', configured: true },
    })

    const { fetchStatus } = useCatenaXEdcClient()
    const result = await fetchStatus('default')

    expect(mocks.getRequest).toHaveBeenCalledWith(
      '/ui/api/catena-x/edc/default/status',
      'fetching EDC proxy status',
      true,
    )
    expect(result).toEqual({ id: 'default', configured: true })
  })

  it('returns null when status request fails', async () => {
    mocks.getRequest.mockResolvedValue({ success: false, status: 404 })

    const { fetchStatus } = useCatenaXEdcClient()

    await expect(fetchStatus('missing')).resolves.toBeNull()
  })

  it('does not call the BFF without a proxy ID', async () => {
    const { fetchStatus, fetchDtrShellDescriptors, fetchSubmodel } = useCatenaXEdcClient()

    await expect(fetchStatus('')).resolves.toBeNull()
    await expect(fetchDtrShellDescriptors('  ', {
      counterPartyId: 'TEST_PARTICIPANT_ID',
      counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp',
    })).resolves.toBeNull()
    await expect(fetchSubmodel(' ', {
      counterPartyId: 'TEST_PARTICIPANT_ID',
      counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp',
      subprotocolBody: 'id=submodel-asset;dspEndpoint=https://counterparty-dsp.test/api/v1/dsp',
    })).resolves.toBeNull()

    expect(mocks.getRequest).not.toHaveBeenCalled()
    expect(mocks.postRequest).not.toHaveBeenCalled()
  })

  it('posts connector discovery requests', async () => {
    mocks.postRequest.mockResolvedValue({ success: true, data: [{ protocol: 'dataspace-protocol-http:2025-1' }] })

    const { discoverConnector } = useCatenaXEdcClient()
    const result = await discoverConnector('default', {
      mode: 'connectors',
      counterPartyId: 'TEST_COUNTERPARTY_ID',
    })

    expect(mocks.postRequest).toHaveBeenCalledWith(
      '/ui/api/catena-x/edc/default/connectors/discover',
      JSON.stringify({
        mode: 'connectors',
        counterPartyId: 'TEST_COUNTERPARTY_ID',
      }),
      expect.any(Headers),
      'discovering EDC connector',
      true,
    )
    expect(result).toEqual([{ protocol: 'dataspace-protocol-http:2025-1' }])
  })

  it('posts catalog requests and normalizes empty base paths', async () => {
    mocks.basePath = ''
    mocks.postRequest.mockResolvedValue({ success: true, data: { dataset: [] } })

    const { requestCatalog } = useCatenaXEdcClient()
    const result = await requestCatalog('default', {
      counterPartyId: 'TEST_COUNTERPARTY_ID',
      counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp',
    })

    expect(mocks.postRequest).toHaveBeenCalledWith(
      '/api/catena-x/edc/default/catalog/request',
      JSON.stringify({
        counterPartyId: 'TEST_COUNTERPARTY_ID',
        counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp',
      }),
      expect.any(Headers),
      'requesting catalog',
      true,
    )
    expect(result).toEqual({ success: true, data: { dataset: [] } })
  })

  it('returns the status and EDC error details of a failed catalog request', async () => {
    mocks.postRequest.mockResolvedValue({
      success: false,
      status: 502,
      details: 'Unable to obtain credentials: Server response was 503',
    })

    const result = await useCatenaXEdcClient().requestCatalog('default', {
      counterPartyId: 'TEST_COUNTERPARTY_ID',
      counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp',
    })

    expect(result).toEqual({
      success: false,
      status: 502,
      details: 'Unable to obtain credentials: Server response was 503',
    })
  })

  it.each([
    {
      context: 'querying Assets',
      data: [{ '@id': 'asset-1', 'properties': {}, 'dataAddress': {} }],
      query: () => useCatenaXEdcClient().queryAssets('default'),
      resource: 'assets',
    },
    {
      context: 'querying Contracts',
      data: [{ '@id': 'contract-1' }],
      query: () => useCatenaXEdcClient().queryContractDefinitions('default'),
      resource: 'contractdefinitions',
    },
    {
      context: 'querying Policies',
      data: [{ '@id': 'policy-1' }],
      query: () => useCatenaXEdcClient().queryPolicyDefinitions('default'),
      resource: 'policydefinitions',
    },
  ])('queries $resource through the EDC proxy', async ({ context, data, query, resource }) => {
    mocks.postRequest.mockResolvedValue({
      success: true,
      data,
    })

    const result = await query()

    expect(mocks.postRequest).toHaveBeenCalledWith(
      `/ui/api/catena-x/edc/default/${resource}/request`,
      '{}',
      expect.any(Headers),
      context,
      true,
    )
    expect(result).toEqual({ success: true, data })
  })

  it('returns the status and EDC error details of a failed resource query', async () => {
    mocks.postRequest.mockResolvedValue({ success: false, status: 502, details: 'Unable to obtain credentials' })

    const result = await useCatenaXEdcClient().queryAssets('default')

    expect(result).toEqual({ success: false, status: 502, details: 'Unable to obtain credentials' })
  })

  it.each([
    {
      context: 'creating Asset',
      create: () => useCatenaXEdcClient().createAsset('default', {
        '@id': 'asset-1',
        'properties': {},
        'dataAddress': {},
      }),
      id: 'asset-1',
      payload: { '@id': 'asset-1', 'properties': {}, 'dataAddress': {} },
      resource: 'assets',
    },
    {
      context: 'creating Contract',
      create: () => useCatenaXEdcClient().createContractDefinition('default', {
        '@id': 'contract-1',
        'accessPolicyId': 'access-1',
        'contractPolicyId': 'usage-1',
        'assetsSelector': [],
      }),
      id: 'contract-1',
      payload: {
        '@id': 'contract-1',
        'accessPolicyId': 'access-1',
        'contractPolicyId': 'usage-1',
        'assetsSelector': [],
      },
      resource: 'contractdefinitions',
    },
    {
      context: 'creating Policy',
      create: () => useCatenaXEdcClient().createPolicyDefinition('default', {
        '@id': 'policy-1',
        'policy': {},
      }),
      id: 'policy-1',
      payload: { '@id': 'policy-1', 'policy': {} },
      resource: 'policydefinitions',
    },
  ])('creates $resource through the EDC proxy', async ({ context, create, id, payload, resource }) => {
    mocks.postRequest.mockResolvedValue({
      success: true,
      data: { '@id': id, 'createdAt': 1 },
    })

    const result = await create()

    expect(mocks.postRequest).toHaveBeenCalledWith(
      `/ui/api/catena-x/edc/default/${resource}`,
      JSON.stringify(payload),
      expect.any(Headers),
      context,
      true,
    )
    expect(result).toEqual({ success: true, data: { '@id': id, 'createdAt': 1 } })
  })

  it('returns the status and error details of a failed creation', async () => {
    mocks.postRequest.mockResolvedValue({
      success: false,
      status: 409,
      details: 'Asset with ID asset-1 already exists',
    })

    const result = await useCatenaXEdcClient().createAsset('default', {
      '@id': 'asset-1',
      'properties': {},
      'dataAddress': {},
    })

    expect(result).toEqual({ success: false, status: 409, details: 'Asset with ID asset-1 already exists' })
  })

  it('returns a failure without request when no proxy is given', async () => {
    const result = await useCatenaXEdcClient().createAsset(' ', { properties: {}, dataAddress: {} })

    expect(mocks.postRequest).not.toHaveBeenCalled()
    expect(result).toEqual({ success: false })
  })

  it.each([
    {
      context: 'updating Asset',
      id: 'asset/1',
      payload: { '@id': 'asset/1', 'properties': {}, 'dataAddress': {} },
      resource: 'assets',
      update: () => useCatenaXEdcClient().updateAsset('default', 'asset/1', {
        '@id': 'asset/1',
        'properties': {},
        'dataAddress': {},
      }),
    },
    {
      context: 'updating Contract',
      id: 'contract/1',
      payload: {
        '@id': 'contract/1',
        'accessPolicyId': 'access-1',
        'contractPolicyId': 'usage-1',
        'assetsSelector': [],
      },
      resource: 'contractdefinitions',
      update: () => useCatenaXEdcClient().updateContractDefinition('default', 'contract/1', {
        '@id': 'contract/1',
        'accessPolicyId': 'access-1',
        'contractPolicyId': 'usage-1',
        'assetsSelector': [],
      }),
    },
    {
      context: 'updating Policy',
      id: 'policy/1',
      payload: { '@id': 'policy/1', 'policy': {} },
      resource: 'policydefinitions',
      update: () => useCatenaXEdcClient().updatePolicyDefinition('default', 'policy/1', {
        '@id': 'policy/1',
        'policy': {},
      }),
    },
  ])('updates $resource through the EDC proxy', async ({ context, id, payload, resource, update }) => {
    mocks.putRequest.mockResolvedValue({ success: true })

    const result = await update()

    expect(mocks.putRequest).toHaveBeenCalledWith(
      `/ui/api/catena-x/edc/default/${resource}/${encodeURIComponent(id)}`,
      JSON.stringify(payload),
      expect.any(Headers),
      context,
      true,
    )
    expect(result).toEqual({ success: true })
  })

  it.each([
    {
      context: 'deleting Asset',
      deleteResource: () => useCatenaXEdcClient().deleteAsset('default', 'asset/1'),
      id: 'asset/1',
      resource: 'assets',
    },
    {
      context: 'deleting Contract',
      deleteResource: () => useCatenaXEdcClient().deleteContractDefinition('default', 'contract/1'),
      id: 'contract/1',
      resource: 'contractdefinitions',
    },
    {
      context: 'deleting Policy',
      deleteResource: () => useCatenaXEdcClient().deletePolicyDefinition('default', 'policy/1'),
      id: 'policy/1',
      resource: 'policydefinitions',
    },
  ])('deletes $resource through the EDC proxy', async ({ context, deleteResource, id, resource }) => {
    mocks.deleteRequest.mockResolvedValue({ success: true })

    const result = await deleteResource()

    expect(mocks.deleteRequest).toHaveBeenCalledWith(
      `/ui/api/catena-x/edc/default/${resource}/${encodeURIComponent(id)}`,
      expect.any(Headers),
      context,
      true,
    )
    expect(result).toEqual({ success: true })
  })

  it('returns the status and error details of a failed update', async () => {
    mocks.putRequest.mockResolvedValue({
      success: false,
      status: 400,
      details: 'mandatory object \'https://w3id.org/edc/v0.0.1/ns/dataAddress\' is missing',
    })

    const result = await useCatenaXEdcClient().updateAsset('default', 'asset-1', {
      '@id': 'asset-1',
      'properties': {},
      'dataAddress': {},
    })

    expect(result).toEqual({
      success: false,
      status: 400,
      details: 'mandatory object \'https://w3id.org/edc/v0.0.1/ns/dataAddress\' is missing',
    })
  })

  it('returns the status and error details of a failed deletion', async () => {
    mocks.deleteRequest.mockResolvedValue({
      success: false,
      status: 409,
      details: 'PolicyDefinition policy-1 cannot be deleted as it is referenced by at least one contract',
    })

    const result = await useCatenaXEdcClient().deletePolicyDefinition('default', 'policy-1')

    expect(result).toEqual({
      success: false,
      status: 409,
      details: 'PolicyDefinition policy-1 cannot be deleted as it is referenced by at least one contract',
    })
  })

  it('returns a failure without request when updating or deleting without an ID', async () => {
    await expect(useCatenaXEdcClient().updateAsset('default', '', { properties: {}, dataAddress: {} }))
      .resolves
      .toEqual({ success: false })
    await expect(useCatenaXEdcClient().deleteAsset('default', '')).resolves.toEqual({ success: false })
    expect(mocks.putRequest).not.toHaveBeenCalled()
    expect(mocks.deleteRequest).not.toHaveBeenCalled()
  })

  it('keeps spaces around an ID, so the request names the same resource', async () => {
    mocks.putRequest.mockResolvedValue({ success: true })
    mocks.deleteRequest.mockResolvedValue({ success: true })

    await useCatenaXEdcClient().updateAsset('default', ' a1 ', { '@id': ' a1 ', 'properties': {}, 'dataAddress': {} })
    await useCatenaXEdcClient().deleteAsset('default', ' a1')

    expect(mocks.putRequest.mock.calls[0]?.[0]).toBe('/ui/api/catena-x/edc/default/assets/%20a1%20')
    expect(mocks.deleteRequest.mock.calls[0]?.[0]).toBe('/ui/api/catena-x/edc/default/assets/%20a1')
  })

  it('posts DTR descriptor page requests through the EDC proxy', async () => {
    mocks.postRequest.mockResolvedValue({
      success: true,
      data: {
        data: { result: [{ id: 'aas-1' }] },
        edc: { transferProcessId: 'transfer-1' },
      },
    })

    const { fetchDtrShellDescriptors } = useCatenaXEdcClient()
    const result = await fetchDtrShellDescriptors('default', {
      counterPartyId: 'TEST_PARTICIPANT_ID',
      counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp',
      limit: 100,
    })

    expect(mocks.postRequest).toHaveBeenCalledWith(
      '/ui/api/catena-x/edc/default/dtr/shell-descriptors',
      JSON.stringify({
        counterPartyId: 'TEST_PARTICIPANT_ID',
        counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp',
        limit: 100,
      }),
      expect.any(Headers),
      'fetching DTR descriptors through EDC',
      true,
    )
    expect(result?.edc.transferProcessId).toBe('transfer-1')
  })

  it('posts DTR descriptor by ID requests through the EDC proxy', async () => {
    mocks.postRequest.mockResolvedValue({
      success: true,
      data: {
        data: { id: 'aas-1' },
        edc: { transferProcessId: 'transfer-1' },
      },
    })

    const { fetchDtrShellDescriptorById } = useCatenaXEdcClient()
    const result = await fetchDtrShellDescriptorById('default', {
      counterPartyId: 'TEST_PARTICIPANT_ID',
      counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp',
      descriptorId: 'aas-1',
      transferProcessId: 'transfer-1',
    })

    expect(mocks.postRequest).toHaveBeenCalledWith(
      '/ui/api/catena-x/edc/default/dtr/shell-descriptors/by-id',
      JSON.stringify({
        counterPartyId: 'TEST_PARTICIPANT_ID',
        counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp',
        descriptorId: 'aas-1',
        transferProcessId: 'transfer-1',
      }),
      expect.any(Headers),
      'fetching DTR descriptor through EDC',
      true,
    )
    expect(result?.data).toEqual({ id: 'aas-1' })
  })

  it('posts Submodel fetch requests through the EDC proxy', async () => {
    mocks.postRequest.mockResolvedValue({
      success: true,
      data: {
        data: { id: 'submodel-1', submodelElements: [] },
        edc: { transferProcessId: 'transfer-1' },
      },
    })

    const { fetchSubmodel } = useCatenaXEdcClient()
    const result = await fetchSubmodel('default', {
      counterPartyId: 'TEST_PARTICIPANT_ID',
      counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp',
      submodelDescriptor: { id: 'submodel-1' },
      transferProcessId: 'transfer-1',
    })

    expect(mocks.postRequest).toHaveBeenCalledWith(
      '/ui/api/catena-x/edc/default/submodels/fetch',
      JSON.stringify({
        counterPartyId: 'TEST_PARTICIPANT_ID',
        counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp',
        submodelDescriptor: { id: 'submodel-1' },
        transferProcessId: 'transfer-1',
      }),
      expect.any(Headers),
      'fetching Submodel through EDC',
      true,
    )
    expect(result?.data).toEqual({ id: 'submodel-1', submodelElements: [] })
  })

  it('posts data fetch requests through the EDC proxy and returns their failures', async () => {
    const request = {
      counterPartyId: 'TEST_PARTICIPANT_ID',
      counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp',
      assetId: 'asset-1',
    }
    mocks.postRequest.mockResolvedValueOnce({
      success: true,
      data: { data: { temperature: 42 }, edc: { transferProcessId: 'transfer-1' } },
    })
    mocks.postRequest.mockResolvedValueOnce({ success: false, status: 502, details: 'Contract negotiation failed (400)' })

    const { fetchData } = useCatenaXEdcClient()

    expect(await fetchData('default', request)).toEqual({
      success: true,
      data: { data: { temperature: 42 }, edc: { transferProcessId: 'transfer-1' } },
    })
    expect(mocks.postRequest).toHaveBeenCalledWith(
      '/ui/api/catena-x/edc/default/data/fetch',
      JSON.stringify(request),
      expect.any(Headers),
      'fetching data through EDC',
      true,
    )
    expect(await fetchData('default', request)).toEqual({
      success: false,
      status: 502,
      details: 'Contract negotiation failed (400)',
    })
  })

  it('exposes the last EDC request failure details', () => {
    mocks.consumeLastRequestFailureDetails.mockReturnValue('Status: 404')

    const { consumeLastRequestFailureDetails } = useCatenaXEdcClient()

    expect(consumeLastRequestFailureDetails()).toBe('Status: 404')
  })
})
