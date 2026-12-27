// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest'
import {
  buildAssetIdNameSuggestions,
  buildDspEndpoint,
  buildEdcShellDescriptorsCurlCommand,
  buildShellDescriptorEndpointUrl,
  buildShellDescriptorsCurlCommand,
  buildShellDescriptorsRequestUrl,
  displayValue,
  formatDateTime,
  getAssetBaseUrl,
  getAssetIdNameSuggestions,
  getDataplaneUrl,
  getDescriptorKey,
  getDescriptorLastUpdatedAt,
  getDescriptorStats,
  getDescriptorTimestampInfo,
  getDspEndpointInfo,
  getEndpointRows,
  getSpecificAssetIdNameSuggestions,
  getSubmodelInterface,
  getSubmodelMarkerValues,
  hasDspEndpoint,
  isDataplaneUrl,
  isHttpUrl,
  normalizeSupplementalSemanticIds,
  parseSubprotocolBody,
  pickSubmodelServiceAsset,
  withDspValues,
  withoutEndpoint,
  withReplacedEndpoint,
} from '@/pages/modules/CatenaXplorer/catenaXplorerUtils'
import { base64Encode } from '@/utils/EncodeDecodeUtils'

describe('catenaXplorerUtils.ts', () => {
  it('builds shell descriptor endpoint URLs from DTR URLs and descriptor IDs', () => {
    expect(buildShellDescriptorEndpointUrl(
      'http://localhost:5004/api/v3',
      'urn:example:aas:product-001',
    )).toBe('http://localhost:5004/api/v3/shell-descriptors/dXJuOmV4YW1wbGU6YWFzOnByb2R1Y3QtMDAx')

    expect(buildShellDescriptorEndpointUrl(
      'http://localhost:5004/api/v3/shell-descriptors',
      'urn:example:aas:product-001',
    )).toBe('http://localhost:5004/api/v3/shell-descriptors/dXJuOmV4YW1wbGU6YWFzOnByb2R1Y3QtMDAx')

    expect(buildShellDescriptorEndpointUrl(
      'http://shell-descriptors',
      'urn:example:aas:product-001',
    )).toBe('http://shell-descriptors/shell-descriptors/dXJuOmV4YW1wbGU6YWFzOnByb2R1Y3QtMDAx')
  })

  it('builds an unfiltered shell descriptors request URL without asset IDs', () => {
    expect(buildShellDescriptorsRequestUrl(
      'http://localhost:5004/api/v3',
      'manufacturerPartId',
      '',
    )).toBe('http://localhost:5004/api/v3/shell-descriptors?limit=100')
  })

  it('builds a filtered shell descriptors request URL with encoded asset IDs', () => {
    expect(buildShellDescriptorsRequestUrl(
      'http://localhost:5004/api/v3/',
      'manufacturerPartId',
      'PART-001',
    )).toBe(
      'http://localhost:5004/api/v3/shell-descriptors?limit=100'
      + '&assetIds=eyJuYW1lIjoibWFudWZhY3R1cmVyUGFydElkIiwidmFsdWUiOiJQQVJULTAwMSJ9',
    )
  })

  it('builds a cURL command for shell descriptors', () => {
    expect(buildShellDescriptorsCurlCommand(
      'http://localhost:5004/api/v3/shell-descriptors',
      'manufacturerPartId',
      '',
    )).toBe('curl -X GET \'http://localhost:5004/api/v3/shell-descriptors?limit=100\'')
  })

  it('builds an effective EDC BFF cURL command with the current asset filter', () => {
    expect(buildEdcShellDescriptorsCurlCommand(
      'https://ui.example/api/catena-x/edc/default/dtr/shell-descriptors',
      'BPNL0001',
      'https://partner.example/api/v1/dsp',
      'manufacturerPartId',
      'PART-001',
      'transfer-123',
    )).toBe(
      'curl -X POST \'https://ui.example/api/catena-x/edc/default/dtr/shell-descriptors\' \\\n'
      + '  -H \'Content-Type: application/json\' \\\n'
      + '  --data-raw \'{"counterPartyId":"BPNL0001","counterPartyAddress":"https://partner.example/api/v1/dsp","limit":100,"assetIds":[{"name":"manufacturerPartId","value":"PART-001"}],"transferProcessId":"transfer-123"}\'',
    )
  })

  it('names the Digital Twin Registry asset in the EDC BFF cURL command', () => {
    expect(buildEdcShellDescriptorsCurlCommand(
      'https://ui.example/api/catena-x/edc/default/dtr/shell-descriptors',
      'BPNL0001',
      'https://partner.example/api/v1/dsp',
      'manufacturerPartId',
      '',
      undefined,
      undefined,
      'dtr-asset',
    )).toContain('"limit":100,"dtrAssetId":"dtr-asset"}')
  })

  it('adds safe authorization placeholders to cURL commands', () => {
    expect(buildShellDescriptorsCurlCommand(
      'https://registry.example/api/v3',
      'manufacturerPartId',
      'PART-001',
      'Bearer <ACCESS_TOKEN>',
    )).toContain('-H \'Authorization: Bearer <ACCESS_TOKEN>\'')

    expect(buildEdcShellDescriptorsCurlCommand(
      'https://ui.example/api/catena-x/edc/default/dtr/shell-descriptors',
      'BPNL0001',
      'https://partner.example/dsp',
      'manufacturerPartId',
      'PART-001',
      undefined,
      'Basic <BASE64_USERNAME_PASSWORD>',
    )).toContain('-H \'Authorization: Basic <BASE64_USERNAME_PASSWORD>\'')
  })

  it('extracts unique asset ID name suggestions from descriptors', () => {
    const suggestions = getAssetIdNameSuggestions([
      {
        globalAssetId: 'urn:example:asset:1',
        specificAssetIds: [
          { name: 'manufacturerPartId', value: 'PART-001' },
          { name: 'customerPartId', value: 'CUSTOMER-PART-001' },
        ],
      },
      {
        specificAssetIds: [
          { name: 'manufacturerPartId', value: 'PART-002' },
          { name: ' ', value: 'ignored' },
        ],
      },
    ])

    expect(suggestions).toEqual(['customerPartId', 'globalAssetId', 'manufacturerPartId'])
  })

  it('builds shared asset ID suggestion lists for search and specific asset IDs', () => {
    const searchSuggestions = buildAssetIdNameSuggestions(
      [{ specificAssetIds: [{ name: 'customAssetId', value: 'CUSTOM-001' }] }],
      ['zDiscoveredAssetId', 'manufacturerPartId'],
    )

    expect(searchSuggestions).toEqual([
      'manufacturerId',
      'manufacturerPartId',
      'customerPartId',
      'digitalTwinType',
      'partInstanceId',
      'intrinsicId',
      'batchId',
      'van',
      'parentOrderNumber',
      'jisNumber',
      'jisCallDate',
      'globalAssetId',
      'customAssetId',
      'zDiscoveredAssetId',
    ])
    expect(getSpecificAssetIdNameSuggestions(searchSuggestions)).toEqual([
      'manufacturerId',
      'manufacturerPartId',
      'customerPartId',
      'digitalTwinType',
      'partInstanceId',
      'intrinsicId',
      'batchId',
      'van',
      'parentOrderNumber',
      'jisNumber',
      'jisCallDate',
      'customAssetId',
      'zDiscoveredAssetId',
    ])
  })

  it('formats display fallbacks for sparse descriptor values', () => {
    expect(displayValue(null)).toBe('-')
    expect(displayValue('  ')).toBe('-')
    expect(displayValue('urn:example:aas:1')).toBe('urn:example:aas:1')
    expect(formatDateTime('not-a-date')).toBe('not-a-date')
    expect(getDescriptorKey({ id: 'aas-1', idShort: 'Shell' })).toBe('aas-1')
    expect(getDescriptorKey({ idShort: 'Shell' })).toBe('Shell')
  })

  it('counts descriptors only', () => {
    expect(getDescriptorStats([
      { id: 'aas-1', submodelDescriptors: [{ id: 'sm-1' }, { id: 'sm-2' }] },
      { id: 'aas-2' },
    ])).toEqual({
      descriptorCount: 2,
    })
  })

  it('extracts the best available descriptor update timestamp', () => {
    expect(getDescriptorLastUpdatedAt({
      createdAt: '2026-01-01T10:00:00Z',
      updatedAt: '2026-01-02T10:00:00Z',
    })).toBe('2026-01-02T10:00:00Z')

    expect(getDescriptorLastUpdatedAt({
      createdAt: '2026-01-01T10:00:00Z',
    })).toBe('2026-01-01T10:00:00Z')
  })

  it('labels descriptor timestamps by the source field', () => {
    expect(getDescriptorTimestampInfo({
      createdAt: '2026-01-01T10:00:00Z',
      updatedAt: '2026-01-02T10:00:00Z',
    })).toEqual({
      label: 'Updated',
      value: '2026-01-02T10:00:00Z',
    })

    expect(getDescriptorTimestampInfo({
      createdAt: '2026-01-01T10:00:00Z',
    })).toEqual({
      label: 'Created',
      value: '2026-01-01T10:00:00Z',
    })
  })

  it('normalizes plural and singular supplemental semantic IDs', () => {
    const pluralReference = {
      type: 'ExternalReference',
      keys: [{ type: 'GlobalReference', value: 'PUBLIC_READABLE' }],
    }
    const singularReference = {
      type: 'ExternalReference',
      keys: [{ type: 'GlobalReference', value: 'BPN_COMPANY_001' }],
    }

    const normalized = normalizeSupplementalSemanticIds({
      supplementalSemanticIds: [pluralReference],
      supplementalSemanticId: singularReference,
    })

    expect(normalized).toEqual([pluralReference, singularReference])
  })

  it('extracts marker values from normalized supplemental semantic IDs', () => {
    expect(getSubmodelMarkerValues({
      supplementalSemanticIds: [
        {
          keys: [
            { value: 'PUBLIC_READABLE' },
            { value: 'BPN_COMPANY_001' },
          ],
        },
      ],
      supplementalSemanticId: {
        keys: [
          { value: 'BPN_COMPANY_001' },
          { value: 'BPN_COMPANY_002' },
        ],
      },
    })).toEqual(['PUBLIC_READABLE', 'BPN_COMPANY_001', 'BPN_COMPANY_002'])
  })

  it('parses Submodel EDC endpoint information', () => {
    expect(parseSubprotocolBody(
      ' id = submodel-asset ; dspEndpoint = https://counterparty-dsp.test/api/v1/dsp ; malformed ',
    )).toEqual({
      id: 'submodel-asset',
      dspEndpoint: 'https://counterparty-dsp.test/api/v1/dsp',
    })

    const dsp = {
      protocolInformation: {
        href: 'https://data-plane.test/api/public/submodel-asset/submodel',
        subprotocol: 'DSP',
        subprotocolBody: 'id=submodel-asset;dspEndpoint=https://counterparty-dsp.test/api/v1/dsp',
      },
    }
    expect(getDspEndpointInfo(dsp)).toEqual({
      assetId: 'submodel-asset',
      dspEndpoint: 'https://counterparty-dsp.test/api/v1/dsp',
      href: 'https://data-plane.test/api/public/submodel-asset/submodel',
      subprotocolBody: 'id=submodel-asset;dspEndpoint=https://counterparty-dsp.test/api/v1/dsp',
      isComplete: true,
    })
  })

  const input = {
    dataplaneUrl: 'https://dp.test/api/public/',
    submodelId: 'urn:x:1',
    assetId: 'asset-1',
    dspEndpoint: 'https://dsp.test/api/v1/dsp',
  }

  it('builds a DSP endpoint', () => {
    const result = buildDspEndpoint(input) as any
    expect(result).toEqual({
      interface: 'SUBMODEL-3.0',
      protocolInformation: {
        href: `https://dp.test/api/public/submodels/${base64Encode('urn:x:1')}`,
        endpointProtocol: 'https',
        subprotocol: 'DSP',
        subprotocolBody: 'id=asset-1;dspEndpoint=https://dsp.test/api/v1/dsp',
      },
    })
    expect(Object.keys(result.protocolInformation)).toHaveLength(4)
  })

  it('derives protocol and URL-safe ID in a built DSP endpoint', () => {
    const plainHttpUrl = `${'http'}://dp.test` // built dynamically so lint does not rewrite it to https
    const protocol = (buildDspEndpoint({ ...input, dataplaneUrl: plainHttpUrl }) as any).protocolInformation.endpointProtocol
    expect(protocol).toBe('http')
    const href: string = (buildDspEndpoint({ ...input, submodelId: 'urn:x:ä/1' }) as any).protocolInformation.href
    const lastSegment = href.split('/').pop() as string
    expect(href.endsWith(base64Encode('urn:x:ä/1'))).toBe(true)
    expect(lastSegment).not.toMatch(/[+/=]/)
  })

  it('builds a DSP endpoint with the given interface', () => {
    expect((buildDspEndpoint({ ...input, interfaceName: 'SUBMODEL-3.2' }) as any).interface).toBe('SUBMODEL-3.2')
  })

  it('takes the Submodel interface from the first non-DSP endpoint', () => {
    const dsp = buildDspEndpoint({ ...input, interfaceName: 'SUBMODEL-3.1' })
    expect(getSubmodelInterface({
      endpoints: [
        dsp,
        { interface: 'AAS-3.0', protocolInformation: { href: 'https://repo.test/shells/x' } },
        { interface: 'SUBMODEL-3.2', protocolInformation: { href: 'https://repo.test/submodels/x' } },
        { interface: 'SUBMODEL-3.0', protocolInformation: { href: 'https://other.test/submodels/x' } },
      ],
    })).toBe('SUBMODEL-3.2')
  })

  it('falls back to SUBMODEL-3.0 without a non-DSP Submodel endpoint', () => {
    expect(getSubmodelInterface({ endpoints: [buildDspEndpoint({ ...input, interfaceName: 'SUBMODEL-3.1' })] })).toBe('SUBMODEL-3.0')
    expect(getSubmodelInterface({ endpoints: [{ interface: 'SUBMODEL-REPOSITORY-3.0', protocolInformation: { href: 'h' } }] })).toBe('SUBMODEL-3.0')
    expect(getSubmodelInterface({})).toBe('SUBMODEL-3.0')
  })

  it('round-trips a built DSP endpoint', () => {
    expect(getDspEndpointInfo(buildDspEndpoint(input))).toMatchObject({
      assetId: 'asset-1',
      dspEndpoint: 'https://dsp.test/api/v1/dsp',
      isComplete: true,
    })
  })

  it('detects DSP endpoints by subprotocol', () => {
    const body = 'id=a;dspEndpoint=https://d.test'
    expect(getDspEndpointInfo({ protocolInformation: { href: 'h', subprotocol: 'dsp', subprotocolBody: body } }))
      .not
      .toBeNull()
    expect(getDspEndpointInfo({ protocolInformation: { href: 'h', subprotocolBody: body } })).toBeNull()
    expect(getDspEndpointInfo({ protocolInformation: { href: 'h', subprotocol: 'DSP', subprotocolBody: 'id=a' } }))
      .toMatchObject({ isComplete: false })
  })

  it('compares DSP endpoints tolerantly', () => {
    const existing = buildDspEndpoint(input) as any
    const descriptor = { endpoints: [existing] }
    const variant = (patch: Record<string, unknown>, extra: Record<string, unknown> = {}): Record<string, unknown> => ({
      ...extra,
      protocolInformation: { ...existing.protocolInformation, ...patch },
    })

    expect(hasDspEndpoint(descriptor, existing)).toBe(true)
    expect(hasDspEndpoint(descriptor, variant({}, { interface: 'SUBMODEL-REPOSITORY-3.0' }))).toBe(true)
    expect(hasDspEndpoint(descriptor, variant({
      subprotocolBody: 'id=asset-1; dspEndpoint=https://dsp.test/api/v1/dsp/',
      href: `${existing.protocolInformation.href}/`,
    }))).toBe(true)
    expect(hasDspEndpoint(descriptor, variant({ href: 'https://other.test/x' }))).toBe(false)
    expect(hasDspEndpoint(descriptor, variant({ subprotocolBody: 'id=asset-2;dspEndpoint=https://dsp.test/api/v1/dsp' })))
      .toBe(false)
    expect(hasDspEndpoint(descriptor, variant({ subprotocolBody: 'id=asset-1;dspEndpoint=https://x.test' }))).toBe(false)
    expect(hasDspEndpoint({ endpoints: [variant({ subprotocol: undefined })] }, existing)).toBe(false)
  })

  it('reads the base URL of an asset by local name', () => {
    expect(getAssetBaseUrl({ dataAddress: { baseUrl: 'https://sm.test' } })).toBe('https://sm.test')
    expect(getAssetBaseUrl({ dataAddress: { 'edc:baseUrl': 'https://sm.test' } })).toBe('https://sm.test')
    expect(getAssetBaseUrl({
      'https://w3id.org/edc/v0.0.1/ns/dataAddress': { 'https://w3id.org/edc/v0.0.1/ns/baseUrl': 'https://sm.test' },
    })).toBe('https://sm.test')
  })

  it('picks the asset serving the submodel repository', () => {
    const a = { dataAddress: { baseUrl: 'https://other.test' } }
    const b = { dataAddress: { baseUrl: 'https://sm.test/' } }

    expect(pickSubmodelServiceAsset([a, b], 'https://sm.test/submodels')).toBe(b)
    expect(pickSubmodelServiceAsset([a, b], 'https://none.test/submodels')).toBe(a)
    expect(pickSubmodelServiceAsset([], 'https://sm.test')).toBeUndefined()
  })

  it('prefers the asset at the repository root over one at its /submodels path', () => {
    const submodels = { dataAddress: { baseUrl: 'https://repo.test/submodels' } }
    const root = { dataAddress: { baseUrl: 'https://repo.test' } }

    expect(pickSubmodelServiceAsset([submodels, root], 'https://repo.test/submodels')).toBe(root)
    expect(pickSubmodelServiceAsset([submodels, root], 'https://repo.test')).toBe(root)
  })

  it('recognises HTTP URLs', () => {
    expect(isHttpUrl('ftp://x')).toBe(false)
    expect(isHttpUrl('')).toBe(false)
    expect(isHttpUrl('https://x.test')).toBe(true)
  })

  it('rejects a data plane URL with query or fragment', () => {
    expect(isDataplaneUrl('https://dp.test/public')).toBe(true)
    expect(isDataplaneUrl('https://dp.test/public?tenant=a')).toBe(false)
    expect(isDataplaneUrl('https://dp.test/public?')).toBe(false)
    expect(isDataplaneUrl('https://dp.test/public#a')).toBe(false)
    expect(isDataplaneUrl('ftp://dp.test/public')).toBe(false)
  })

  it('keeps the index of each endpoint in its row', () => {
    const dsp = buildDspEndpoint(input)
    const direct = { interface: 'SUBMODEL-3.0', protocolInformation: { href: 'https://sm.test/submodels/x' } }

    expect(getEndpointRows([{ interface: 'SUBMODEL-3.0' }, dsp, direct]).map(row => row.index)).toEqual([1, 2])
  })

  it('gives only openable non-DSP rows an open href', () => {
    const dsp = buildDspEndpoint(input)
    const direct = { interface: 'SUBMODEL-3.0', protocolInformation: { href: ' https://sm.test/submodels/x ' } }
    const repository = { interface: 'SUBMODEL-REPOSITORY-3.0', protocolInformation: { href: 'https://sm.test/submodels' } }
    const aas = { interface: 'AAS-3.0', protocolInformation: { href: 'https://aas.test' } }

    expect(getEndpointRows([direct, dsp, repository, aas]).map(row => row.openHref))
      .toEqual(['https://sm.test/submodels/x', '', 'https://sm.test/submodels', ''])
  })

  it('derives the data plane URL from a DSP href', () => {
    const href = `https://dp.test/api/public/submodels/${base64Encode('urn:x:1')}`

    expect(getDataplaneUrl(href, 'urn:x:1')).toBe('https://dp.test/api/public')
    expect(getDataplaneUrl(` ${href}/ `, 'urn:x:1')).toBe('https://dp.test/api/public')
    expect(getDataplaneUrl(href, 'urn:x:2')).toBe('')
    expect(getDataplaneUrl('https://dp.test/other', 'urn:x:1')).toBe('')
    expect(getDataplaneUrl(`http://submodels/${base64Encode('urn:x:1')}`, 'urn:x:1')).toBe('')
  })

  it('sets the DSP values and keeps everything else', () => {
    const securityAttributes = [{ type: 'NONE', key: 'k', value: 'v' }]
    const endpoint = {
      interface: 'SUBMODEL-3.2',
      protocolInformation: {
        href: 'https://old.test/submodels/x',
        endpointProtocol: 'https',
        subprotocol: 'DSP',
        subprotocolBody: 'dspEndpoint=https://a.test/dsp;foo=bar;id=old',
        securityAttributes,
      },
    }

    // eslint-disable-next-line unicorn/prefer-https -- A switch from HTTPS to HTTP must change endpointProtocol.
    expect(withDspValues(endpoint, { ...input, dataplaneUrl: 'http://dp.test/', assetId: 'new', dspEndpoint: 'https://b.test/dsp' }))
      .toEqual({
        interface: 'SUBMODEL-3.2',
        protocolInformation: {
          // eslint-disable-next-line unicorn/prefer-https -- See above.
          href: `http://dp.test/submodels/${base64Encode('urn:x:1')}`,
          endpointProtocol: 'http',
          subprotocol: 'DSP',
          subprotocolBody: 'dspEndpoint=https://b.test/dsp;foo=bar;id=new',
          securityAttributes,
        },
      })
    expect(endpoint.protocolInformation.subprotocolBody).toBe('dspEndpoint=https://a.test/dsp;foo=bar;id=old')
  })

  it('appends missing DSP values to the body', () => {
    const endpoint = { protocolInformation: { href: 'h', subprotocol: 'DSP', subprotocolBody: 'foo=bar' } }

    expect((withDspValues(endpoint, input) as any).protocolInformation.subprotocolBody)
      .toBe('foo=bar;id=asset-1;dspEndpoint=https://dsp.test/api/v1/dsp')
  })

  it('replaces and removes an endpoint by index', () => {
    const dsp = buildDspEndpoint(input)
    const other = buildDspEndpoint({ ...input, assetId: 'asset-2' })
    const direct = { interface: 'SUBMODEL-3.0', protocolInformation: { href: 'https://sm.test/submodels/x' } }
    const descriptor = { id: 'sm', endpoints: [direct, dsp] }

    expect(withReplacedEndpoint(descriptor, 1, other)).toEqual({ id: 'sm', endpoints: [direct, other] })
    expect(withoutEndpoint(descriptor, 0)).toEqual({ id: 'sm', endpoints: [dsp] })
    expect(descriptor.endpoints).toEqual([direct, dsp])
  })

  it('ignores the endpoint being edited when checking for duplicates', () => {
    const dsp = buildDspEndpoint(input)
    const descriptor = { endpoints: [dsp] }

    expect(hasDspEndpoint(descriptor, dsp, 0)).toBe(false)
    expect(hasDspEndpoint(descriptor, dsp)).toBe(true)
    expect(hasDspEndpoint({ endpoints: [dsp, dsp] }, dsp, 0)).toBe(true)
  })
})
