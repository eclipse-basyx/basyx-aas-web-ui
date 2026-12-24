// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { extractEndpointHref } from '@/utils/AAS/DescriptorUtils'
import { EDC_NAMESPACE } from '@/utils/Edc/EdcNamespaces'
import { base64Encode } from '@/utils/EncodeDecodeUtils'
import { normalizeEndpointUrl, stripLastSegmentOf, urlPathEndsWith } from '@/utils/url'

export interface AssetIdFilterOption {
  name: string
  value: string
}

export interface EndpointRow {
  // Position in the `endpoints` of the descriptor, rows without href are left out
  index: number
  interfaceName: string
  href: string
  endpointProtocol: string
  dsp: DspEndpointInfo | null
  // The href "Open Submodel" uses, empty for DSP endpoints and interfaces other than Submodel ones
  openHref: string
}

export interface OpeningSubmodel {
  descriptorKey: string
  href: string
}

export interface DescriptorTimestampInfo {
  label: 'Created' | 'Updated'
  value: string
}

export interface DspEndpointInfo {
  href: string
  subprotocolBody: string
  assetId: string
  dspEndpoint: string
  isComplete: boolean
}

export interface EdcSubmodelViewState {
  data?: unknown
  endpointHref?: string
  error?: string
  loadingEndpointKey?: string
}

export const defaultAssetIdNameSuggestions = [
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
]

function toTrimmedString (value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function uniqueValues (values: string[]): string[] {
  return Array.from(new Set(values.filter(value => value.trim() !== '')))
}

function getShellDescriptorsEndpointUrl (dtrUrl: string): string {
  const normalizedUrl = toTrimmedString(dtrUrl).replace(/\/+$/, '')

  if (normalizedUrl === '') {
    return '/shell-descriptors'
  }

  if (urlPathEndsWith(normalizedUrl, '/shell-descriptors')) {
    return normalizedUrl
  }

  return `${normalizedUrl}/shell-descriptors`
}

export function buildShellDescriptorEndpointUrl (dtrUrl: string, descriptorId: string): string {
  const id = toTrimmedString(descriptorId)
  if (id === '') {
    return ''
  }

  return `${getShellDescriptorsEndpointUrl(dtrUrl)}/${base64Encode(id)}`
}

function quoteShellArgument (value: string): string {
  return `'${value.replace(/'/g, String.raw`'\''`)}'`
}

export function buildShellDescriptorsRequestUrl (
  dtrUrl: string,
  assetIdName: string,
  assetIdValue: string,
  limit = 100,
): string {
  const queryParams = new URLSearchParams()
  queryParams.set('limit', String(limit))

  const name = toTrimmedString(assetIdName)
  const value = toTrimmedString(assetIdValue)
  if (name !== '' && value !== '') {
    queryParams.append('assetIds', base64Encode(JSON.stringify({ name, value })))
  }

  return `${getShellDescriptorsEndpointUrl(dtrUrl)}?${queryParams.toString()}`
}

export function buildShellDescriptorsCurlCommand (
  dtrUrl: string,
  assetIdName: string,
  assetIdValue: string,
  authorizationHeader?: string,
): string {
  return [
    `curl -X GET ${quoteShellArgument(buildShellDescriptorsRequestUrl(dtrUrl, assetIdName, assetIdValue))}`,
    ...buildAuthorizationHeaderLine(authorizationHeader),
  ].join(' \\\n')
}

export function buildEdcShellDescriptorsCurlCommand (
  endpointUrl: string,
  counterPartyId: string,
  counterPartyAddress: string,
  assetIdName: string,
  assetIdValue: string,
  transferProcessId?: string,
  authorizationHeader?: string,
  dtrAssetId?: string,
): string {
  const requestBody: Record<string, unknown> = {
    counterPartyId: toTrimmedString(counterPartyId),
    counterPartyAddress: toTrimmedString(counterPartyAddress),
    limit: 100,
  }
  const normalizedDtrAssetId = toTrimmedString(dtrAssetId)
  if (normalizedDtrAssetId !== '') {
    requestBody.dtrAssetId = normalizedDtrAssetId
  }
  const name = toTrimmedString(assetIdName)
  const value = toTrimmedString(assetIdValue)
  if (name !== '' && value !== '') {
    requestBody.assetIds = [{ name, value }]
  }

  const normalizedTransferProcessId = toTrimmedString(transferProcessId)
  if (normalizedTransferProcessId !== '') {
    requestBody.transferProcessId = normalizedTransferProcessId
  }

  return [
    `curl -X POST ${quoteShellArgument(endpointUrl)}`,
    `  -H ${quoteShellArgument('Content-Type: application/json')}`,
    ...buildAuthorizationHeaderLine(authorizationHeader),
    `  --data-raw ${quoteShellArgument(JSON.stringify(requestBody))}`,
  ].join(' \\\n')
}

function buildAuthorizationHeaderLine (authorizationHeader?: string): string[] {
  const normalizedHeader = toTrimmedString(authorizationHeader)
  return normalizedHeader === ''
    ? []
    : [`  -H ${quoteShellArgument(`Authorization: ${normalizedHeader}`)}`]
}

export function asArray<T = any> (value: unknown): T[] {
  if (Array.isArray(value)) {
    return value as T[]
  }

  if (value && typeof value === 'object') {
    return [value as T]
  }

  return []
}

export function getDescriptorTitle (descriptor: any): string {
  return toTrimmedString(descriptor?.idShort) || toTrimmedString(descriptor?.id) || 'AAS Descriptor'
}

export function getDescriptorKey (descriptor: any): string {
  return descriptor?.id ?? getDescriptorTitle(descriptor)
}

export function displayValue (value: unknown): string {
  if (value === undefined || value === null) {
    return '-'
  }

  const text = String(value).trim()
  return text === '' ? '-' : text
}

export function formatDateTime (value: unknown): string {
  const text = displayValue(value)
  if (text === '-') {
    return text
  }

  const date = new Date(text)
  return Number.isNaN(date.getTime()) ? text : date.toLocaleString()
}

export function getLangStringText (value: unknown): string {
  if (typeof value === 'string') {
    return value.trim()
  }

  if (Array.isArray(value)) {
    return value
      .map(item => toTrimmedString(item?.text) || toTrimmedString(item?.value))
      .filter(text => text !== '')
      .join(', ')
  }

  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>
    return toTrimmedString(record.text) || toTrimmedString(record.value)
  }

  return ''
}

