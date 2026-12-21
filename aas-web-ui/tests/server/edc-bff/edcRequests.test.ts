// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { DspParams } from '../../../server/edc-bff/edcRequests'
import type { EdcCatalogRequest } from '../../../server/edc-bff/types'
import { describe, expect, it, vi } from 'vitest'
import {
  buildCachedEdrQueryBody,
  buildCatalogRequestBody,
  buildConnectorDiscoveryRequestBody,
  buildDigitalTwinRegistryQuerySpec,
  buildDspVersionParamsRequestBody,
  buildEdrContractRequestBody,
  buildQuerySpecRequestBody,
  extractDigitalTwinRegistryOffer,
  extractSubmodelOffer,
  fetchData,
  fetchDtrShellDescriptors,
  fetchSubmodel,
  forwardToEdc,
  parseSubprotocolBody,
  pushData,
  requestCatalog,
  resolveDspParams,
} from '../../../server/edc-bff/edcRequests'
import { createProxyConfig } from '../../helpers/edcBff'

const odrlNamespace = 'http' + '://www.w3.org/ns/odrl/2/'

/** True for the lookup of a cached EDR of an asset, false for the polling of the EDR of a contract negotiation */
function isCachedEdrLookup (init?: RequestInit): boolean {
  return String(init?.body).includes('"operandLeft":"assetId"')
}

describe('EDC BFF request helpers', () => {
  it('builds connector discovery requests', () => {
    expect(buildConnectorDiscoveryRequestBody({
      counterPartyId: 'TEST_COUNTERPARTY_ID',
    })).toMatchObject({
      '@type': 'tx:ConnectorServiceDiscoveryRequest',
      'edc:counterPartyId': 'TEST_COUNTERPARTY_ID',
    })
  })

  it('builds DSP version parameter discovery requests with allowlist validation', () => {
    const proxy = createProxyConfig()

    expect(buildDspVersionParamsRequestBody(proxy, {
      counterPartyId: 'TEST_COUNTERPARTY_ID',
      counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp',
    })).toMatchObject({
      '@type': 'tx:ConnectorParamsDiscoveryRequest',
      'edc:counterPartyAddress': 'https://counterparty-dsp.test/api/v1/dsp',
    })

    expect(() => buildDspVersionParamsRequestBody(proxy, {
      counterPartyId: 'TEST_COUNTERPARTY_ID',
      counterPartyAddress: 'https://blocked-counterparty.test/api/v1/dsp',
    })).toThrow('counterPartyAddress is not allowed')
  })

  it('builds catalog requests with default protocol', () => {
    const proxy = createProxyConfig()

    expect(buildCatalogRequestBody(proxy, {
      counterPartyId: 'TEST_COUNTERPARTY_ID',
      counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp/2025-1',
    })).toMatchObject({
      '@context': { '@vocab': 'https://w3id.org/edc/v0.0.1/ns/' },
      '@type': 'CatalogRequest',
      'counterPartyId': 'TEST_COUNTERPARTY_ID',
      'counterPartyAddress': 'https://counterparty-dsp.test/api/v1/dsp/2025-1',
      'protocol': 'dataspace-protocol-http:2025-1',
    })
  })

  it('builds a catalog request for the dataset of an asset ID', () => {
    const proxy = createProxyConfig()

    expect(buildCatalogRequestBody(proxy, {
      counterPartyId: 'TEST_COUNTERPARTY_ID',
      counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp/2025-1',
      assetId: ' asset-1 ',
      querySpec: { '@type': 'QuerySpec', 'limit': 10 },
    }).querySpec).toEqual({
      '@type': 'QuerySpec',
      'offset': 0,
      'limit': 1,
      'filterExpression': [
        { '@type': 'Criterion', 'operandLeft': 'https://w3id.org/edc/v0.0.1/ns/id', 'operator': '=', 'operandRight': 'asset-1' },
      ],
    })
  })

  it('adds the DSP 2025-1 version path to the counterparty address only once', () => {
    const proxy = createProxyConfig()
    const addressFor = (counterPartyAddress: string) =>
      buildCatalogRequestBody(proxy, { counterPartyId: 'TEST_COUNTERPARTY_ID', counterPartyAddress })
        .counterPartyAddress

    expect(addressFor('https://counterparty-dsp.test/api/v1/dsp')).toBe('https://counterparty-dsp.test/api/v1/dsp/2025-1')
    expect(addressFor('https://counterparty-dsp.test/api/v1/dsp/')).toBe('https://counterparty-dsp.test/api/v1/dsp/2025-1')
    expect(addressFor('https://counterparty-dsp.test/api/v1/dsp/2025-1')).toBe('https://counterparty-dsp.test/api/v1/dsp/2025-1')
  })

  it('adds the DSP 2025-1 version path before the query and fragment of the counterparty address', () => {
    const proxy = createProxyConfig()
    const requestFor = (counterPartyAddress: string) =>
      buildCatalogRequestBody(proxy, { counterPartyId: 'TEST_COUNTERPARTY_ID', counterPartyAddress })

    expect(requestFor('https://counterparty-dsp.test/api/v1/dsp?tenant=a').counterPartyAddress)
      .toBe('https://counterparty-dsp.test/api/v1/dsp/2025-1?tenant=a')
    expect(requestFor('https://counterparty-dsp.test/api/v1/dsp/?tenant=a#part').counterPartyAddress)
      .toBe('https://counterparty-dsp.test/api/v1/dsp/2025-1?tenant=a#part')
    expect(requestFor('https://counterparty-dsp.test/api/v1/dsp/2025-1?tenant=a')).toMatchObject({
      counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp/2025-1?tenant=a',
      protocol: 'dataspace-protocol-http:2025-1',
    })
  })

  it('sends DSP 2025-1 to a versioned address even when DSP 0.8 is requested', () => {
    const proxy = createProxyConfig()
    const offer = { assetId: 'asset-1', participantId: 'TEST_PARTICIPANT_ID', policy: { '@id': 'offer-1' } }

    for (const counterPartyAddress of [
      'https://counterparty-dsp.test/api/v1/dsp',
      'https://counterparty-dsp.test/api/v1/dsp/2025-1/',
    ]) {
      // An API client may still send the protocol field, which the BFF doesn't read
      const request = { counterPartyId: 'TEST_COUNTERPARTY_ID', counterPartyAddress, protocol: 'dataspace-protocol-http' } as EdcCatalogRequest

      expect(buildCatalogRequestBody(proxy, request)).toMatchObject({
        counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp/2025-1',
        protocol: 'dataspace-protocol-http:2025-1',
      })
      expect(buildEdrContractRequestBody(request, offer)).toMatchObject({
        counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp/2025-1',
        protocol: 'dataspace-protocol-http:2025-1',
      })
    }
  })

  it('forwards JSON to the configured management URL with the server-side API key', async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ ok: true }, {
      headers: { 'content-type': 'application/json' },
      status: 200,
    }))
    const proxy = createProxyConfig()

    const result = await forwardToEdc(
      proxy,
      'POST',
      '/v3/catalog/request',
      { request: true },
      fetchMock,
    )

    expect(fetchMock).toHaveBeenCalledWith(
      'https://consumer-edc.test/management/v3/catalog/request',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          'Content-Type': 'application/json',
          'X-Api-Key': 'TEST_API_KEY',
        }),
      }),
    )
    expect(result).toMatchObject({
      status: 200,
      data: { ok: true },
    })
  })

  it('reports an EDC response above 16 MiB as a failed EDC request', async () => {
    const largeArray = `[${'"x",'.repeat(4 * 1024 * 1024)}"x"]`
    const fetchMock = vi.fn().mockResolvedValue(new Response(largeArray, { headers: { 'content-type': 'application/json' } }))

    await expect(forwardToEdc(createProxyConfig(), 'POST', '/v3/assets/request', {}, fetchMock))
      .rejects
      .toMatchObject({ status: 502, code: 'EDC_RESPONSE_TOO_LARGE', message: 'EDC response is too large' })
  })

  it('extracts DTR catalog data and builds EDR contract requests', () => {
    const catalog = {
      'dspace:participantId': 'TEST_PARTICIPANT_ID',
      'dcat:dataset': {
        '@id': 'dtr-asset',
        'dct:type': { '@id': 'https://w3id.org/catenax/taxonomy#DigitalTwinRegistry' },
        'odrl:hasPolicy': {
          '@id': 'offer-1',
          '@type': 'odrl:Offer',
          'odrl:permission': [],
        },
      },
    }

    const offer = extractDigitalTwinRegistryOffer(catalog)
    const body = buildEdrContractRequestBody({
      counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp',
    }, offer)

    expect(buildDigitalTwinRegistryQuerySpec().filterExpression).toHaveLength(1)
    expect(offer).toMatchObject({
      assetId: 'dtr-asset',
      participantId: 'TEST_PARTICIPANT_ID',
    })
    expect(body).toMatchObject({
      '@type': 'ContractRequest',
      'counterPartyAddress': 'https://counterparty-dsp.test/api/v1/dsp/2025-1',
      'protocol': 'dataspace-protocol-http:2025-1',
      'policy': {
        '@id': 'offer-1',
        [`${odrlNamespace}assigner`]: { '@id': 'TEST_PARTICIPANT_ID' },
        [`${odrlNamespace}target`]: { '@id': 'dtr-asset' },
      },
    })
  })

  it('extracts the DTR offer of the given asset ID instead of the first one', () => {
    const dtrDataset = (id: string) => ({
      '@id': id,
      'dct:type': { '@id': 'https://w3id.org/catenax/taxonomy#DigitalTwinRegistry' },
      'odrl:hasPolicy': { '@id': `offer-${id}`, '@type': 'odrl:Offer', 'odrl:permission': [] },
    })
    const catalog = {
      'dspace:participantId': 'TEST_PARTICIPANT_ID',
      'dcat:dataset': [
        dtrDataset('dtr-1'),
        dtrDataset('dtr-2'),
        { '@id': 'battery-data', 'odrl:hasPolicy': { '@id': 'offer-battery-data', '@type': 'odrl:Offer', 'odrl:permission': [] } },
      ],
    }

    expect(extractDigitalTwinRegistryOffer(catalog).assetId).toBe('dtr-1')
    expect(extractDigitalTwinRegistryOffer(catalog, 'dtr-2')).toMatchObject({
      assetId: 'dtr-2',
      policy: { '@id': 'offer-dtr-2' },
    })
    expect(() => extractDigitalTwinRegistryOffer(catalog, 'dtr-3'))
      .toThrow('Catalog did not contain a Digital Twin Registry dataset')
    // An asset that is no Digital Twin Registry is not negotiated as one
    expect(() => extractDigitalTwinRegistryOffer(catalog, 'battery-data'))
      .toThrow('Catalog did not contain a Digital Twin Registry dataset')
  })

  it.each([
    ['a compacted @id', 'dct:type', { '@id': 'cx-taxo:DigitalTwinRegistry' }],
    ['a string', 'dct:type', 'https://w3id.org/catenax/taxonomy#DigitalTwinRegistry'],
    ['purl:type', 'purl:type', { '@id': 'cx-taxo:DigitalTwinRegistry' }],
  ])('finds a DTR by its asset ID with the type as %s', (_, typeKey, type) => {
    const catalog = {
      'dspace:participantId': 'TEST_PARTICIPANT_ID',
      'dcat:dataset': {
        '@id': 'dtr-1',
        [typeKey]: type,
        'odrl:hasPolicy': { '@id': 'offer-dtr-1', '@type': 'odrl:Offer', 'odrl:permission': [] },
      },
    }

    expect(extractDigitalTwinRegistryOffer(catalog, 'dtr-1').assetId).toBe('dtr-1')
  })

  it('extracts compacted DTR catalog data without JSON-LD prefixes', () => {
    const catalog = {
      participantId: 'TEST_PARTICIPANT_ID',
      dataset: {
        id: 'dtr-asset',
        type: { '@id': 'https://w3id.org/catenax/taxonomy#DigitalTwinRegistry' },
        hasPolicy: {
          '@id': 'offer-1',
          '@type': 'Offer',
          'permission': [],
        },
      },
    }

    expect(extractDigitalTwinRegistryOffer(catalog)).toMatchObject({
      assetId: 'dtr-asset',
      participantId: 'TEST_PARTICIPANT_ID',
      policy: { '@id': 'offer-1' },
    })
    expect(buildEdrContractRequestBody(
      { counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp' },
      extractDigitalTwinRegistryOffer(catalog),
    )).toMatchObject({
      protocol: 'dataspace-protocol-http:2025-1',
      policy: {
        [`${odrlNamespace}assigner`]: { '@id': 'TEST_PARTICIPANT_ID' },
        [`${odrlNamespace}target`]: { '@id': 'dtr-asset' },
      },
    })
  })

  it('keeps the DSP 2025-1 catalog context on the first offered policy', () => {
    const catalogContext = [
      'https://w3id.org/catenax/2025/9/policy/context.jsonld',
      'https://w3id.org/dspace/2025/1/context.jsonld',
    ]
    const catalog = {
      '@context': catalogContext,
      'participantId': 'TEST_PARTICIPANT_ID',
      'dataset': [{
        '@id': 'submodel-asset',
        'hasPolicy': [
          { '@id': 'offer-1', '@type': 'Offer', 'permission': [{ action: 'use' }] },
          { '@id': 'offer-2', '@type': 'Offer' },
        ],
      }],
    }

    expect(buildEdrContractRequestBody(
      { counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp/2025-1' },
      extractSubmodelOffer(catalog, 'submodel-asset'),
    ).policy).toEqual({
      '@context': [null, ...catalogContext, 'https://w3id.org/dspace/2025/1/odrl-profile.jsonld'],
      '@id': 'offer-1',
      '@type': 'Offer',
      'permission': [{ action: 'use' }],
      [`${odrlNamespace}assigner`]: { '@id': 'TEST_PARTICIPANT_ID' },
      [`${odrlNamespace}target`]: { '@id': 'submodel-asset' },
    })
  })

  // Without an asset ID the catalog is filtered by the DTR type and the first DTR is negotiated
  it.each([
    { dtrAssetId: undefined, catalogFilter: { operator: 'like', operandRight: '%https://w3id.org/catenax/taxonomy#DigitalTwinRegistry%' } },
    { dtrAssetId: 'dtr-asset', catalogFilter: { operator: '=', operandRight: 'dtr-asset' } },
  ])('negotiates EDR access, polls until available, and fetches DTR descriptors (dtrAssetId: $dtrAssetId)', async ({ dtrAssetId, catalogFilter }) => {
    const proxy = createProxyConfig()
    const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const urlString = String(url)

      if (urlString.endsWith('/management/v3/catalog/request')) {
        return Response.json({
          'dspace:participantId': 'TEST_PARTICIPANT_ID',
          'dcat:dataset': {
            '@id': 'dtr-asset',
            'dct:type': { '@id': 'https://w3id.org/catenax/taxonomy#DigitalTwinRegistry' },
            'odrl:hasPolicy': {
              '@id': 'offer-1',
              '@type': 'odrl:Offer',
              'odrl:permission': [],
            },
          },
        })
      }

      if (urlString.endsWith('/management/v3/edrs')) {
        return Response.json({ '@id': 'negotiation-1' })
      }

      if (urlString.endsWith('/management/v3/edrs/request')) {
        const requestCount = fetchMock.mock.calls.filter(call => String(call[0]).endsWith('/management/v3/edrs/request')).length
        return Response.json(requestCount === 1
          ? []
          : [{
              '@id': 'transfer-1',
              'transferProcessId': 'transfer-1',
              'assetId': 'dtr-asset',
              'providerId': 'TEST_PARTICIPANT_ID',
              'agreementId': 'agreement-1',
            }])
      }

      if (urlString.endsWith('/management/v3/edrs/transfer-1/dataaddress?auto_refresh=true')) {
        return Response.json({
          endpoint: 'https://counterparty-data.test/data',
          authorization: 'TEST_EDR_AUTHORIZATION',
        })
      }

      if (urlString.startsWith('https://counterparty-data.test/data/shell-descriptors')) {
        expect(init?.headers).toMatchObject({ Authorization: 'TEST_EDR_AUTHORIZATION' })
        return Response.json({ result: [{ id: 'aas-1' }] })
      }

      return Response.json({ error: 'unexpected request' }, { status: 500 })
    })

    const result = await fetchDtrShellDescriptors(proxy, {
      counterPartyId: 'TEST_PARTICIPANT_ID',
      counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp',
      dtrAssetId,
      limit: 50,
    }, {
      fetchFn: fetchMock as typeof fetch,
      pollingIntervalMs: 0,
    })

    const catalogCall = fetchMock.mock.calls.find(call => String(call[0]).endsWith('/management/v3/catalog/request'))
    expect(JSON.parse(String(catalogCall?.[1]?.body)).querySpec.filterExpression).toEqual([
      expect.objectContaining(catalogFilter),
    ])
    expect(result.data).toEqual({ result: [{ id: 'aas-1' }] })
    expect(result.metadata).toMatchObject({
      transferProcessId: 'transfer-1',
      assetId: 'dtr-asset',
      providerId: 'TEST_PARTICIPANT_ID',
      agreementId: 'agreement-1',
      contractNegotiationId: 'negotiation-1',
    })
  })

  it('parses Submodel DSP subprotocolBody values', () => {
    expect(parseSubprotocolBody(
      ' id = submodel-asset ; dspEndpoint = https://counterparty-dsp.test/api/v1/dsp ; extra=value=with-equals ; ignored ',
    )).toEqual({
      id: 'submodel-asset',
      dspEndpoint: 'https://counterparty-dsp.test/api/v1/dsp',
      extra: 'value=with-equals',
    })

    expect(parseSubprotocolBody('')).toEqual({})
  })

  it('extracts Submodel catalog data by asset ID', () => {
    const catalog = {
      'dspace:participantId': 'TEST_PARTICIPANT_ID',
      'dcat:dataset': [
        {
          '@id': 'other-asset',
          'odrl:hasPolicy': { '@id': 'offer-other', '@type': 'odrl:Offer' },
        },
        {
          '@id': 'submodel-asset',
          'odrl:hasPolicy': { '@id': 'offer-submodel', '@type': 'odrl:Offer' },
        },
      ],
    }

    expect(extractSubmodelOffer(catalog, 'submodel-asset')).toMatchObject({
      assetId: 'submodel-asset',
      participantId: 'TEST_PARTICIPANT_ID',
      policy: { '@id': 'offer-submodel' },
    })
  })

  it('extracts compacted Submodel catalog data by asset ID', () => {
    const catalog = {
      participantId: 'TEST_PARTICIPANT_ID',
      dataset: [
        {
          id: 'other-asset',
          hasPolicy: { '@id': 'offer-other', '@type': 'Offer' },
        },
        {
          id: 'submodel-asset',
          hasPolicy: { '@id': 'offer-submodel', '@type': 'Offer' },
        },
      ],
    }

    expect(extractSubmodelOffer(catalog, 'submodel-asset')).toMatchObject({
      assetId: 'submodel-asset',
      participantId: 'TEST_PARTICIPANT_ID',
      policy: { '@id': 'offer-submodel' },
    })
  })

  it('negotiates EDR access and fetches a Submodel through the provider data plane', async () => {
    const proxy = createProxyConfig()
    const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const urlString = String(url)

      if (urlString.endsWith('/management/v3/catalog/request')) {
        // Filtered by asset ID, so the dataset is found beyond the EDC's default limit of 50 datasets, too
        expect(JSON.parse(String(init?.body))).toMatchObject({
          querySpec: { limit: 1, filterExpression: [{ operator: '=', operandRight: 'submodel-asset' }] },
        })
        return Response.json({
          'dspace:participantId': 'TEST_PARTICIPANT_ID',
          'dcat:dataset': {
            '@id': 'submodel-asset',
            'odrl:hasPolicy': {
              '@id': 'offer-submodel',
              '@type': 'odrl:Offer',
              'odrl:permission': [],
            },
          },
        })
      }

      if (urlString.endsWith('/management/v3/edrs')) {
        return Response.json({ '@id': 'submodel-negotiation-1' })
      }

      if (urlString.endsWith('/management/v3/edrs/request')) {
        return Response.json([{
          transferProcessId: 'submodel-transfer-1',
          assetId: 'submodel-asset',
          providerId: 'TEST_PARTICIPANT_ID',
          agreementId: 'submodel-agreement-1',
        }])
      }

      if (urlString.endsWith('/management/v3/edrs/submodel-transfer-1/dataaddress?auto_refresh=true')) {
        return Response.json({
          endpoint: 'https://fresh-data-plane.test/api/public',
          authorization: 'TEST_SUBMODEL_AUTHORIZATION',
        })
      }

      if (urlString === 'https://fresh-data-plane.test/api/public/submodel-asset/submodel') {
        expect(init?.headers).toMatchObject({ Authorization: 'TEST_SUBMODEL_AUTHORIZATION' })
        return Response.json({
          id: 'urn:example:submodel:1',
          idShort: 'TechnicalData',
          submodelElements: [{ modelType: 'Property', idShort: 'temperature', value: '20' }],
        })
      }

      return Response.json({ error: 'unexpected request' }, { status: 500 })
    })

    const result = await fetchSubmodel(proxy, {
      counterPartyId: 'TEST_PARTICIPANT_ID',
      counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp',
      submodelDescriptor: {
        endpoints: [{
          protocolInformation: {
            href: 'https://old-data-plane.test/api/public/submodel-asset/submodel',
            subprotocol: 'DSP',
            subprotocolBody: 'id=submodel-asset;dspEndpoint=https://counterparty-dsp.test/api/v1/dsp',
          },
        }],
      },
    }, {
      fetchFn: fetchMock as typeof fetch,
      pollingIntervalMs: 0,
    })

    expect(result.data).toMatchObject({
      id: 'urn:example:submodel:1',
      submodelElements: [{ idShort: 'temperature' }],
    })
    expect(result.metadata).toMatchObject({
      transferProcessId: 'submodel-transfer-1',
      assetId: 'submodel-asset',
      providerId: 'TEST_PARTICIPANT_ID',
      agreementId: 'submodel-agreement-1',
      contractNegotiationId: 'submodel-negotiation-1',
    })
  })

  it('reuses an existing EDR transfer process when fetching a Submodel', async () => {
    const proxy = createProxyConfig()
    const fetchMock = vi.fn(async (url: string | URL | Request) => {
      const urlString = String(url)

      if (urlString.endsWith('/management/v3/edrs/submodel-transfer-1/dataaddress?auto_refresh=true')) {
        return Response.json({
          endpoint: 'https://fresh-data-plane.test/edr-root',
          authorization: 'TEST_SUBMODEL_AUTHORIZATION',
        })
      }

      if (urlString === 'https://fresh-data-plane.test/edr-root/api/public/submodel-asset/submodel') {
        return Response.json({ id: 'urn:example:submodel:1', submodelElements: [] })
      }

      return Response.json({ error: 'unexpected request' }, { status: 500 })
    })

    const result = await fetchSubmodel(proxy, {
      counterPartyId: 'TEST_PARTICIPANT_ID',
      counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp',
      transferProcessId: 'submodel-transfer-1',
      submodelDescriptor: {
        endpoints: [{
          protocolInformation: {
            href: 'https://old-data-plane.test/api/public/submodel-asset/submodel',
            subprotocol: 'DSP',
            subprotocolBody: 'id=submodel-asset;dspEndpoint=https://counterparty-dsp.test/api/v1/dsp',
          },
        }],
      },
    }, {
      fetchFn: fetchMock as typeof fetch,
    })

    expect(result.metadata).toMatchObject({
      assetId: 'submodel-asset',
      transferProcessId: 'submodel-transfer-1',
    })
    expect(fetchMock).not.toHaveBeenCalledWith(
      'https://consumer-edc.test/management/v3/catalog/request',
      expect.anything(),
    )
  })

  it('rejects Submodel descriptors without complete DSP endpoint data', async () => {
    const proxy = createProxyConfig()

    await expect(fetchSubmodel(proxy, {
      counterPartyId: 'TEST_PARTICIPANT_ID',
      counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp',
      submodelDescriptor: {
        endpoints: [{
          protocolInformation: {
            href: 'https://data-plane.test/submodel',
            subprotocol: 'DSP',
            subprotocolBody: 'dspEndpoint=https://counterparty-dsp.test/api/v1/dsp',
          },
        }],
      },
    })).rejects.toThrow('subprotocolBody.id is required')

    await expect(fetchSubmodel(proxy, {
      counterPartyId: 'TEST_PARTICIPANT_ID',
      counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp',
      submodelDescriptor: {
        endpoints: [{
          protocolInformation: {
            href: 'https://data-plane.test/submodel',
            subprotocol: 'DSP',
            subprotocolBody: 'id=submodel-asset',
          },
        }],
      },
    })).rejects.toThrow('subprotocolBody.dspEndpoint is required')
  })

  it('reports an empty Submodel catalog and EDR timeout as stage-specific errors', async () => {
    const proxy = createProxyConfig()
    const emptyCatalogFetch = vi.fn(async () => Response.json({
      'dspace:participantId': 'TEST_PARTICIPANT_ID',
      'dcat:dataset': [],
    }))

    await expect(fetchSubmodel(proxy, {
      counterPartyId: 'TEST_PARTICIPANT_ID',
      counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp',
      href: 'https://data-plane.test/submodel',
      subprotocolBody: 'id=submodel-asset;dspEndpoint=https://counterparty-dsp.test/api/v1/dsp',
    }, {
      fetchFn: emptyCatalogFetch as typeof fetch,
    })).rejects.toThrow('Catalog did not contain the requested Submodel dataset')

    const timeoutFetch = vi.fn(async (url: string | URL | Request) => {
      const urlString = String(url)
      if (urlString.endsWith('/management/v3/catalog/request')) {
        return Response.json({
          'dspace:participantId': 'TEST_PARTICIPANT_ID',
          'dcat:dataset': {
            '@id': 'submodel-asset',
            'odrl:hasPolicy': { '@id': 'offer-submodel', '@type': 'odrl:Offer' },
          },
        })
      }
      if (urlString.endsWith('/management/v3/edrs')) {
        return Response.json({ '@id': 'submodel-negotiation-1' })
      }
      if (urlString.endsWith('/management/v3/edrs/request')) {
        return Response.json([])
      }
      return Response.json({ error: 'unexpected request' }, { status: 500 })
    })

    await expect(fetchSubmodel(proxy, {
      counterPartyId: 'TEST_PARTICIPANT_ID',
      counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp',
      href: 'https://data-plane.test/submodel',
      subprotocolBody: 'id=submodel-asset;dspEndpoint=https://counterparty-dsp.test/api/v1/dsp',
    }, {
      fetchFn: timeoutFetch as typeof fetch,
      pollingAttempts: 2,
      pollingIntervalMs: 0,
    })).rejects.toThrow('EDC EDR was not available before polling timed out')
  })

  it('keeps the distinct messages of a refused contract negotiation as error details', async () => {
    const proxy = createProxyConfig()
    const fetchMock = vi.fn(async (url: string | URL | Request) => {
      if (String(url).endsWith('/management/v3/catalog/request')) {
        return Response.json({
          'dspace:participantId': 'TEST_PARTICIPANT_ID',
          'dcat:dataset': {
            '@id': 'submodel-asset',
            'odrl:hasPolicy': { '@id': 'offer-submodel', '@type': 'odrl:Offer' },
          },
        })
      }
      return Response.json([
        { message: 'policy/@type was expected to be odrl:Offer', type: 'ValidationFailure' },
        { message: 'policy/assigner is mandatory but missing', type: 'ValidationFailure' },
        { message: 'policy/@type was expected to be odrl:Offer', type: 'ValidationFailure' },
      ], { status: 400 })
    })

    await expect(fetchSubmodel(proxy, {
      counterPartyId: 'TEST_PARTICIPANT_ID',
      href: 'https://data-plane.test/submodel',
      subprotocolBody: 'id=submodel-asset;dspEndpoint=https://counterparty-dsp.test/api/v1/dsp',
    }, {
      fetchFn: fetchMock as typeof fetch,
    })).rejects.toMatchObject({
      message: 'Contract negotiation failed (400)',
      status: 502,
      details: 'policy/@type was expected to be odrl:Offer; policy/assigner is mandatory but missing',
    })
  })

  it('rejects Submodel dataaddress responses without authorization', async () => {
    const proxy = createProxyConfig()
    const fetchMock = vi.fn(async (url: string | URL | Request) => {
      const urlString = String(url)
      if (urlString.endsWith('/management/v3/edrs/submodel-transfer-1/dataaddress?auto_refresh=true')) {
        return Response.json({ endpoint: 'https://fresh-data-plane.test/edr-root' })
      }
      return Response.json({ error: 'unexpected request' }, { status: 500 })
    })

    await expect(fetchSubmodel(proxy, {
      counterPartyId: 'TEST_PARTICIPANT_ID',
      counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp',
      transferProcessId: 'submodel-transfer-1',
      href: 'https://data-plane.test/submodel',
      subprotocolBody: 'id=submodel-asset;dspEndpoint=https://counterparty-dsp.test/api/v1/dsp',
    }, {
      fetchFn: fetchMock as typeof fetch,
    })).rejects.toThrow('EDC dataaddress did not include authorization')
  })

  it('negotiates the push asset and posts the data to the provider data plane', async () => {
    const proxy = createProxyConfig()
    const submodel = { id: 'urn:example:submodel:1', idShort: 'TechnicalData', submodelElements: [] }
    const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const urlString = String(url)

      if (urlString.endsWith('/management/v3/catalog/request')) {
        expect(JSON.parse(String(init?.body))).toMatchObject({
          counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp/2025-1',
          querySpec: {
            filterExpression: [{
              operandLeft: 'https://w3id.org/edc/v0.0.1/ns/id',
              operator: '=',
              operandRight: 'push-asset',
            }],
          },
        })
        return Response.json({
          'dspace:participantId': 'TEST_PARTICIPANT_ID',
          'dcat:dataset': {
            '@id': 'push-asset',
            'odrl:hasPolicy': { '@id': 'offer-push', '@type': 'odrl:Offer' },
          },
        })
      }

      if (urlString.endsWith('/management/v3/edrs')) {
        expect(JSON.parse(String(init?.body)).policy).toMatchObject({
          [`${odrlNamespace}target`]: { '@id': 'push-asset' },
        })
        return Response.json({ '@id': 'push-negotiation-1' })
      }

      if (urlString.endsWith('/management/v3/edrs/request')) {
        if (isCachedEdrLookup(init)) {
          return Response.json([])
        }
        return Response.json([{ transferProcessId: 'push-transfer-1', agreementId: 'push-agreement-1' }])
      }

      if (urlString.endsWith('/management/v3/edrs/push-transfer-1/dataaddress?auto_refresh=true')) {
        return Response.json({
          endpoint: 'https://data-plane.test/api/public',
          authorization: 'TEST_PUSH_AUTHORIZATION',
        })
      }

      if (urlString === 'https://data-plane.test/api/public') {
        expect(init).toMatchObject({
          method: 'POST',
          headers: { 'Authorization': 'TEST_PUSH_AUTHORIZATION', 'Content-Type': 'application/json' },
        })
        expect(JSON.parse(String(init?.body))).toEqual(submodel)
        return Response.json({ received: true }, { status: 201 })
      }

      return Response.json({ error: 'unexpected request' }, { status: 500 })
    })

    const result = await pushData(proxy, {
      counterPartyId: 'TEST_PARTICIPANT_ID',
      counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp',
      assetId: 'push-asset',
      data: submodel,
    }, {
      fetchFn: fetchMock as typeof fetch,
      pollingIntervalMs: 0,
    })

    expect(result.status).toBe(201)
    expect(result.data).toEqual({ received: true })
    expect(result.metadata).toMatchObject({
      assetId: 'push-asset',
      providerId: 'TEST_PARTICIPANT_ID',
      agreementId: 'push-agreement-1',
      contractNegotiationId: 'push-negotiation-1',
      transferProcessId: 'push-transfer-1',
    })
  })

  it.each([
    ['while looking up a cached EDR', 'cached EDR lookup', 0],
    ['while polling the EDR', 'EDR polling', 1],
    ['after the data address lookup', 'data address lookup', 1],
  ])('stops a data push when the client is gone %s', async (_when, abortAfterStep, expectedEdrPolls) => {
    const clientGone = new AbortController()
    let edrPolls = 0
    const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const urlString = String(url)
      let response = Response.json({ error: 'unexpected request' }, { status: 500 })
      let step = ''

      if (urlString.endsWith('/management/v3/catalog/request')) {
        response = Response.json({
          'dspace:participantId': 'TEST_PARTICIPANT_ID',
          'dcat:dataset': { '@id': 'push-asset', 'odrl:hasPolicy': { '@id': 'offer-push' } },
        })
      } else if (urlString.endsWith('/management/v3/edrs')) {
        response = Response.json({ '@id': 'push-negotiation-1' })
      } else if (urlString.endsWith('/management/v3/edrs/request') && isCachedEdrLookup(init)) {
        step = 'cached EDR lookup'
        response = Response.json([])
      } else if (urlString.endsWith('/management/v3/edrs/request')) {
        step = 'EDR polling'
        edrPolls++
        // The EDR shows up late: without the abort, the second attempt would find it and push
        response = Response.json(edrPolls === 1 && abortAfterStep === step ? [] : [{ transferProcessId: 'push-transfer-1' }])
      } else if (urlString.endsWith('/management/v3/edrs/push-transfer-1/dataaddress?auto_refresh=true')) {
        step = 'data address lookup'
        response = Response.json({ endpoint: 'https://data-plane.test/api/public', authorization: 'TEST_PUSH_AUTHORIZATION' })
      } else if (urlString === 'https://data-plane.test/api/public') {
        response = Response.json({ received: true })
      }

      if (step === abortAfterStep) {
        clientGone.abort(new DOMException('client gone', 'AbortError'))
      }
      return response
    })

    await expect(pushData(createProxyConfig(), {
      counterPartyId: 'TEST_PARTICIPANT_ID',
      counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp',
      assetId: 'push-asset',
      data: { id: 'urn:example:submodel:1' },
    }, {
      fetchFn: fetchMock as typeof fetch,
      pollingIntervalMs: 60_000, // The aborted delay ends at once
      signal: clientGone.signal,
    })).rejects.toMatchObject({ name: 'AbortError' })

    expect(edrPolls).toBe(expectedEdrPolls)
    expect(fetchMock).not.toHaveBeenCalledWith('https://data-plane.test/api/public', expect.anything())
  })

  it('rejects data pushes without asset ID or data and reports failures of the data plane', async () => {
    const proxy = createProxyConfig()
    const request = {
      counterPartyId: 'TEST_PARTICIPANT_ID',
      counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp',
      assetId: 'push-asset',
      data: { id: 'urn:example:aas:1' },
    }

    await expect(pushData(proxy, { ...request, assetId: ' ' })).rejects.toThrow('assetId is required for EDC data push')
    await expect(pushData(proxy, { ...request, data: undefined })).rejects.toThrow('data is required for EDC data push')

    const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const urlString = String(url)
      if (urlString.endsWith('/management/v3/edrs/push-transfer-1/dataaddress?auto_refresh=true')) {
        return Response.json({ endpoint: 'https://data-plane.test/api/public', authorization: 'TEST_PUSH_AUTHORIZATION' })
      }
      if (urlString.endsWith('/management/v3/catalog/request')) {
        return Response.json({
          'dspace:participantId': 'TEST_PARTICIPANT_ID',
          'dcat:dataset': { '@id': 'push-asset', 'odrl:hasPolicy': { '@id': 'offer-push' } },
        })
      }
      if (urlString.endsWith('/management/v3/edrs')) {
        return Response.json({ '@id': 'push-negotiation-1' })
      }
      if (urlString.endsWith('/management/v3/edrs/request')) {
        if (isCachedEdrLookup(init)) {
          return Response.json([])
        }
        return Response.json([{ transferProcessId: 'push-transfer-1' }])
      }
      return Response.json({ error: 'rejected' }, { status: 400 })
    })

    await expect(pushData(proxy, request, {
      fetchFn: fetchMock as typeof fetch,
      pollingIntervalMs: 0,
    })).rejects.toThrow('Data plane push failed (400)')
  })

  it('negotiates the asset and fetches the data from the provider data plane', async () => {
    const proxy = createProxyConfig()
    const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const urlString = String(url)

      if (urlString.endsWith('/management/v3/catalog/request')) {
        expect(JSON.parse(String(init?.body))).toMatchObject({
          querySpec: { filterExpression: [{ operandRight: 'data-asset' }] },
        })
        return Response.json({
          'dspace:participantId': 'TEST_PARTICIPANT_ID',
          'dcat:dataset': { '@id': 'data-asset', 'odrl:hasPolicy': { '@id': 'offer-data' } },
        })
      }
      if (urlString.endsWith('/management/v3/edrs')) {
        return Response.json({ '@id': 'data-negotiation-1' })
      }
      if (urlString.endsWith('/management/v3/edrs/request')) {
        if (isCachedEdrLookup(init)) {
          return Response.json([])
        }
        return Response.json([{ transferProcessId: 'data-transfer-1' }])
      }
      if (urlString.endsWith('/management/v3/edrs/data-transfer-1/dataaddress?auto_refresh=true')) {
        return Response.json({ endpoint: 'https://data-plane.test/api/public', authorization: 'TEST_DATA_AUTHORIZATION' })
      }
      if (urlString === 'https://data-plane.test/api/public') {
        expect(init).toMatchObject({ method: 'GET', headers: { Authorization: 'TEST_DATA_AUTHORIZATION' } })
        return Response.json({ temperature: 42 })
      }

      return Response.json({ error: 'unexpected request' }, { status: 500 })
    })
    const request = {
      counterPartyId: 'TEST_PARTICIPANT_ID',
      counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp',
      assetId: 'data-asset',
    }

    const result = await fetchData(proxy, request, { fetchFn: fetchMock as typeof fetch, pollingIntervalMs: 0 })

    expect(result.data).toEqual({ temperature: 42 })
    expect(result.metadata).toMatchObject({
      assetId: 'data-asset',
      contractNegotiationId: 'data-negotiation-1',
      transferProcessId: 'data-transfer-1',
    })
    await expect(fetchData(proxy, { ...request, assetId: ' ' })).rejects.toThrow('assetId is required for EDC data fetch')
  })

  /** Answers the negotiation of `data-asset` with an EDR for the given data plane endpoint. */
  function createDataPlaneFetchMock (endpoint: string, dataPlane: (init?: RequestInit) => Promise<Response>) {
    return vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const urlString = String(url)
      if (urlString.endsWith('/management/v3/catalog/request')) {
        return Response.json({
          'dspace:participantId': 'TEST_PARTICIPANT_ID',
          'dcat:dataset': { '@id': 'data-asset', 'odrl:hasPolicy': { '@id': 'offer-data' } },
        })
      }
      if (urlString.endsWith('/management/v3/edrs')) {
        return Response.json({ '@id': 'data-negotiation-1' })
      }
      if (urlString.endsWith('/management/v3/edrs/request')) {
        if (isCachedEdrLookup(init)) {
          return Response.json([])
        }
        return Response.json([{ transferProcessId: 'data-transfer-1' }])
      }
      if (urlString.endsWith('/management/v3/edrs/data-transfer-1/dataaddress?auto_refresh=true')) {
        return Response.json({ endpoint, authorization: 'TEST_DATA_AUTHORIZATION' })
      }
      if (urlString.startsWith(endpoint)) {
        return dataPlane(init)
      }
      return Response.json({ error: 'unexpected request' }, { status: 500 })
    })
  }

  const dataRequest = {
    counterPartyId: 'TEST_PARTICIPANT_ID',
    counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp',
    assetId: 'data-asset',
  }

  it('refuses data plane endpoints of an EDR outside the data plane allowlist', async () => {
    const metadataServiceAddress = 'http' + '://169.254.169.254/latest/meta-data'
    const dataPlane = vi.fn(async () => Response.json({ secret: 'INTERNAL' }))
    const fetchMock = createDataPlaneFetchMock(metadataServiceAddress, dataPlane)

    await expect(fetchData(createProxyConfig(), dataRequest, { fetchFn: fetchMock as typeof fetch, pollingIntervalMs: 0 }))
      .rejects
      .toMatchObject({
        status: 502,
        code: 'DATA_PLANE_ADDRESS_NOT_ALLOWED',
        details: expect.stringContaining('169.254.169.254'),
      })
    await expect(pushData(
      createProxyConfig(),
      { ...dataRequest, data: { id: 'submodel' } },
      { fetchFn: fetchMock as typeof fetch, pollingIntervalMs: 0 },
    )).rejects.toMatchObject({ status: 502, code: 'DATA_PLANE_ADDRESS_NOT_ALLOWED' })
    expect(dataPlane).not.toHaveBeenCalled()
  })

  it('does not follow redirects of the data plane', async () => {
    const dataPlane = vi.fn(async () => new Response(null, { status: 302, headers: { Location: 'https://internal.test/secret?token=1' } }))
    const fetchMock = createDataPlaneFetchMock('https://data-plane.test/api/public', dataPlane)

    const request = fetchData(createProxyConfig(), dataRequest, { fetchFn: fetchMock as typeof fetch, pollingIntervalMs: 0 })
    await expect(request).rejects.toMatchObject({
      status: 502,
      code: 'DATA_PLANE_REDIRECT_REFUSED',
      message: 'Data plane redirect was not followed (302)',
      details: expect.stringContaining('redirected to https://internal.test.'),
    })
    await expect(request).rejects.not.toMatchObject({ details: expect.stringContaining('token') })
    expect(dataPlane).toHaveBeenCalledWith(expect.objectContaining({ redirect: 'manual' }))
  })

  it('reports a data plane body that is not valid JSON as a failed data plane request', async () => {
    const htmlWithJsonContentType = (status: number) => async () => new Response(
      '<html><body>Internal Server Error</body></html>',
      { status, headers: { 'Content-Type': 'application/json' } },
    )
    const options = (status: number) => ({
      fetchFn: createDataPlaneFetchMock('https://data-plane.test/api/public', htmlWithJsonContentType(status)) as typeof fetch,
      pollingIntervalMs: 0,
    })

    // A failed status wins over the body, which isn't parsed at all
    await expect(fetchData(createProxyConfig(), dataRequest, options(500)))
      .rejects
      .toMatchObject({ status: 502, message: 'Data plane fetch failed (500)' })
    await expect(fetchData(createProxyConfig(), dataRequest, options(200)))
      .rejects
      .toMatchObject({ status: 502, message: 'Data plane fetch failed (invalid JSON response)' })
    await expect(pushData(createProxyConfig(), { ...dataRequest, data: { id: 'submodel' } }, options(200)))
      .rejects
      .toMatchObject({ status: 502, message: 'Data plane push failed (invalid JSON response)' })
  })

  it('ends data plane requests after the request timeout', async () => {
    const dataPlane = vi.fn((init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })))
    }))
    const fetchMock = createDataPlaneFetchMock('https://data-plane.test/api/public', dataPlane)

    await expect(fetchData(
      { ...createProxyConfig(), requestTimeoutMs: 10 },
      dataRequest,
      { fetchFn: fetchMock as typeof fetch, pollingIntervalMs: 0 },
    )).rejects.toMatchObject({ name: 'AbortError' })
  })

  it('reports a binary data plane response as a failed data plane request instead of garbling it', async () => {
    // The start of a PDF: its second line holds bytes that are no UTF-8
    const pdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2D, 0x31, 0x2E, 0x37, 0x0A, 0x25, 0xE2, 0xE3, 0xCF, 0xD3, 0x0A])
    const options = (status: number) => ({
      fetchFn: createDataPlaneFetchMock(
        'https://data-plane.test/api/public',
        async () => new Response(pdf, { status, headers: { 'Content-Type': 'application/pdf' } }),
      ) as typeof fetch,
      pollingIntervalMs: 0,
    })

    await expect(fetchData(createProxyConfig(), dataRequest, options(200)))
      .rejects
      .toMatchObject({ status: 502, code: 'DATA_PLANE_RESPONSE_NOT_TEXT', message: 'Data plane fetch failed (binary response)' })
    // A failed status still wins over the body
    await expect(fetchData(createProxyConfig(), dataRequest, options(500)))
      .rejects
      .toMatchObject({ status: 502, message: 'Data plane fetch failed (500)' })
  })

  it('decodes text of a data plane in the charset it declares', async () => {
    // "Grüße" in ISO-8859-1, which is no valid UTF-8
    const latin1 = new Uint8Array([0x47, 0x72, 0xFC, 0xDF, 0x65])
    const options = (contentType: string) => ({
      fetchFn: createDataPlaneFetchMock(
        'https://data-plane.test/api/public',
        async () => new Response(latin1, { headers: { 'Content-Type': contentType } }),
      ) as typeof fetch,
      pollingIntervalMs: 0,
    })

    await expect(fetchData(createProxyConfig(), dataRequest, options('text/csv; charset="ISO-8859-1"')))
      .resolves
      .toMatchObject({ data: 'Grüße' })
    await expect(fetchData(createProxyConfig(), dataRequest, options('text/csv')))
      .rejects
      .toMatchObject({ status: 502, code: 'DATA_PLANE_RESPONSE_NOT_TEXT', message: 'Data plane fetch failed (binary response)' })
    await expect(fetchData(createProxyConfig(), dataRequest, options('text/csv; charset=x-unknown')))
      .rejects
      .toMatchObject({ status: 502, code: 'DATA_PLANE_RESPONSE_NOT_TEXT', message: 'Data plane fetch failed (unsupported charset)' })
  })

  it('decodes UTF-8 text of a data plane split across chunks', async () => {
    const text = new TextEncoder().encode('Grüße')
    const dataPlane = vi.fn(async () => new Response(new ReadableStream<Uint8Array>({
      start (controller) {
        // Splits the two bytes of the ü
        controller.enqueue(text.slice(0, 3))
        controller.enqueue(text.slice(3))
        controller.close()
      },
    }), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } }))
    const fetchMock = createDataPlaneFetchMock('https://data-plane.test/api/public', dataPlane)

    await expect(fetchData(createProxyConfig(), dataRequest, { fetchFn: fetchMock as typeof fetch, pollingIntervalMs: 0 }))
      .resolves
      .toMatchObject({ status: 200, data: 'Grüße' })
  })

  it('stops reading a data plane response after 16 MiB', async () => {
    const chunk = new Uint8Array(1024 * 1024).fill(0x61)
    let readChunks = 0
    // An endless body without Content-Length, e.g. a large file of the partner
    const dataPlane = vi.fn(async () => new Response(new ReadableStream<Uint8Array>({
      pull (controller) {
        readChunks++
        controller.enqueue(chunk)
      },
    }), { headers: { 'Content-Type': 'application/octet-stream' } }))
    const fetchMock = createDataPlaneFetchMock('https://data-plane.test/api/public', dataPlane)

    await expect(fetchData(createProxyConfig(), dataRequest, { fetchFn: fetchMock as typeof fetch, pollingIntervalMs: 0 }))
      .rejects
      .toMatchObject({ status: 502, code: 'DATA_PLANE_RESPONSE_TOO_LARGE', message: 'Data plane response is too large' })
    expect(readChunks).toBeLessThan(20)
  })

  it('rejects a data plane response with a Content-Length above 16 MiB without reading it', async () => {
    const body = { cancel: vi.fn(), getReader: vi.fn() }
    const dataPlane = vi.fn(async () => ({
      status: 200,
      ok: true,
      headers: new Headers({ 'Content-Length': String(16 * 1024 * 1024 + 1) }),
      body,
    }) as unknown as Response)
    const fetchMock = createDataPlaneFetchMock('https://data-plane.test/api/public', dataPlane)

    await expect(pushData(
      createProxyConfig(),
      { ...dataRequest, data: { id: 'submodel' } },
      { fetchFn: fetchMock as typeof fetch, pollingIntervalMs: 0 },
    )).rejects.toMatchObject({ status: 502, code: 'DATA_PLANE_RESPONSE_TOO_LARGE' })
    expect(body.cancel).toHaveBeenCalled()
    expect(body.getReader).not.toHaveBeenCalled()
  })
  it.each([
    ['fetch', 'GET'],
    ['push', 'POST'],
  ] as const)('reuses the newest refreshable EDR of the asset for a data %s instead of negotiating', async (transfer, method) => {
    const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const urlString = String(url)
      if (urlString.endsWith('/management/v3/edrs/request')) {
        expect(JSON.parse(String(init?.body))).toEqual(buildCachedEdrQueryBody('data-asset', 'TEST_PARTICIPANT_ID'))
        return Response.json([
          { transferProcessId: 'expired-transfer', assetId: 'data-asset', providerId: 'TEST_PARTICIPANT_ID' },
          {
            transferProcessId: 'cached-transfer',
            assetId: 'data-asset',
            providerId: 'TEST_PARTICIPANT_ID',
            agreementId: 'cached-agreement',
            contractNegotiationId: 'cached-negotiation',
          },
        ])
      }
      if (urlString.endsWith('/management/v3/edrs/expired-transfer/dataaddress?auto_refresh=true')) {
        return Response.json([{ message: 'Token refresh failed' }], { status: 400 })
      }
      if (urlString.endsWith('/management/v3/edrs/cached-transfer/dataaddress?auto_refresh=true')) {
        return Response.json({ endpoint: 'https://data-plane.test/api/public', authorization: 'TEST_CACHED_AUTHORIZATION' })
      }
      if (urlString === 'https://data-plane.test/api/public') {
        expect(init).toMatchObject({ method, headers: { Authorization: 'TEST_CACHED_AUTHORIZATION' } })
        return Response.json({ received: true })
      }
      return Response.json({ error: 'unexpected request' }, { status: 500 })
    })
    const options = { fetchFn: fetchMock as typeof fetch, pollingIntervalMs: 0 }

    const result = transfer === 'fetch'
      ? await fetchData(createProxyConfig(), dataRequest, options)
      : await pushData(createProxyConfig(), { ...dataRequest, data: { id: 'submodel' } }, options)

    expect(result.data).toEqual({ received: true })
    expect(result.metadata).toEqual({
      assetId: 'data-asset',
      providerId: 'TEST_PARTICIPANT_ID',
      agreementId: 'cached-agreement',
      contractNegotiationId: 'cached-negotiation',
      transferProcessId: 'cached-transfer',
    })
    expect(fetchMock).not.toHaveBeenCalledWith(expect.stringMatching(/\/v3\/(catalog\/request|edrs)$/), expect.anything())
  })

  it('negotiates the asset when no cached EDR can be refreshed anymore', async () => {
    const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const urlString = String(url)
      if (urlString.endsWith('/management/v3/catalog/request')) {
        return Response.json({
          'dspace:participantId': 'TEST_PARTICIPANT_ID',
          'dcat:dataset': { '@id': 'data-asset', 'odrl:hasPolicy': { '@id': 'offer-data' } },
        })
      }
      if (urlString.endsWith('/management/v3/edrs')) {
        return Response.json({ '@id': 'data-negotiation-1' })
      }
      if (urlString.endsWith('/management/v3/edrs/request')) {
        return Response.json([isCachedEdrLookup(init)
          ? { transferProcessId: 'terminated-transfer', assetId: 'data-asset', providerId: 'TEST_PARTICIPANT_ID' }
          : { transferProcessId: 'data-transfer-1' }])
      }
      if (urlString.endsWith('/management/v3/edrs/terminated-transfer/dataaddress?auto_refresh=true')) {
        return Response.json([{ message: 'Transfer process terminated-transfer is TERMINATED' }], { status: 409 })
      }
      if (urlString.endsWith('/management/v3/edrs/data-transfer-1/dataaddress?auto_refresh=true')) {
        return Response.json({ endpoint: 'https://data-plane.test/api/public', authorization: 'TEST_DATA_AUTHORIZATION' })
      }
      if (urlString === 'https://data-plane.test/api/public') {
        return Response.json({ temperature: 42 })
      }
      return Response.json({ error: 'unexpected request' }, { status: 500 })
    })

    const result = await fetchData(createProxyConfig(), dataRequest, { fetchFn: fetchMock as typeof fetch, pollingIntervalMs: 0 })

    expect(result.data).toEqual({ temperature: 42 })
    expect(result.metadata).toMatchObject({ contractNegotiationId: 'data-negotiation-1', transferProcessId: 'data-transfer-1' })
  })

  /** A fetch of the EDC that negotiates `data-asset` as `data-negotiation-1`, with the answer of the cached EDR lookup given */
  function negotiatingFetch (cachedEdrLookup: () => Response | Promise<Response>, dataAddresses: Record<string, () => Response | Promise<Response>> = {}) {
    return vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const urlString = String(url)
      if (urlString.endsWith('/management/v3/edrs/request') && isCachedEdrLookup(init)) {
        return cachedEdrLookup()
      }
      if (urlString.endsWith('/management/v3/catalog/request')) {
        return Response.json({
          'dspace:participantId': 'TEST_PARTICIPANT_ID',
          'dcat:dataset': { '@id': 'data-asset', 'odrl:hasPolicy': { '@id': 'offer-data' } },
        })
      }
      if (urlString.endsWith('/management/v3/edrs')) {
        return Response.json({ '@id': 'data-negotiation-1' })
      }
      if (urlString.endsWith('/management/v3/edrs/request')) {
        return Response.json([{ transferProcessId: 'data-transfer-1', contractNegotiationId: 'data-negotiation-1', assetId: 'data-asset' }])
      }
      const transferProcessId = urlString.match(/\/management\/v3\/edrs\/([^/]+)\/dataaddress/)?.[1]
      if (transferProcessId && dataAddresses[transferProcessId]) {
        return dataAddresses[transferProcessId]()
      }
      if (transferProcessId === 'data-transfer-1') {
        return Response.json({ endpoint: 'https://data-plane.test/api/public', authorization: 'TEST_DATA_AUTHORIZATION' })
      }
      if (urlString === 'https://data-plane.test/api/public') {
        return Response.json({ temperature: 42 })
      }
      return Response.json({ error: 'unexpected request' }, { status: 500 })
    })
  }

  it.each([
    ['refused', () => Response.json([{ message: 'Invalid query' }], { status: 400 }), '400: Invalid query'],
    ['unreachable', () => Promise.reject(new TypeError('fetch failed')), '500: fetch failed'],
    ['timed out', () => Promise.reject(new DOMException('The operation was aborted', 'AbortError')), 'Request to EDC timed out'],
  ])('negotiates the asset when the lookup of cached EDRs is %s, and warns', async (_, cachedEdrLookup, reason) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const fetchMock = negotiatingFetch(cachedEdrLookup)

    const result = await fetchData(createProxyConfig(), dataRequest, { fetchFn: fetchMock as typeof fetch, pollingIntervalMs: 0 })

    expect(result.metadata).toMatchObject({ contractNegotiationId: 'data-negotiation-1', transferProcessId: 'data-transfer-1' })
    expect(warn).toHaveBeenCalledWith(expect.stringContaining(`EDR lookup of EDC proxy "default" failed (${reason}), negotiating the asset instead`))
    vi.restoreAllMocks()
  })

  it('skips cached EDRs of another asset or provider, and those that don\'t name them', async () => {
    const fetchMock = negotiatingFetch(() => Response.json([
      { transferProcessId: 'other-asset', assetId: 'other-asset', providerId: 'TEST_PARTICIPANT_ID' },
      { transferProcessId: 'other-provider', assetId: 'data-asset', providerId: 'OTHER_PARTICIPANT_ID' },
      { transferProcessId: 'unnamed' },
    ]))

    const result = await fetchData(createProxyConfig(), dataRequest, { fetchFn: fetchMock as typeof fetch, pollingIntervalMs: 0 })

    expect(result.metadata).toMatchObject({ contractNegotiationId: 'data-negotiation-1', transferProcessId: 'data-transfer-1' })
    expect(fetchMock).not.toHaveBeenCalledWith(expect.stringMatching(/\/edrs\/(other-asset|other-provider|unnamed)\//), expect.anything())
  })

  it('tries the next cached EDR when refreshing one times out', async () => {
    const fetchMock = negotiatingFetch(
      () => Response.json([
        { transferProcessId: 'slow-transfer', assetId: 'data-asset', providerId: 'TEST_PARTICIPANT_ID' },
        { transferProcessId: 'cached-transfer', assetId: 'data-asset', providerId: 'TEST_PARTICIPANT_ID' },
      ]),
      {
        // The timeout of a single EDC request aborts it, but not the transfer
        'slow-transfer': () => Promise.reject(new DOMException('The operation was aborted', 'AbortError')),
        'cached-transfer': () => Response.json({ endpoint: 'https://data-plane.test/api/public', authorization: 'TEST_CACHED_AUTHORIZATION' }),
      },
    )

    const result = await fetchData(createProxyConfig(), dataRequest, { fetchFn: fetchMock as typeof fetch, pollingIntervalMs: 0 })

    expect(result.metadata).toMatchObject({ transferProcessId: 'cached-transfer' })
    expect(fetchMock).not.toHaveBeenCalledWith(expect.stringMatching(/\/v3\/edrs$/), expect.anything())
  })

  it('takes only the EDR of the negotiation and asset when polling after a negotiation', async () => {
    const fetchMock = negotiatingFetch(() => Response.json([]))
    const negotiatedFetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      if (String(url).endsWith('/management/v3/edrs/request') && !isCachedEdrLookup(init)) {
        return Response.json([
          { transferProcessId: 'other-negotiation', contractNegotiationId: 'data-negotiation-0', assetId: 'data-asset' },
          { transferProcessId: 'other-asset', contractNegotiationId: 'data-negotiation-1', assetId: 'other-asset' },
          { transferProcessId: 'data-transfer-1', contractNegotiationId: 'data-negotiation-1', assetId: 'data-asset' },
        ])
      }
      return fetchMock(url, init)
    })

    const result = await fetchData(createProxyConfig(), dataRequest, { fetchFn: negotiatedFetch as typeof fetch, pollingIntervalMs: 0 })

    expect(result.metadata).toMatchObject({ transferProcessId: 'data-transfer-1' })
  })

  it('checks the partner of a data transfer before looking up a cached EDR', async () => {
    const fetchMock = vi.fn(async () => Response.json([{ transferProcessId: 'cached-transfer' }]))
    const options = { fetchFn: fetchMock as typeof fetch }

    await expect(fetchData(createProxyConfig(), { ...dataRequest, counterPartyAddress: 'https://other-dsp.test/api/v1/dsp' }, options))
      .rejects
      .toMatchObject({
        status: 400,
        code: 'EDC_COUNTER_PARTY_ADDRESS_NOT_ALLOWED',
        message: 'counterPartyAddress is not allowed by the EDC proxy allowlist',
      })
    await expect(fetchData(createProxyConfig(), { ...dataRequest, counterPartyId: ' ' }, options))
      .rejects
      .toThrow('counterPartyId is required for EDC data fetch')
    await expect(pushData(createProxyConfig(), { ...dataRequest, counterPartyAddress: '', data: { id: 'submodel' } }, options))
      .rejects
      .toThrow('counterPartyAddress is required for EDC data push')
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('EDC BFF DSP version lookup', () => {
  const partnerWellKnown = 'https://counterparty-dsp.test/api/v1/dsp/.well-known/dspace-version'
  const ownWellKnown = 'https://consumer-dsp.test/api/v1/dsp/.well-known/dspace-version'
  const tractusx012Versions = {
    protocolVersions: [
      { version: 'v0.8', path: '/', binding: 'HTTPS' },
      { version: '2025-1', path: '/2025-1', binding: 'HTTPS' },
    ],
  }
  // tractusx-edc 0.10 lists no binding
  const tractusx010Versions = {
    protocolVersions: [{ version: 'v0.8', path: '/' }, { version: '2024/1', path: '/2024/1' }],
  }
  const tractusx011Versions = {
    protocolVersions: [
      { version: 'v0.8', path: '/', binding: 'HTTPS' },
      { version: '2025-1', path: '/2025-1', binding: 'HTTPS' },
      { version: '2024/1', path: '/2024/1', binding: 'HTTPS' },
    ],
  }
  const dsp2024OnlyVersions = { protocolVersions: [{ version: '2024/1', path: '/2024/1', binding: 'HTTPS' }] }

  /** A fetch that serves the given well-known responses and answers 404 to everything else */
  function wellKnownFetch (responses: Record<string, unknown>) {
    return vi.fn(async (url: string | URL | Request) => {
      const body = responses[String(url)]
      return body === undefined ? new Response('Not found', { status: 404 }) : Response.json(body)
    })
  }

  it('picks the newest DSP version the partner lists, with its path and protocol', async () => {
    const fetchMock = wellKnownFetch({ [`${partnerWellKnown}?tenant=a`]: tractusx011Versions })

    await expect(resolveDspParams(createProxyConfig(), ' https://counterparty-dsp.test/api/v1/dsp/?tenant=a ', fetchMock))
      .resolves
      .toEqual({
        counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp/2025-1?tenant=a',
        protocol: 'dataspace-protocol-http:2025-1',
      })
    expect(fetchMock).toHaveBeenCalledWith(`${partnerWellKnown}?tenant=a`, expect.objectContaining({ redirect: 'error' }))
  })

  it('prefers DSP v0.8 to 2024/1 and takes 2024/1 only as the last common version', async () => {
    // tractusx-edc 0.10 can't read the tokens of 0.11 in DSP 2024/1
    const proxy = { ...createProxyConfig(), dspEndpoint: 'https://consumer-dsp.test/api/v1/dsp' }
    const v08 = { counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp', protocol: 'dataspace-protocol-http' }
    const dsp2024 = { counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp/2024/1', protocol: 'dataspace-protocol-http:2024/1' }

    for (const [partner, own, expected] of [
      [tractusx010Versions, tractusx011Versions, v08],
      [tractusx011Versions, tractusx010Versions, v08],
      [dsp2024OnlyVersions, tractusx011Versions, dsp2024],
    ] as const) {
      const fetchMock = wellKnownFetch({ [partnerWellKnown]: partner, [ownWellKnown]: own })
      await expect(resolveDspParams({ ...proxy }, 'https://counterparty-dsp.test/api/v1/dsp', fetchMock)).resolves.toEqual(expected)
    }
  })

  it('picks the newest DSP version the own connector speaks as well', async () => {
    const proxy = { ...createProxyConfig(), dspEndpoint: 'https://consumer-dsp.test/api/v1/dsp' }
    const fetchMock = wellKnownFetch({ [partnerWellKnown]: tractusx012Versions, [ownWellKnown]: tractusx010Versions })

    await expect(resolveDspParams(proxy, 'https://counterparty-dsp.test/api/v1/dsp', fetchMock)).resolves.toEqual({
      counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp',
      protocol: 'dataspace-protocol-http',
    })
  })

  it('looks for the versions above a versioned DSP address', async () => {
    const fetchMock = wellKnownFetch({ [partnerWellKnown]: tractusx012Versions })

    for (const address of ['https://counterparty-dsp.test/api/v1/dsp/2025-1', 'https://counterparty-dsp.test/api/v1/dsp/v0.8']) {
      await expect(resolveDspParams(createProxyConfig(), address, fetchMock)).resolves.toEqual({
        counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp/2025-1',
        protocol: 'dataspace-protocol-http:2025-1',
      })
    }
    // Only the address itself and the allowed address above it: `/api/v1` is off the allowlist
    expect(fetchMock.mock.calls.map(call => String(call[0]))).toEqual([
      'https://counterparty-dsp.test/api/v1/dsp/2025-1/.well-known/dspace-version',
      partnerWellKnown,
      'https://counterparty-dsp.test/api/v1/dsp/v0.8/.well-known/dspace-version',
      partnerWellKnown,
    ])
  })

  it('takes a version path the partner does not list for one above its DSP address', async () => {
    const fetchMock = wellKnownFetch({ [partnerWellKnown]: { protocolVersions: [{ version: 'v0.8', path: '/' }] } })

    for (const versionPath of ['/2025-1', '/2024/1']) {
      await expect(resolveDspParams(createProxyConfig(), `https://counterparty-dsp.test/api/v1/dsp${versionPath}`, fetchMock))
        .resolves
        .toEqual({ counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp', protocol: 'dataspace-protocol-http' })
    }
  })

  it('picks no DSP version without usable versions of the partner', async () => {
    const ownOnlyProxy = { ...createProxyConfig(), dspEndpoint: 'https://consumer-dsp.test/api/v1/dsp' }

    for (const [proxy, fetchMock] of [
      [createProxyConfig(), wellKnownFetch({})],
      [createProxyConfig(), vi.fn(async () => new Response('<html>', { headers: { 'content-type': 'text/html' } }))],
      [createProxyConfig(), wellKnownFetch({ [partnerWellKnown]: { protocolVersions: [{ version: '2025-1', path: '/2025-1', binding: 'WSS' }] } })],
      [createProxyConfig(), wellKnownFetch({ [partnerWellKnown]: { protocolVersions: [{ version: '2025-1', path: '/../../x' }] } })],
      [ownOnlyProxy, wellKnownFetch({ [partnerWellKnown]: { protocolVersions: [{ version: '2025-1', path: '/2025-1' }] }, [ownWellKnown]: tractusx010Versions })],
    ] as const) {
      await expect(resolveDspParams(proxy, 'https://counterparty-dsp.test/api/v1/dsp', fetchMock)).resolves.toBeUndefined()
    }
  })

  it('stops looking when the partner cannot be reached and caches the result per proxy', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const proxy = createProxyConfig()
    const fetchMock = vi.fn(async () => {
      throw new TypeError('fetch failed')
    })

    try {
      for (let request = 0; request < 2; request++) {
        await expect(resolveDspParams(proxy, 'https://counterparty-dsp.test/api/v1/dsp/2025-1', fetchMock)).resolves.toBeUndefined()
      }
      expect(fetchMock).toHaveBeenCalledTimes(1)
      expect(warn).toHaveBeenCalledTimes(1)

      // A new proxy config has a cache of its own
      await resolveDspParams(createProxyConfig(), 'https://counterparty-dsp.test/api/v1/dsp/2025-1', fetchMock)
      expect(fetchMock).toHaveBeenCalledTimes(2)
    } finally {
      warn.mockRestore()
    }
  })

  /** A fetch without well-known endpoints, whose EDC answers the catalog request in the given protocols only */
  function catalogFetch (answeredProtocols: string[], failure = 'No provider dispatcher registered for protocol') {
    const catalogRequests: DspParams[] = []
    const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      if (!String(url).endsWith('/management/v3/catalog/request')) {
        return new Response('Not found', { status: 404 })
      }
      const { counterPartyAddress, protocol } = JSON.parse(String(init?.body))
      catalogRequests.push({ counterPartyAddress, protocol })
      return answeredProtocols.includes(protocol)
        ? Response.json({ '@type': 'dcat:Catalog' })
        : Response.json([{ message: `${failure}: ${protocol}`, type: 'BadGateway' }], { status: 502 })
    })
    return { fetchMock, catalogRequests }
  }
  const catalogBody = buildCatalogRequestBody(createProxyConfig(), { counterPartyId: 'TEST_COUNTERPARTY_ID', counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp' })
  const dsp2025 = { counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp/2025-1?tenant=a', protocol: 'dataspace-protocol-http:2025-1' }
  const dsp08 = { counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp?tenant=a', protocol: 'dataspace-protocol-http' }

  it.each(['', '/2025-1', '/v0.8', '/2024/1'])('asks a partner with unknown DSP versions at …/dsp%s in DSP 2025-1 and then in v0.8, and keeps the one that answered', async versionPath => {
    const proxy = createProxyConfig()
    const { fetchMock, catalogRequests } = catalogFetch(['dataspace-protocol-http'])

    for (let request = 0; request < 2; request++) {
      const { response, dsp } = await requestCatalog(proxy, `https://counterparty-dsp.test/api/v1/dsp${versionPath}?tenant=a`, catalogBody, fetchMock as typeof fetch)
      expect(response.status).toBe(200)
      expect(dsp).toEqual(dsp08)
    }
    // DSP 2024/1 isn't tried, and the second request goes to v0.8 at once
    expect(catalogRequests).toEqual([dsp2025, dsp08, dsp08])
  })

  it('asks only at fallback addresses on the allowlist', async () => {
    const address = 'https://counterparty-dsp.test/api/v1/dsp'
    const { fetchMock, catalogRequests } = catalogFetch([])

    // DSP v0.8 is served at `…/dsp`, above the allowed address
    const dsp2025Proxy = { ...createProxyConfig(), allowedCounterPartyAddresses: [`${address}/2025-1`] }
    const { response } = await requestCatalog(dsp2025Proxy, `${address}/2025-1?tenant=a`, catalogBody, fetchMock as typeof fetch)
    expect(response.status).toBe(502)
    expect(catalogRequests).toEqual([dsp2025])

    const dsp08Proxy = { ...createProxyConfig(), allowedCounterPartyAddresses: [`${address}/v0.8`] }
    await expect(requestCatalog(dsp08Proxy, `${address}/v0.8?tenant=a`, catalogBody, fetchMock as typeof fetch))
      .rejects
      .toMatchObject({ status: 400, code: 'EDC_COUNTER_PARTY_ADDRESS_NOT_ALLOWED' })
    expect(catalogRequests).toEqual([dsp2025])
  })

  it('returns the last failed catalog response if no fallback DSP version answers', async () => {
    // The partner doesn't serve the path of the version, as tractusx-edc 0.10 for DSP 2025-1
    const { fetchMock, catalogRequests } = catalogFetch([], '<html><title>Error 404 Not Found</title></html>')

    const { response, dsp } = await requestCatalog(createProxyConfig(), 'https://counterparty-dsp.test/api/v1/dsp?tenant=a', catalogBody, fetchMock as typeof fetch)
    expect(response.status).toBe(502)
    expect(dsp).toEqual(dsp08)
    expect(catalogRequests).toEqual([dsp2025, dsp08])
  })

  it.each([
    ['a missing credential', 'Unable to obtain credentials: Empty optional'],
    ['an unreachable partner', 'org.eclipse.edc.http.spi.EdcHttpClientException: partner.test: Name does not resolve'],
    ['a DSP error of the partner', '{"@type":"CatalogError","code":"401","reason":["Unauthorized"]}'],
  ])('does not ask in another DSP version after %s', async (_name, failure) => {
    const { fetchMock, catalogRequests } = catalogFetch([], failure)

    const { response, dsp } = await requestCatalog(createProxyConfig(), 'https://counterparty-dsp.test/api/v1/dsp?tenant=a', catalogBody, fetchMock as typeof fetch)
    expect(response.status).toBe(502)
    expect(dsp).toEqual(dsp2025)
    expect(catalogRequests).toEqual([dsp2025])
  })

  it('does not ask in another DSP version if the own EDC cannot be reached', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const fetchMock = vi.fn(async (url: string | URL | Request) => {
      if (String(url).endsWith('/management/v3/catalog/request')) {
        throw new TypeError('fetch failed')
      }
      return new Response('Not found', { status: 404 })
    })

    try {
      const { response } = await requestCatalog(createProxyConfig(), 'https://counterparty-dsp.test/api/v1/dsp', catalogBody, fetchMock as typeof fetch)
      expect(response.status).toBe(500)
      expect(fetchMock.mock.calls.filter(call => String(call[0]).endsWith('/management/v3/catalog/request'))).toHaveLength(1)
    } finally {
      error.mockRestore()
    }
  })

  it('asks a partner with known DSP versions in the picked one only', async () => {
    const { fetchMock, catalogRequests } = catalogFetch([])
    const fetchWithVersions = vi.fn(async (url: string | URL | Request, init?: RequestInit) =>
      String(url) === `${partnerWellKnown}?tenant=a` ? Response.json(tractusx012Versions) : fetchMock(url, init))

    const { response } = await requestCatalog(createProxyConfig(), 'https://counterparty-dsp.test/api/v1/dsp?tenant=a', catalogBody, fetchWithVersions as typeof fetch)
    expect(response.status).toBe(502)
    expect(catalogRequests).toEqual([dsp2025])
  })

  it('negotiates with a DSP 2024/1 partner, whose catalog names the participant as node', async () => {
    const requests: Record<string, unknown> = {}
    const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const urlString = String(url)
      if (urlString === partnerWellKnown) {
        return Response.json(dsp2024OnlyVersions)
      }
      if (urlString.endsWith('/management/v3/catalog/request') || urlString.endsWith('/management/v3/edrs')) {
        requests[urlString] = JSON.parse(String(init?.body))
      }
      if (urlString.endsWith('/management/v3/catalog/request')) {
        return Response.json({
          'dspace:participantId': { '@id': 'TEST_PARTICIPANT_ID' },
          'dcat:dataset': {
            '@id': 'dtr-asset',
            'odrl:hasPolicy': { '@id': 'offer-1', '@type': 'odrl:Offer', 'odrl:permission': [] },
          },
        })
      }
      // Ends the transfer after the negotiation was requested
      return Response.json({ error: 'stop' }, { status: 500 })
    })

    await expect(fetchDtrShellDescriptors(createProxyConfig(), {
      counterPartyId: 'TEST_PARTICIPANT_ID',
      counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp',
    }, { fetchFn: fetchMock as typeof fetch, pollingIntervalMs: 0 })).rejects.toThrow()

    const dsp = { counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp/2024/1', protocol: 'dataspace-protocol-http:2024/1' }
    expect(requests['https://consumer-edc.test/management/v3/catalog/request']).toMatchObject(dsp)
    expect(requests['https://consumer-edc.test/management/v3/edrs']).toMatchObject({
      ...dsp,
      policy: { [`${odrlNamespace}assigner`]: { '@id': 'TEST_PARTICIPANT_ID' } },
    })
  })
})

describe('EDC BFF query specs of management queries', () => {
  const edcVocab = { '@vocab': 'https://w3id.org/edc/v0.0.1/ns/' }
  const authCodeOperand = 'dataAddress.\'https://w3id.org/edc/v0.0.1/ns/authCode\''

  it('builds a query sorted by ID without a query spec', () => {
    expect(buildQuerySpecRequestBody('assets', {})).toEqual({
      '@context': edcVocab,
      '@type': 'QuerySpec',
      'offset': 0,
      'sortOrder': 'ASC',
      'sortField': 'id',
    })
  })

  it.each([
    ['a criterion on a secret of the data address', { filterExpression: [{ operandLeft: authCodeOperand, operator: 'like', operandRight: 'a%' }] }],
    ['a criterion on a private property', { filterExpression: { operandLeft: 'privateProperties.\'https://w3id.org/edc/v0.0.1/ns/apiKey\'', operator: '=', operandRight: 'x' } }],
    ['an operandLeft alias by a criterion @context', { filterExpression: [{
      '@context': { ol: 'https://w3id.org/edc/v0.0.1/ns/operandLeft' },
      'ol': authCodeOperand,
      'operator': 'like',
      'operandRight': 'a%',
    }] }],
    ['a criterion key as full IRI', { filterExpression: [{ 'https://w3id.org/edc/v0.0.1/ns/operandLeft': authCodeOperand, 'operator': 'like', 'operandRight': 'a%' }] }],
    ['another @context', { '@context': { '@vocab': 'https://attacker.test/ns/' } }],
    ['an additional @context term', { '@context': { ...edcVocab, sortField: 'https://w3id.org/edc/v0.0.1/ns/limit' } }],
    ['an unknown query spec key', { 'https://w3id.org/edc/v0.0.1/ns/sortField': authCodeOperand }],
    ['a sort field other than id', { sortField: authCodeOperand }],
    ['an operator the UI does not use', { filterExpression: [{ operandLeft: 'https://w3id.org/edc/v0.0.1/ns/id', operator: 'like', operandRight: 'a%' }] }],
    ['an operand as JSON-LD value object', { filterExpression: [{ operandLeft: { '@value': authCodeOperand }, operator: 'ilike', operandRight: 'a%' }] }],
    ['a criterion @type other than Criterion', { filterExpression: [{ '@type': 'edc:Criterion', 'operandLeft': 'https://w3id.org/edc/v0.0.1/ns/id', 'operator': 'ilike', 'operandRight': '%a%' }] }],
    ['an offset that is no number', { offset: '0' }],
    ['a limit of 0', { limit: 0 }],
    ['a limit above the 500 of the UI', { limit: 501 }],
    ['an array as query spec', [{ offset: 0 }]],
  ])('rejects %s', (_name, querySpec) => {
    expect(() => buildQuerySpecRequestBody('assets', { querySpec } as never)).toThrow(expect.objectContaining({
      status: 400,
      code: 'EDC_QUERY_SPEC_UNSUPPORTED',
    }))
  })

  it('rejects a catalog query spec that filters by a secret, as the own EDC can be asked as partner', () => {
    const catalogRequest = (filterExpression: unknown) => buildCatalogRequestBody(createProxyConfig(), {
      counterPartyId: 'TEST_COUNTERPARTY_ID',
      counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp',
      querySpec: { '@type': 'QuerySpec', 'offset': 0, 'limit': 25, filterExpression } as never,
    })

    expect(() => catalogRequest([{ operandLeft: authCodeOperand, operator: 'like', operandRight: 'a%' }]))
      .toThrow(expect.objectContaining({ status: 400, code: 'EDC_QUERY_SPEC_UNSUPPORTED' }))
    expect(() => catalogRequest([{ '@context': { ol: 'https://w3id.org/edc/v0.0.1/ns/operandLeft' }, 'ol': authCodeOperand, 'operator': 'like', 'operandRight': 'a%' }]))
      .toThrow(expect.objectContaining({ status: 400, code: 'EDC_QUERY_SPEC_UNSUPPORTED' }))
  })
})