export function getSpecificAssetIds (descriptor: any): any[] {
  return Array.isArray(descriptor?.specificAssetIds) ? descriptor.specificAssetIds : []
}

export function getSubmodelDescriptors (descriptor: any): any[] {
  return Array.isArray(descriptor?.submodelDescriptors) ? descriptor.submodelDescriptors : []
}

export function getAssetIdNameSuggestions (descriptors: any[]): string[] {
  const names: string[] = []

  for (const descriptor of descriptors) {
    if (toTrimmedString(descriptor?.globalAssetId) !== '') {
      names.push('globalAssetId')
    }

    for (const specificAssetId of getSpecificAssetIds(descriptor)) {
      const name = toTrimmedString(specificAssetId?.name)
      if (name !== '') {
        names.push(name)
      }
    }
  }

  return uniqueValues(names).toSorted((a, b) => a.localeCompare(b))
}

export function buildAssetIdNameSuggestions (descriptors: any[], knownAssetIdNames: string[] = []): string[] {
  const defaultSuggestionNames = new Set(defaultAssetIdNameSuggestions)
  const discoveredSuggestions = uniqueValues([
    ...knownAssetIdNames,
    ...getAssetIdNameSuggestions(descriptors),
  ])
    .filter(assetIdName => !defaultSuggestionNames.has(assetIdName))
    .toSorted((a, b) => a.localeCompare(b))

  return [
    ...defaultAssetIdNameSuggestions,
    ...discoveredSuggestions,
  ]
}

export function getSpecificAssetIdNameSuggestions (assetIdNameSuggestions: string[]): string[] {
  return uniqueValues(assetIdNameSuggestions)
    .filter(assetIdName => assetIdName !== 'globalAssetId')
}

export function getDescriptorStats (descriptors: any[]): { descriptorCount: number } {
  return {
    descriptorCount: descriptors.length,
  }
}

export function getDescriptorLastUpdatedAt (descriptor: any): string {
  return getDescriptorTimestampInfo(descriptor)?.value ?? ''
}

export function getDescriptorTimestampInfo (descriptor: any): DescriptorTimestampInfo | null {
  const candidates = [
    descriptor?.updatedAt,
    descriptor?.lastUpdatedAt,
    descriptor?.lastModifiedAt,
    descriptor?.lastModificationDate,
    descriptor?.lastModified,
    descriptor?.modifiedAt,
    descriptor?.modified,
  ]
  const updatedAt = candidates.map(candidate => toTrimmedString(candidate)).find(candidate => candidate !== '') ?? ''
  if (updatedAt !== '') {
    return {
      label: 'Updated',
      value: updatedAt,
    }
  }

  const createdAt = toTrimmedString(descriptor?.createdAt)
  return createdAt === ''
    ? null
    : {
        label: 'Created',
        value: createdAt,
      }
}

// Two DSP endpoints may share an href and differ only in the body
export function getEndpointKey (href: string, subprotocolBody = ''): string {
  return `${href}\n${subprotocolBody}`
}

export function getEndpointRows (endpoints: unknown): EndpointRow[] {
  return asArray<any>(endpoints)
    .map((endpoint, index) => {
      const dsp = getDspEndpointInfo(endpoint)
      return {
        index,
        interfaceName: toTrimmedString(endpoint?.interface) || '-',
        href: toTrimmedString(endpoint?.protocolInformation?.href),
        endpointProtocol: toTrimmedString(endpoint?.protocolInformation?.endpointProtocol),
        dsp,
        openHref: dsp ? '' : extractEndpointHref({ endpoints: [endpoint] }, 'SUBMODEL-3.0').trim(),
      }
    })
    .filter(endpoint => endpoint.href !== '')
}

export function getReferenceKeyValues (reference: unknown): string[] {
  const record = reference as { keys?: Array<{ value?: unknown }> } | undefined
  if (!Array.isArray(record?.keys)) {
    return []
  }

  return uniqueValues(record.keys.map(key => toTrimmedString(key?.value)))
}

export function getExternalSubjectMarkerValues (assetId: any): string[] {
  return getReferenceKeyValues(assetId?.externalSubjectId)
}

export function normalizeSupplementalSemanticIds (submodelDescriptor: any): any[] {
  return [
    ...asArray(submodelDescriptor?.supplementalSemanticIds),
    ...asArray(submodelDescriptor?.supplementalSemanticId),
  ]
}

export function getSubmodelMarkerValues (submodelDescriptor: any): string[] {
  return uniqueValues(
    normalizeSupplementalSemanticIds(submodelDescriptor).flatMap(reference => getReferenceKeyValues(reference)),
  )
}

export function parseSubprotocolBody (value: unknown): Record<string, string> {
  const body = toTrimmedString(value)
  if (body === '') {
    return {}
  }

  const params: Record<string, string> = {}
  for (const segment of body.split(';')) {
    const [rawKey, ...rawValueParts] = segment.split('=')
    const key = toTrimmedString(rawKey)
    const rawValue = rawValueParts.join('=')
    if (key === '' || rawValueParts.length === 0) {
      continue
    }
    params[key] = toTrimmedString(rawValue)
  }

  return params
}

export function isDspEndpoint (endpoint: unknown): boolean {
  return toTrimmedString((endpoint as any)?.protocolInformation?.subprotocol).toUpperCase() === 'DSP'
}

export function getDspEndpointInfo (endpoint: unknown): DspEndpointInfo | null {
  if (!isDspEndpoint(endpoint)) {
    return null
  }

  const protocolInformation = (endpoint as any).protocolInformation
  const href = toTrimmedString(protocolInformation.href)
  const subprotocolBody = toTrimmedString(protocolInformation.subprotocolBody)
  const params = parseSubprotocolBody(subprotocolBody)
  const assetId = toTrimmedString(params.id)
  const dspEndpoint = toTrimmedString(params.dspEndpoint)

  return {
    href,
    subprotocolBody,
    assetId,
    dspEndpoint,
    isComplete: href !== '' && assetId !== '' && dspEndpoint !== '',
  }
}

// The interface of the first non-DSP Submodel endpoint, e.g. `SUBMODEL-3.2`, so a DSP endpoint offers the same API version
export function getSubmodelInterface (submodelDescriptor: any): string {
  const endpoint = asArray(submodelDescriptor?.endpoints)
    .find(endpoint => !isDspEndpoint(endpoint) && /^SUBMODEL-3(?:\.\d+)*$/.test(toTrimmedString(endpoint?.interface)))
  return endpoint ? toTrimmedString(endpoint.interface) : 'SUBMODEL-3.0'
}

export function buildDspEndpoint (input: {
  dataplaneUrl: string
  submodelId: string
  assetId: string
  dspEndpoint: string
  interfaceName?: string
}): Record<string, unknown> {
  const dataplaneUrl = normalizeEndpointUrl(input.dataplaneUrl)

  return {
    interface: input.interfaceName ?? 'SUBMODEL-3.0',
    protocolInformation: {
      href: `${dataplaneUrl}/submodels/${base64Encode(input.submodelId)}`,
      endpointProtocol: dataplaneUrl.split(':', 1)[0].toLowerCase(),
      subprotocol: 'DSP',
      subprotocolBody: `id=${input.assetId};dspEndpoint=${input.dspEndpoint}`,
    },
  }
}

export function hasDspEndpoint (submodelDescriptor: any, endpoint: Record<string, unknown>, ignoredIndex?: number): boolean {
  const wanted = getDspEndpointInfo(endpoint)
  if (!wanted) {
    return false
  }

  return asArray(submodelDescriptor?.endpoints).some((candidate, index) => {
    const info = index === ignoredIndex ? null : getDspEndpointInfo(candidate)
    return info !== null
      && normalizeEndpointUrl(info.href) === normalizeEndpointUrl(wanted.href)
      && info.assetId === wanted.assetId
      && normalizeEndpointUrl(info.dspEndpoint) === normalizeEndpointUrl(wanted.dspEndpoint)
  })
}

export function withAddedEndpoint (submodelDescriptor: any, endpoint: Record<string, unknown>): any {
  return {
    ...submodelDescriptor,
    endpoints: [...asArray(submodelDescriptor?.endpoints), endpoint],
  }
}

export function withReplacedEndpoint (submodelDescriptor: any, index: number, endpoint: Record<string, unknown>): any {
  return {
    ...submodelDescriptor,
    endpoints: asArray(submodelDescriptor?.endpoints).map((candidate, candidateIndex) => candidateIndex === index ? endpoint : candidate),
  }
}

export function withoutEndpoint (submodelDescriptor: any, index: number): any {
  return {
    ...submodelDescriptor,
    endpoints: asArray(submodelDescriptor?.endpoints).filter((_, candidateIndex) => candidateIndex !== index),
  }
}

// The reverse of the href `buildDspEndpoint` builds; empty if the href doesn't follow it
export function getDataplaneUrl (href: string, submodelId: string): string {
  const url = normalizeEndpointUrl(href)
  const suffix = `/submodels/${base64Encode(submodelId)}`
  return urlPathEndsWith(url, suffix) ? url.slice(0, -suffix.length) : ''
}

// Sets only href, protocol and the DSP values of the body, so other fields of the endpoint survive an edit
export function withDspValues (
  endpoint: any,
  input: { dataplaneUrl: string, submodelId: string, assetId: string, dspEndpoint: string },
): Record<string, unknown> {
  const built = buildDspEndpoint(input) as { protocolInformation: Record<string, string> }
  const body = { ...parseSubprotocolBody(endpoint?.protocolInformation?.subprotocolBody), id: input.assetId, dspEndpoint: input.dspEndpoint }

  return {
    ...endpoint,
    protocolInformation: {
      ...endpoint?.protocolInformation,
      href: built.protocolInformation.href,
      endpointProtocol: built.protocolInformation.endpointProtocol,
      subprotocolBody: Object.entries(body).map(([key, value]) => `${key}=${value}`).join(';'),
    },
  }
}

export function getAssetBaseUrl (asset: unknown): string {
  const getByLocalName = (record: unknown, localName: string): unknown => {
    if (!record || typeof record !== 'object') {
      return undefined
    }
    const entries = Object.entries(record as Record<string, unknown>)
    const names = new Set([localName, `edc:${localName}`, `${EDC_NAMESPACE}${localName}`])
    return entries.find(([key]) => names.has(key))?.[1]
  }

  // JSON-LD values may be wrapped as `{ '@value': … }` or in an array
  const unwrap = (value: unknown): unknown => {
    const first = Array.isArray(value) ? value[0] : value
    return first && typeof first === 'object' && '@value' in first ? (first as any)['@value'] : first
  }

  const dataAddress = unwrap(getByLocalName(asset, 'dataAddress'))
  return toTrimmedString(unwrap(getByLocalName(dataAddress, 'baseUrl')))
}

export function pickSubmodelServiceAsset (assets: any[], submodelRepoUrl: string): any | undefined {
  // The href appends `/submodels/<id>`, so the asset has to point at the repository root, not at its `/submodels` path
  const root = stripLastSegmentOf(normalizeEndpointUrl(submodelRepoUrl), '/submodels')

  return assets.find(asset => normalizeEndpointUrl(getAssetBaseUrl(asset)) === root) ?? assets[0]
}

export function isHttpUrl (value: string): boolean {
  try {
    const { protocol } = new URL(value)
    return protocol === 'http:' || protocol === 'https:'
  } catch {
    return false
  }
}

// The href appends `/submodels/<id>` to the data plane URL, which would end up in a query or fragment
export function isDataplaneUrl (value: string): boolean {
  return isHttpUrl(value) && !/[?#]/.test(value)
}
