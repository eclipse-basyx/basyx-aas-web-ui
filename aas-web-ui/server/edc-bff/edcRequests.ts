// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type {
  EdcCatalogRequest,
  EdcDataFetchRequest,
  EdcDataPushRequest,
  EdcDiscoveryRequest,
  EdcDtrDescriptorByIdRequest,
  EdcDtrDescriptorRequest,
  EdcProxyConfig,
  EdcQuerySpecRequest,
  EdcSubmodelFetchRequest,
} from './types.js'
import { setTimeout as sleep } from 'node:timers/promises'
import { isCounterPartyAddressAllowed, isDataPlaneAddressAllowed, joinManagementUrl } from './config.js'
import { createHttpError } from './httpErrors.js'

export interface EdcForwardResult {
  status: number
  headers: Record<string, string>
  data: unknown
}

const edcNamespace = 'https://w3id.org/edc/v0.0.1/ns/'

const jsonLdContext = {
  tx: 'https://w3id.org/tractusx/v0.0.1/ns/',
  edc: edcNamespace,
}

// Terms without prefix, e.g. of a catalog request or a query spec, are EDC terms
const edcVocabContext = {
  '@vocab': edcNamespace,
}
const odrlContextUrl = 'http' + '://www.w3.org/ns/odrl/2/'
const dctContextUrl = 'http' + '://purl.org/dc/terms/'
const dcatContextUrl = 'http' + '://www.w3.org/ns/dcat#'
const xsdContextUrl = 'http' + '://www.w3.org/2001/XMLSchema#'

const contractContext = {
  'tx': 'https://w3id.org/tractusx/v0.0.1/ns/',
  'tx-auth': 'https://w3id.org/tractusx/auth/',
  'edc': edcNamespace,
  'dcat': 'https://www.w3.org/ns/dcat/',
  'odrl': odrlContextUrl,
  'dct': dctContextUrl,
  'purl': dctContextUrl,
  'dspace': 'https://w3id.org/dspace/v0.8/',
  'cx-common': 'https://w3id.org/catenax/ontology/common#',
  'cx-policy': 'https://w3id.org/catenax/policy/',
  'cx-taxo': 'https://w3id.org/catenax/taxonomy#',
  'xsd': xsdContextUrl,
  '@vocab': edcNamespace,
}

const dsp2025ContextUrl = 'https://w3id.org/dspace/2025/1/context.jsonld'
const dsp2025OdrlProfileUrl = 'https://w3id.org/dspace/2025/1/odrl-profile.jsonld'
// Tried in this order for a partner whose DSP versions can't be read from its `/.well-known/dspace-version`,
// see `requestCatalog`. DSP 2024/1 is left out: tractusx-edc speaks it only next to v0.8.
const dspFallbackVersions: DspVersion[] = [{ version: '2025-1', path: '/2025-1' }, { version: 'v0.8', path: '' }]
// The version paths left out of a partner address for the fallback. Only these: `/v1` of `…/api/v1` belongs to the address.
const dspVersionSuffixPattern = /\/(?:2025-1|2024\/1|v0\.8)$/
// A failed catalog request that shows the version isn't spoken: the own EDC has no dispatcher for it, or the partner
// doesn't serve its path. Other failures, e.g. a missing credential, an unreachable partner or a DSP error, are final.
const dspVersionMismatchPattern = /No provider dispatcher registered for protocol|404 Not Found/
const dspVersionCacheTtlMs = 10 * 60_000
const dspVersionFailureCacheTtlMs = 60_000 // Shorter, so a partner that was down or upgrades is asked again soon
const dspVersionCacheMaxEntries = 1000
// How many path segments above the DSP address its `/.well-known/dspace-version` is looked for, e.g. 2 for `…/dsp/2024/1`
const dspVersionMaxPathDepth = 2
// A path that names a DSP version, e.g. `/v0.8`, `/2024/1` or `/2025-1`
const dspVersionPathPattern = /^\/v?\d+(?:[./-]\d+)*$/
const dtrTaxonomyId = 'https://w3id.org/catenax/taxonomy#DigitalTwinRegistry'
const catalogDatasetKeys = [
  'dcat:dataset',
  'dataset',
  dcatContextUrl + 'dataset',
  'https://www.w3.org/ns/dcat#dataset',
  'https://www.w3.org/ns/dcat/dataset',
]
const catalogParticipantIdKeys = [
  'dspace:participantId',
  'participantId',
  'edc:participantId',
  'https://w3id.org/dspace/v0.8/participantId',
]
const datasetTypeKeys = [
  'dct:type',
  'purl:type',
  'type',
  dctContextUrl + 'type',
  'https://purl.org/dc/terms/type',
]
const datasetPolicyKeys = [
  'odrl:hasPolicy',
  'hasPolicy',
  odrlContextUrl + 'hasPolicy',
]

export type EdcQueryResource = 'assets' | 'contractdefinitions' | 'policydefinitions' | 'catalog'

const dctTypeOperand = `'${dctContextUrl}type'.'@id'`

/**
 * The criteria the UI queries with, as operand → operators: the search by ID (`ilike`) and the asset type filter
 * (`dct:type`). The EDC can also filter and sort by the secrets in the data address and private properties of an
 * asset, so any other operand would reveal them one character at a time: in a management query, and in a catalog
 * request, since the provider filters its assets by the query spec, too, e.g. the own EDC asked as partner.
 */
const queryCriteria: Record<EdcQueryResource, Record<string, readonly string[]>> = {
  assets: { [edcNamespace + 'id']: ['ilike'], [dctTypeOperand]: ['='] },
  contractdefinitions: { id: ['ilike'] },
  policydefinitions: { id: ['ilike'] },
  catalog: { id: ['ilike'], [dctTypeOperand]: ['='] },
}
// The UI requests at most 500 resources per page, see `EdcPaging.ts`
const maxQueryLimit = 500
// The most the BFF reads of a response of the EDC or a data plane, as much as it accepts for a push (`maxPushBodyBytes`)
const maxResponseBytes = 16 * 1024 * 1024
const querySpecKeys = new Set(['@context', '@type', 'offset', 'limit', 'sortField', 'sortOrder', 'filterExpression'])
const criterionKeys = new Set(['@type', 'operandLeft', 'operator', 'operandRight'])

interface CheckedQuerySpec {
  offset: number
  limit?: number
  sortOrder?: string
  filterExpression: Array<Record<string, unknown>>
}

/**
 * Builds the query spec of a management query from the one of the UI, with a fixed `@context`.
 * Rejects anything else, since a JSON-LD alias in the request could hide a criterion on a secret.
 */
export function buildQuerySpecRequestBody (
  resource: Exclude<EdcQueryResource, 'catalog'>,
  request: EdcQuerySpecRequest,
): Record<string, unknown> {
  const { offset, limit, sortOrder, filterExpression } = checkQuerySpec(resource, request.querySpec ?? {})
  return {
    '@context': edcVocabContext,
    '@type': 'QuerySpec',
    offset,
    ...(limit === undefined ? {} : { limit }),
    'sortOrder': sortOrder ?? 'ASC',
    'sortField': 'id',
    ...(filterExpression.length > 0 ? { filterExpression } : {}),
  }
}

/**
 * Builds the query spec of a catalog request from the one of the UI, like `buildQuerySpecRequestBody`.
 * The `@context` of the catalog request applies; the provider doesn't sort a catalog.
 */
function buildCatalogQuerySpec (querySpec: unknown): Record<string, unknown> {
  const { offset, limit, filterExpression } = checkQuerySpec('catalog', querySpec)
  return {
    '@type': 'QuerySpec',
    offset,
    ...(limit === undefined ? {} : { limit }),
    ...(filterExpression.length > 0 ? { filterExpression } : {}),
  }
}

function checkQuerySpec (resource: EdcQueryResource, querySpec: unknown): CheckedQuerySpec {
  if (!isPlainRecord(querySpec)) {
    throw createQuerySpecError('querySpec must be an object')
  }
  assertOnlyKeys(querySpec, querySpecKeys, 'querySpec')
  if (querySpec['@context'] !== undefined && !isEdcVocabContext(querySpec['@context'])) {
    throw createQuerySpecError(`@context must be { "@vocab": "${edcNamespace}" }`)
  }
  assertOptionalValue(querySpec['@type'], ['QuerySpec'], '@type')
  assertOptionalValue(querySpec.sortField, ['id'], 'sortField')
  assertOptionalValue(querySpec.sortOrder, ['ASC', 'DESC'], 'sortOrder')
  const offset = querySpec.offset ?? 0
  if (!isNonNegativeInteger(offset)) {
    throw createQuerySpecError('offset must be a non-negative integer')
  }
  const limit = querySpec.limit
  if (limit !== undefined && !(isNonNegativeInteger(limit) && limit > 0 && limit <= maxQueryLimit)) {
    throw createQuerySpecError(`limit must be a positive integer of at most ${maxQueryLimit}`)
  }
  return {
    offset,
    limit,
    sortOrder: querySpec.sortOrder as string | undefined,
    filterExpression: [querySpec.filterExpression ?? []].flat().map(criterion => buildQueryCriterion(resource, criterion)),
  }
}

function buildQueryCriterion (resource: EdcQueryResource, criterion: unknown): Record<string, unknown> {
  if (!isPlainRecord(criterion)) {
    throw createQuerySpecError('Each criterion must be an object')
  }
  assertOnlyKeys(criterion, criterionKeys, 'criterion')
  assertOptionalValue(criterion['@type'], ['Criterion'], 'Criterion @type')
  const { operandLeft, operator, operandRight } = criterion
  if (typeof operandLeft !== 'string' || typeof operator !== 'string' || typeof operandRight !== 'string') {
    throw createQuerySpecError('operandLeft, operator and operandRight of a criterion must be strings')
  }
  const operators = Object.hasOwn(queryCriteria[resource], operandLeft) ? queryCriteria[resource][operandLeft] : []
  if (!operators.includes(operator)) {
    throw createQuerySpecError(`Unsupported criterion: ${operandLeft} ${operator}`)
  }
  return { '@type': 'Criterion', operandLeft, operator, operandRight }
}

function createQuerySpecError (message: string): Error {
  const allowed = 'The BFF only accepts the query specs of the UI: the search by ID and the asset type filter, sorted by id.'
  return createHttpError(message, 400, allowed, 'EDC_QUERY_SPEC_UNSUPPORTED')
}

function assertOnlyKeys (record: Record<string, unknown>, keys: Set<string>, name: string): void {
  const unknownKeys = Object.keys(record).filter(key => !keys.has(key))
  if (unknownKeys.length > 0) {
    throw createQuerySpecError(`Unsupported ${name} key: ${unknownKeys.join(', ')}`)
  }
}

function assertOptionalValue (value: unknown, allowed: readonly string[], name: string): void {
  if (value !== undefined && !(typeof value === 'string' && allowed.includes(value))) {
    throw createQuerySpecError(`${name} must be ${allowed.join(' or ')}`)
  }
}

function isEdcVocabContext (context: unknown): boolean {
  return isPlainRecord(context) && Object.keys(context).length === 1 && context['@vocab'] === edcNamespace
}

function isNonNegativeInteger (value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
}

function isPlainRecord (value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export interface EdcAssetOffer {
  assetId: string
  participantId: string
  policy: Record<string, unknown>
}

export type DigitalTwinRegistryOffer = EdcAssetOffer

export interface EdcTransferMetadata {
  assetId?: string
  providerId?: string
  agreementId?: string
  contractNegotiationId?: string
  transferProcessId: string
}

/** Data address of a negotiated EDR, i.e. the data plane endpoint and its authorization, with the EDC metadata */
interface EdcTransferAccess {
  dataAddress: Record<string, unknown>
  metadata: EdcTransferMetadata
}

export interface EdcTransferResult {
  status: number
  data: unknown
  metadata: EdcTransferMetadata
}

export interface EdcTransferOptions {
  fetchFn?: typeof fetch
  pollingAttempts?: number
  pollingIntervalMs?: number
  /** Aborted when the client is gone: stops the polling and every further EDC and data plane request */
  signal?: AbortSignal
}

/** The DSP address and protocol of a partner connector that catalog and contract requests use, see `resolveDspParams` */
export interface DspParams {
  counterPartyAddress: string
  protocol: string
}

interface DspVersion {
  version: string
  path: string // Relative to the base address, without trailing slash: `` for `/`
}

interface DspVersions {
  baseAddress: string // The DSP address the versions' paths are relative to
  versions: DspVersion[]
}

interface CachedDspVersions {
  result: DspVersions | undefined
  expiresAt: number
}

// Per proxy, as the version picked depends on the own connector, too. The proxy configs live as long as the BFF.
const dspVersionCaches = new WeakMap<EdcProxyConfig, Map<string, CachedDspVersions>>()

export interface SubmodelEndpointInfo {
  assetId: string
  dspEndpoint: string
  href: string
  subprotocolBody: string
}

export function buildConnectorDiscoveryRequestBody (request: EdcDiscoveryRequest): Record<string, unknown> {
  const counterPartyId = trimString(request.counterPartyId)
  if (!counterPartyId) {
    throw createHttpError('counterPartyId is required for connector discovery', 400)
  }

  return {
    '@context': jsonLdContext,
    '@type': 'tx:ConnectorServiceDiscoveryRequest',
    'edc:counterPartyId': counterPartyId,
  }
}

export function buildDspVersionParamsRequestBody (
  proxy: EdcProxyConfig,
  request: EdcDiscoveryRequest,
): Record<string, unknown> {
  const counterPartyId = trimString(request.counterPartyId)
  const counterPartyAddress = trimString(request.counterPartyAddress)

  if (!counterPartyId) {
    throw createHttpError('counterPartyId is required for DSP version discovery', 400)
  }

  if (!counterPartyAddress) {
    throw createHttpError('counterPartyAddress is required for DSP version discovery', 400)
  }

  assertCounterPartyAddressAllowed(proxy, counterPartyAddress)

  return {
    '@context': jsonLdContext,
    '@type': 'tx:ConnectorParamsDiscoveryRequest',
    'edc:counterPartyId': counterPartyId,
    'edc:counterPartyAddress': counterPartyAddress,
  }
}

/**
 * Builds the catalog request of the client. Its query spec is checked like the one of a management query,
 * see `queryCriteria`; `assetId` replaces it.
 */
export function buildCatalogRequestBody (
  proxy: EdcProxyConfig,
  request: EdcCatalogRequest,
): Record<string, unknown> {
  const querySpec = trimString(request.assetId) || !request.querySpec ? undefined : buildCatalogQuerySpec(request.querySpec)
  return catalogRequestBody(proxy, request, querySpec)
}

/**
 * Builds a catalog request with the given query spec, e.g. the one of the BFF for the DTR.
 * It speaks DSP 2025-1, `requestCatalog` replaces that by the version of the partner.
 */
function catalogRequestBody (
  proxy: EdcProxyConfig,
  request: EdcCatalogRequest,
  querySpec: Record<string, unknown> | undefined,
): Record<string, unknown> {
  const counterPartyId = trimString(request.counterPartyId)
  const counterPartyAddress = trimString(request.counterPartyAddress)
  if (!counterPartyId) {
    throw createHttpError('counterPartyId is required for catalog requests', 400)
  }

  if (!counterPartyAddress) {
    throw createHttpError('counterPartyAddress is required for catalog requests', 400)
  }

  assertCounterPartyAddressAllowed(proxy, counterPartyAddress)

  const assetId = trimString(request.assetId)
  const datasetQuerySpec = assetId ? buildAssetIdQuerySpec(assetId) : querySpec
  return {
    '@context': edcVocabContext,
    '@type': 'CatalogRequest',
    counterPartyId,
    ...fallbackDspParams(counterPartyAddress),
    ...(datasetQuerySpec ? { querySpec: datasetQuerySpec } : {}),
  }
}

export function buildDigitalTwinRegistryQuerySpec (limit = 50): Record<string, unknown> {
  return {
    '@type': 'QuerySpec',
    'offset': 0,
    limit,
    'sortField': dctContextUrl + 'type',
    'sortOrder': 'ASC',
    'filterExpression': [
      {
        '@type': 'Criterion',
        'operandLeft': dctContextUrl + 'type',
        'operator': 'like',
        'operandRight': `%${dtrTaxonomyId}%`,
      },
    ],
  }
}

/**
 * Returns a query spec that only matches the catalog dataset of the given asset, so it is found in large catalogs, too.
 */
function buildAssetIdQuerySpec (assetId: string): Record<string, unknown> {
  return {
    '@type': 'QuerySpec',
    'offset': 0,
    'limit': 1,
    'filterExpression': [
      {
        '@type': 'Criterion',
        'operandLeft': `${edcNamespace}id`,
        'operator': '=',
        'operandRight': assetId,
      },
    ],
  }
}

/**
 * Returns the offer of the Digital Twin Registry with the given asset ID, or without one of the first Digital Twin Registry.
 */
export function extractDigitalTwinRegistryOffer (catalog: unknown, assetId?: string): DigitalTwinRegistryOffer {
  return extractCatalogDatasetOffer(catalog, {
    assetId,
    datasetTypeId: dtrTaxonomyId,
    missingDatasetMessage: 'Catalog did not contain a Digital Twin Registry dataset',
    missingAssetIdMessage: 'Digital Twin Registry dataset did not include an asset ID',
    missingPolicyMessage: 'Digital Twin Registry dataset did not include a contract policy',
  })
}

export function extractSubmodelOffer (catalog: unknown, assetId: string): EdcAssetOffer {
  const normalizedAssetId = trimString(assetId)
  if (!normalizedAssetId) {
    throw createHttpError('subprotocolBody.id is required for EDC submodel access', 400)
  }

  return extractCatalogDatasetOffer(catalog, {
    assetId: normalizedAssetId,
    missingDatasetMessage: 'Catalog did not contain the requested Submodel dataset',
    missingAssetIdMessage: 'Submodel dataset did not include an asset ID',
    missingPolicyMessage: 'Submodel dataset did not include a contract policy',
  })
}

function extractCatalogDatasetOffer (
  catalog: unknown,
  options: {
    assetId?: string
    datasetTypeId?: string
    missingDatasetMessage: string
    missingAssetIdMessage: string
    missingPolicyMessage: string
  },
): EdcAssetOffer {
  const catalogRecord = catalog as Record<string, unknown> | undefined
  const datasets = asArray(getRecordValue(catalogRecord, catalogDatasetKeys))
  const normalizedAssetId = trimString(options.assetId)
  const normalizedDatasetTypeId = trimString(options.datasetTypeId)
  // With both, the dataset needs the asset ID and the type, so a client can't negotiate e.g. a data asset as a DTR
  const dataset = datasets.find(candidate =>
    (!normalizedAssetId || getDatasetId(candidate) === normalizedAssetId)
    && (!normalizedDatasetTypeId || getDatasetTypeId(candidate) === normalizedDatasetTypeId),
  ) ?? (normalizedAssetId ? undefined : datasets[0])

  if (!dataset || typeof dataset !== 'object') {
    throw createHttpError(options.missingDatasetMessage, 502)
  }

  const datasetRecord = dataset as Record<string, unknown>
  const assetId = getDatasetId(datasetRecord)
  // DSP 2024/1 names the participant as node, `{ "@id": "BPNL…" }`
  const participant = getRecordValue(catalogRecord, catalogParticipantIdKeys)
  const participantId = trimString(participant) || trimString((participant as Record<string, unknown> | undefined)?.['@id'])
  // DSP 2025-1 catalogs list the offers as an array, older ones as a single object.
  const policy = asArray(getRecordValue(datasetRecord, datasetPolicyKeys))[0]

  if (!assetId) {
    throw createHttpError(options.missingAssetIdMessage, 502)
  }

  if (!participantId) {
    throw createHttpError('Catalog did not include a provider participant ID', 502)
  }

  if (!policy || typeof policy !== 'object') {
    throw createHttpError(options.missingPolicyMessage, 502)
  }

  return {
    assetId,
    participantId,
    policy: withCatalogContext(policy as Record<string, unknown>, catalogRecord?.['@context']),
  }
}

/**
 * Catalog terms are compacted against the catalog's own @context (DSP 2025-1 e.g. writes `Offer` without
 * `odrl:`), so the policy keeps that context instead of the contract request's EDC @vocab. The leading
 * `null` drops the request context before the catalog context is applied.
 */
function withCatalogContext (policy: Record<string, unknown>, context: unknown): Record<string, unknown> {
  if (context === undefined || context === null) {
    return policy
  }

  const contexts = [context].flat()
  // DSP 2025-1 defines the ODRL terms only inside Dataset nodes, so a policy taken out of its dataset needs them itself.
  if (contexts.includes(dsp2025ContextUrl)) {
    contexts.push(dsp2025OdrlProfileUrl)
  }

  return {
    '@context': [null, ...contexts],
    ...policy,
  }
}

export function buildEdrContractRequestBody (
  request: Pick<EdcCatalogRequest, 'counterPartyAddress'>,
  offer: EdcAssetOffer,
  dsp?: DspParams, // Without it DSP 2025-1, see `catalogRequestBody`
): Record<string, unknown> {
  const counterPartyAddress = trimString(request.counterPartyAddress)
  if (!counterPartyAddress) {
    throw createHttpError('counterPartyAddress is required for EDR negotiation', 400)
  }

  const policy = cloneRecord(offer.policy)
  // Full IRIs, because the policy may carry the catalog's @context, which needn't define the odrl: prefix.
  policy[`${odrlContextUrl}assigner`] = { '@id': offer.participantId }
  policy[`${odrlContextUrl}target`] = { '@id': offer.assetId }

  return {
    '@context': contractContext,
    '@type': 'ContractRequest',
    ...(dsp ?? fallbackDspParams(counterPartyAddress)),
    policy,
  }
}

/**
 * Picks the DSP version for a partner: the newest one, see `compareDspVersions`, that both the partner and the own
 * connector list at `/.well-known/dspace-version` below their DSP addresses (DSP 2025-1, Exposure of Versions), with its
 * path and protocol.
 * The own connector is asked at `dspEndpoint` of the proxy; without one, or if it doesn't answer, any version of the
 * partner counts. Partner configs and DTR descriptors may name the DSP address with or without a version path, so for
 * a versioned one the well-known endpoint is looked for above it. Both answers are cached per proxy for a while.
 * Undefined if the partner lists no usable version, see `requestCatalog`.
 */
export async function resolveDspParams (
  proxy: EdcProxyConfig,
  counterPartyAddress: unknown,
  fetchFn: typeof fetch = fetch,
): Promise<DspParams | undefined> {
  const address = trimString(counterPartyAddress)
  if (!address || !isCounterPartyAddressAllowed(proxy, address)) {
    return undefined // The request builders reject it with the reason
  }

  const partner = await cachedDspVersions(proxy, address, true, fetchFn)
  const own = partner && proxy.dspEndpoint ? await cachedDspVersions(proxy, proxy.dspEndpoint, false, fetchFn) : undefined
  const version = partner?.versions
    .filter(candidate => !own || own.versions.some(ownVersion => ownVersion.version === candidate.version))
    .toSorted(compareDspVersions)
    .at(-1)
  if (!partner || !version) {
    return undefined
  }

  const dsp = dspParamsOf(partner.baseAddress, version)
  // A path like `/../x` could leave the allowed address
  return isCounterPartyAddressAllowed(proxy, dsp.counterPartyAddress) ? dsp : undefined
}

/**
 * Requests the catalog of a partner in the DSP version `resolveDspParams` picks. A partner whose versions are unknown is
 * asked in each of `dspFallbackVersions` until one answers or fails for another reason than the version, see
 * `dspVersionMismatchPattern`; the one that answered is then cached like a listed version. A version whose address isn't
 * on the allowlist is left out.
 * `catalogBody` is built, and so validated, before the partner is asked for its versions; each request sets its DSP params.
 * Returns the response of the EDC, the last one if none answered, and the DSP params it was asked with.
 */
export async function requestCatalog (
  proxy: EdcProxyConfig,
  counterPartyAddress: unknown,
  catalogBody: Record<string, unknown>,
  fetchFn: typeof fetch = fetch,
): Promise<{ response: EdcForwardResult, dsp: DspParams }> {
  const ask = async (dsp: DspParams) =>
    ({ response: await forwardToEdc(proxy, 'POST', '/v3/catalog/request', { ...catalogBody, ...dsp }, fetchFn), dsp })
  const known = await resolveDspParams(proxy, counterPartyAddress, fetchFn)
  if (known) {
    return ask(known)
  }

  const address = trimString(counterPartyAddress)
  const baseAddress = fallbackBaseAddress(address)
  let result
  for (const version of dspFallbackVersions) {
    const dsp = dspParamsOf(baseAddress, version)
    if (!isCounterPartyAddressAllowed(proxy, dsp.counterPartyAddress)) {
      continue // Without its version path, the address may be above the allowed one
    }
    result = await ask(dsp)
    if (result.response.status >= 200 && result.response.status < 300) {
      cacheDspVersions(proxy, dspVersionCacheKey(address, true), { baseAddress, versions: [version] })
      break
    }
    if (!dspVersionMismatchPattern.test(getEdcErrorDetails(result.response.data) ?? '')) {
      break
    }
  }
  if (!result) {
    assertCounterPartyAddressAllowed(proxy, baseAddress) // Throws: no version was asked, so the address of v0.8 isn't allowed
  }
  return result!
}

/**
 * The DSP address of a partner whose versions are unknown, without a version path, e.g. `…/api/v1/dsp`.
 * Partner configs and DTR descriptors usually name the unversioned address, the path of each fallback version is added to it.
 */
function fallbackBaseAddress (counterPartyAddress: string): string {
  return dspAddressWithPath(counterPartyAddress, dspAddressPath(counterPartyAddress).replace(dspVersionSuffixPattern, ''))
}

// DSP 2025-1, for a request built without `resolveDspParams`
function fallbackDspParams (counterPartyAddress: string): DspParams {
  return dspParamsOf(fallbackBaseAddress(counterPartyAddress), dspFallbackVersions[0]!)
}

// The version's path is added to the path only: a query or fragment of the address stays at the end
function dspParamsOf (baseAddress: string, version: DspVersion): DspParams {
  return {
    counterPartyAddress: dspAddressWithPath(baseAddress, dspAddressPath(baseAddress) + version.path),
    protocol: dspProtocolOf(version.version),
  }
}

// The DSP address with another path; its query and fragment stay
function dspAddressWithPath (counterPartyAddress: string, path: string): string {
  try {
    const url = new URL(counterPartyAddress)
    url.pathname = path
    return url.toString()
  } catch {
    return path // No URL: the whole address is taken as path
  }
}

// DSP 0.8 has a protocol name without version, later versions add theirs as tractusx-edc names them
function dspProtocolOf (version: string): string {
  return version === 'v0.8' ? 'dataspace-protocol-http' : `dataspace-protocol-http:${version}`
}

// Orders DSP versions by their numbers, e.g. v0.8 < 2025-1, but 2024/1 below v0.8: tractusx-edc 0.10 can't read the
// tokens of 0.11 in DSP 2024/1 (`Invalid JWS header`), so connectors that both list v0.8 take it instead
function compareDspVersions (a: DspVersion, b: DspVersion): number {
  const isDsp2024 = (version: DspVersion) => version.version === '2024/1'
  if (isDsp2024(a) !== isDsp2024(b)) {
    return isDsp2024(a) ? -1 : 1
  }
  const numbersOf = (version: DspVersion) => version.version.match(/\d+/g)?.map(Number) ?? []
  const [aNumbers, bNumbers] = [numbersOf(a), numbersOf(b)]
  for (let index = 0; index < Math.max(aNumbers.length, bNumbers.length); index++) {
    const difference = (aNumbers[index] ?? -1) - (bNumbers[index] ?? -1)
    if (difference !== 0) {
      return difference
    }
  }
  return 0
}

async function cachedDspVersions (
  proxy: EdcProxyConfig,
  address: string,
  isPartner: boolean,
  fetchFn: typeof fetch,
): Promise<DspVersions | undefined> {
  const key = dspVersionCacheKey(address, isPartner)
  const cached = dspVersionCaches.get(proxy)?.get(key)
  if (cached && cached.expiresAt > Date.now()) {
    return cached.result
  }

  const result = await lookupDspVersions(proxy, address, isPartner, fetchFn)
  cacheDspVersions(proxy, key, result)
  return result
}

// The own connector's address may be asked as partner, too, but only a partner's lookup is bound to the allowlist
function dspVersionCacheKey (address: string, isPartner: boolean): string {
  return `${isPartner ? 'partner' : 'own'} ${address}`
}

function cacheDspVersions (proxy: EdcProxyConfig, key: string, result: DspVersions | undefined): void {
  let cache = dspVersionCaches.get(proxy)
  if (!cache) {
    cache = new Map()
    dspVersionCaches.set(proxy, cache)
  }
  cache.delete(key)
  if (cache.size >= dspVersionCacheMaxEntries) {
    cache.delete(cache.keys().next().value!) // The oldest entry
  }
  cache.set(key, { result, expiresAt: Date.now() + (result ? dspVersionCacheTtlMs : dspVersionFailureCacheTtlMs) })
}

/**
 * Reads `/.well-known/dspace-version` below the DSP address, or above it for a versioned address, e.g. `…/dsp/2025-1`:
 * an address above counts only if the rest of the path is a version path, e.g. `/2024/1` or `/v0.8`, or the path or name
 * of a version it lists.
 * Only a response with versions ends the search; a connector that can't be reached or times out ends it without.
 */
async function lookupDspVersions (
  proxy: EdcProxyConfig,
  address: string,
  isPartner: boolean,
  fetchFn: typeof fetch,
): Promise<DspVersions | undefined> {
  const path = dspAddressPath(address)
  const segments = path.split('/')
  for (let depth = 0; depth <= dspVersionMaxPathDepth && depth < segments.length; depth++) {
    const basePath = segments.slice(0, segments.length - depth).join('/')
    const baseAddress = dspAddressWithPath(address, basePath)
    const url = dspAddressWithPath(address, `${basePath}/.well-known/dspace-version`)
    if (isPartner && !isCounterPartyAddressAllowed(proxy, url)) {
      continue
    }

    let versions: DspVersion[] | undefined
    try {
      versions = await fetchDspVersions(proxy, url, fetchFn)
    } catch (error) {
      if (isAbortError(error)) {
        throw error // The client is gone; caching a failure would send the wrong version for a while
      }
      console.warn(`Could not read the DSP versions of ${describeOrigin(url)}:`, describeFetchError(error))
      return undefined
    }

    const versionPath = path.slice(basePath.length)
    // `…/dsp/v0.8` names v0.8 by its version, though tractusx-edc serves it at `/`, and `…/dsp/2025-1` may name
    // a version the partner doesn't speak (anymore)
    const isBelowVersion = !versionPath || dspVersionPathPattern.test(versionPath)
      || versions?.some(version => [version.path, `/${version.version}`].includes(versionPath))
    if (versions && isBelowVersion) {
      return { baseAddress, versions }
    }
  }
  return undefined
}

/** The HTTPS versions a connector lists, or undefined if it lists none. Throws if it can't be reached or times out. */
async function fetchDspVersions (
  proxy: EdcProxyConfig,
  url: string,
  fetchFn: typeof fetch,
): Promise<DspVersion[] | undefined> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), proxy.requestTimeoutMs)
  try {
    // Redirects aren't followed, as they could lead past the allowlist
    const response = await fetchFn(url, { headers: { Accept: 'application/json' }, redirect: 'error', signal: controller.signal })
    if (!response.ok) {
      await response.body?.cancel()
      return undefined
    }

    const body = await readBody(response, 'DSP version response is too large', 'DSP_VERSION_RESPONSE_TOO_LARGE')
    const data: unknown = JSON.parse(new TextDecoder().decode(body))
    const entries = isPlainRecord(data) && Array.isArray(data.protocolVersions) ? data.protocolVersions : []
    const versions = entries.filter(isPlainRecord).flatMap(({ version, path, binding }) =>
      // tractusx-edc 0.10 lists its versions without binding
      typeof version === 'string' && version && typeof path === 'string' && path.startsWith('/')
      && (binding === undefined || binding === 'HTTPS')
        ? [{ version, path: path.replace(/\/+$/, '') }]
        : [])
    return versions.length > 0 ? versions : undefined
  } catch (error) {
    if (error instanceof SyntaxError || isHttpError(error)) {
      return undefined // Not JSON or too large: no versions listed here
    }
    if (controller.signal.aborted) {
      throw new Error(`No response within ${proxy.requestTimeoutMs} ms`, { cause: error })
    }
    throw error
  } finally {
    clearTimeout(timeout)
  }
}

// The path of a DSP address without query, fragment and trailing slashes, e.g. `/api/v1/dsp/2025-1`
function dspAddressPath (counterPartyAddress: string): string {
  try {
    return new URL(counterPartyAddress).pathname.replace(/\/+$/, '')
  } catch {
    return counterPartyAddress.replace(/[?#].*$/, '').replace(/\/+$/, '')
  }
}

export function buildEdrRequestQueryBody (contractNegotiationId: string): Record<string, unknown> {
  const normalizedContractNegotiationId = trimString(contractNegotiationId)
  if (!normalizedContractNegotiationId) {
    throw createHttpError('contractNegotiationId is required for EDR lookup', 502)
  }

  return {
    '@context': contractContext,
    '@type': 'QuerySpec',
    'offset': 0,
    'limit': 100,
    'filterExpression': [
      {
        operandLeft: 'contractNegotiationId',
        operator: '=',
        operandRight: normalizedContractNegotiationId,
      },
    ],
  }
}

/**
 * Query of the EDRs the EDC holds for the asset of the provider, newest first. More than one exist e.g. after the asset was
 * negotiated again, and a few of them are enough to find one that can still be refreshed.
 */
export function buildCachedEdrQueryBody (assetId: string, providerId: string): Record<string, unknown> {
  return {
    '@context': contractContext,
    '@type': 'QuerySpec',
    'offset': 0,
    'limit': 5,
    'sortField': 'createdAt',
    'sortOrder': 'DESC',
    'filterExpression': [
      { operandLeft: 'assetId', operator: '=', operandRight: assetId },
      { operandLeft: 'providerId', operator: '=', operandRight: providerId },
    ],
  }
}

export async function fetchDtrShellDescriptors (
  proxy: EdcProxyConfig,
  request: EdcDtrDescriptorRequest,
  options: EdcTransferOptions = {},
): Promise<EdcTransferResult> {
  const access = await ensureDtrAccess(proxy, request, options)
  const queryParams = new URLSearchParams()
  const limit = normalizeLimit(request.limit)
  if (limit !== undefined) {
    queryParams.set('limit', String(limit))
  }
  if (trimString(request.cursor)) {
    queryParams.set('cursor', trimString(request.cursor))
  }
  for (const assetId of request.assetIds ?? []) {
    const name = trimString(assetId.name)
    const value = trimString(assetId.value)
    if (name !== '' && value !== '') {
      queryParams.append('assetIds', base64UrlEncode(JSON.stringify({ name, value })))
    }
  }

  return fetchDtrData(proxy, access, '/shell-descriptors', queryParams, transferFetch(options))
}

export async function fetchDtrShellDescriptorById (
  proxy: EdcProxyConfig,
  request: EdcDtrDescriptorByIdRequest,
  options: EdcTransferOptions = {},
): Promise<EdcTransferResult> {
  const descriptorId = trimString(request.descriptorId)
  if (!descriptorId) {
    throw createHttpError('descriptorId is required for DTR descriptor lookup', 400)
  }

  const access = await ensureDtrAccess(proxy, request, options)
  return fetchDtrData(
    proxy,
    access,
    `/shell-descriptors/${base64UrlEncode(descriptorId)}`,
    new URLSearchParams(),
    transferFetch(options),
  )
}

export async function fetchSubmodel (
  proxy: EdcProxyConfig,
  request: EdcSubmodelFetchRequest,
  options: EdcTransferOptions = {},
): Promise<EdcTransferResult> {
  const endpoint = extractSubmodelEndpointInfo(request)
  const access = await ensureSubmodelAccess(proxy, request, endpoint, options)
  return fetchSubmodelData(proxy, access, endpoint.href, transferFetch(options))
}

/**
 * Fetches the data of an asset of the counterparty from its data plane, with a cached EDR of the asset or a new negotiation.
 */
export async function fetchData (
  proxy: EdcProxyConfig,
  request: EdcDataFetchRequest,
  options: EdcTransferOptions = {},
): Promise<EdcTransferResult> {
  const access = await ensureAssetAccess(proxy, request, 'fetch', options)
  return requestEdrData(
    proxy,
    access,
    trimString(access.dataAddress.endpoint),
    { method: 'GET' },
    'Data plane fetch failed',
    transferFetch(options),
  )
}

/**
 * Posts the given data (e.g. an AAS or Submodel) to the data plane of a push asset of the counterparty, with a cached EDR of
 * the asset or a new negotiation.
 */
export async function pushData (
  proxy: EdcProxyConfig,
  request: EdcDataPushRequest,
  options: EdcTransferOptions = {},
): Promise<EdcTransferResult> {
  if (!request.data || typeof request.data !== 'object') {
    throw createHttpError('data is required for EDC data push', 400)
  }

  const access = await ensureAssetAccess(proxy, request, 'push', options)
  return requestEdrData(
    proxy,
    access,
    trimString(access.dataAddress.endpoint),
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(request.data) },
    'Data plane push failed',
    transferFetch(options),
  )
}

export function extractSubmodelEndpointInfo (request: EdcSubmodelFetchRequest): SubmodelEndpointInfo {
  const requestHref = trimString(request.href)
  const requestSubprotocolBody = trimString(request.subprotocolBody)
  const descriptorEndpoint = getSubmodelDescriptorEndpoint(request.submodelDescriptor)
  const href = requestHref || descriptorEndpoint.href
  const subprotocolBody = requestSubprotocolBody || descriptorEndpoint.subprotocolBody
  const parsedSubprotocolBody = parseSubprotocolBody(subprotocolBody)
  const assetId = parsedSubprotocolBody.id
  const dspEndpoint = parsedSubprotocolBody.dspEndpoint

  if (!href) {
    throw createHttpError('Submodel descriptor did not include an endpoint href', 400)
  }
  if (!subprotocolBody) {
    throw createHttpError('Submodel descriptor did not include a subprotocolBody', 400)
  }
  if (!assetId) {
    throw createHttpError('subprotocolBody.id is required for EDC submodel access', 400)
  }
  if (!dspEndpoint) {
    throw createHttpError('subprotocolBody.dspEndpoint is required for EDC submodel access', 400)
  }

  return {
    assetId,
    dspEndpoint,
    href,
    subprotocolBody,
  }
}

export function parseSubprotocolBody (value: unknown): Record<string, string> {
  const body = trimString(value)
  if (!body) {
    return {}
  }

  const params: Record<string, string> = {}
  for (const segment of body.split(';')) {
    const [rawKey, ...rawValueParts] = segment.split('=')
    const key = trimString(rawKey)
    const rawValue = rawValueParts.join('=')
    const paramValue = trimString(rawValue)
    if (!key || rawValueParts.length === 0) {
      continue
    }
    params[key] = paramValue
  }

  return params
}

export async function forwardToEdc (
  proxy: EdcProxyConfig,
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  path: string,
  body?: Record<string, unknown>,
  fetchFn: typeof fetch = fetch,
): Promise<EdcForwardResult> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), proxy.requestTimeoutMs)

  try {
    const response = await fetchFn(joinManagementUrl(proxy, path), {
      method,
      headers: {
        'Content-Type': 'application/json',
        [proxy.apiKeyHeader]: proxy.apiKey,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    })
    const responseBody = await readBody(response, 'EDC response is too large', 'EDC_RESPONSE_TOO_LARGE')
    const data = parseBodyText(new TextDecoder().decode(responseBody), response)

    return {
      status: response.status,
      headers: {
        'content-type': response.headers.get('content-type') ?? 'application/json',
      },
      data,
    }
  } catch (error) {
    if (isAbortError(error) || isHttpError(error)) {
      throw error
    }

    console.error(`Error forwarding ${method} to EDC:`, error)
    return {
      status: 500,
      headers: { 'content-type': 'application/json' },
      data: { error: describeFetchError(error) },
    }
  } finally {
    clearTimeout(timeout)
  }
}

function isAbortError (error: unknown): boolean {
  // By name only: a DOMException, e.g. the reason of an aborted transfer, is no Error in every environment (jsdom)
  return (error as { name?: unknown } | null | undefined)?.name === 'AbortError'
}

function describeFetchError (error: unknown): string {
  if (isAbortError(error)) {
    return 'Request to EDC timed out'
  }
  if (error instanceof Error) {
    return error.message
  }
  return 'Unknown error while forwarding request to EDC'
}

/** A 400, not a 403: the UI takes a 403 for missing rights of the user, but the allowlist is server configuration. */
function assertCounterPartyAddressAllowed (proxy: EdcProxyConfig, counterPartyAddress: string): void {
  if (!isCounterPartyAddressAllowed(proxy, counterPartyAddress)) {
    throw createHttpError(
      'counterPartyAddress is not allowed by the EDC proxy allowlist',
      400,
      `Add the DSP endpoint of the partner to CX_EDC_ALLOWED_COUNTER_PARTY_ADDRESSES (or allowedCounterPartyAddresses of the EDC proxy "${proxy.id}").`,
      'EDC_COUNTER_PARTY_ADDRESS_NOT_ALLOWED',
    )
  }
}

async function ensureDtrAccess (
  proxy: EdcProxyConfig,
  request: EdcDtrDescriptorRequest | EdcDtrDescriptorByIdRequest,
  options: EdcTransferOptions,
): Promise<EdcTransferAccess> {
  const transferProcessId = trimString(request.transferProcessId)
  const fetchFn = transferFetch(options)

  if (transferProcessId) {
    const dataAddress = await getDataAddress(proxy, transferProcessId, fetchFn)
    return {
      dataAddress,
      metadata: { transferProcessId },
    }
  }

  const counterPartyId = trimString(request.counterPartyId)
  const counterPartyAddress = trimString(request.counterPartyAddress)
  if (!counterPartyId) {
    throw createHttpError('counterPartyId is required for EDC DTR access', 400)
  }
  if (!counterPartyAddress) {
    throw createHttpError('counterPartyAddress is required for EDC DTR access', 400)
  }

  // The catalog request of an asset ID requests only its dataset
  const dtrAssetId = trimString(request.dtrAssetId)
  return negotiateCatalogOffer(
    proxy,
    {
      counterPartyId,
      counterPartyAddress,
      ...(dtrAssetId ? { assetId: dtrAssetId } : { querySpec: buildDigitalTwinRegistryQuerySpec() }),
    },
    catalog => extractDigitalTwinRegistryOffer(catalog, dtrAssetId),
    options,
  )
}

async function ensureSubmodelAccess (
  proxy: EdcProxyConfig,
  request: EdcSubmodelFetchRequest,
  endpoint: SubmodelEndpointInfo,
  options: EdcTransferOptions,
): Promise<EdcTransferAccess> {
  const transferProcessId = trimString(request.transferProcessId)
  const fetchFn = transferFetch(options)

  if (transferProcessId) {
    const dataAddress = await getDataAddress(proxy, transferProcessId, fetchFn)
    return {
      dataAddress,
      metadata: {
        assetId: endpoint.assetId,
        transferProcessId,
      },
    }
  }

  const counterPartyId = trimString(request.counterPartyId)
  if (!counterPartyId) {
    throw createHttpError('counterPartyId is required for EDC submodel access', 400)
  }

  return negotiateCatalogOffer(
    proxy,
    {
      counterPartyId,
      counterPartyAddress: endpoint.dspEndpoint,
      assetId: endpoint.assetId,
    },
    catalog => extractSubmodelOffer(catalog, endpoint.assetId),
    options,
  )
}

/**
 * Requests the catalog of the counterparty, negotiates the offer taken from it and returns the data address of the EDR.
 */
async function negotiateCatalogOffer (
  proxy: EdcProxyConfig,
  catalogRequest: EdcCatalogRequest,
  extractOffer: (catalog: unknown) => EdcAssetOffer,
  options: EdcTransferOptions,
): Promise<EdcTransferAccess> {
  const fetchFn = transferFetch(options)
  const { response: catalogResponse, dsp } = await requestCatalog(
    proxy,
    catalogRequest.counterPartyAddress,
    catalogRequestBody(proxy, catalogRequest, catalogRequest.querySpec), // Built by the BFF, not by the client
    fetchFn,
  )
  assertSuccessfulEdcResponse(catalogResponse, 'Catalog request failed')

  const offer = extractOffer(catalogResponse.data)
  const negotiationResponse = await forwardToEdc(
    proxy,
    'POST',
    '/v3/edrs',
    buildEdrContractRequestBody(catalogRequest, offer, dsp),
    fetchFn,
  )
  return negotiateEdrAccess(proxy, offer, negotiationResponse, options, fetchFn)
}

/**
 * Returns the access to the asset with the given ID in the catalog of the counterparty, e.g. to fetch data from or push data
 * to it. An EDR the EDC already holds for the asset is reused, and only without one the asset is negotiated: every
 * negotiation adds a contract agreement on both connectors, and on the provider side each one keeps the asset from being deleted.
 */
async function ensureAssetAccess (
  proxy: EdcProxyConfig,
  request: EdcDataFetchRequest,
  transfer: 'fetch' | 'push',
  options: EdcTransferOptions,
): Promise<EdcTransferAccess> {
  const assetId = trimString(request.assetId)
  const counterPartyId = trimString(request.counterPartyId)
  const counterPartyAddress = trimString(request.counterPartyAddress)
  if (!assetId) {
    throw createHttpError(`assetId is required for EDC data ${transfer}`, 400)
  }
  if (!counterPartyId) {
    throw createHttpError(`counterPartyId is required for EDC data ${transfer}`, 400)
  }
  if (!counterPartyAddress) {
    throw createHttpError(`counterPartyAddress is required for EDC data ${transfer}`, 400)
  }
  // Checked before the lookup as well: a reused EDR skips the catalog request, which checks it otherwise
  assertCounterPartyAddressAllowed(proxy, counterPartyAddress)

  const cachedAccess = await findCachedEdrAccess(proxy, assetId, counterPartyId, options)
  if (cachedAccess) {
    return cachedAccess
  }

  const assetLabel = transfer === 'push' ? 'push asset' : 'asset'
  return negotiateCatalogOffer(
    proxy,
    {
      counterPartyId,
      counterPartyAddress,
      assetId,
    },
    catalog => extractCatalogDatasetOffer(catalog, {
      assetId,
      missingDatasetMessage: `Catalog did not contain the requested ${assetLabel}`,
      missingAssetIdMessage: `Dataset of the ${assetLabel} did not include an asset ID`,
      missingPolicyMessage: `Dataset of the ${assetLabel} did not include a contract policy`,
    }),
    options,
  )
}

/**
 * Returns the access of the newest EDR the EDC holds for the asset of the provider whose data address can still be
 * refreshed, or undefined if there is none, e.g. as its transfer process was terminated or its contract has expired.
 * The EDR names the provider by its participant ID only, not by its DSP address: if several connectors of one participant
 * offer the same asset ID, the EDR of another one of them may be reused.
 * Reusing an EDR only saves a negotiation, so a failed lookup or refresh negotiates instead. Only an aborted transfer ends here.
 */
async function findCachedEdrAccess (
  proxy: EdcProxyConfig,
  assetId: string,
  providerId: string,
  options: EdcTransferOptions,
): Promise<EdcTransferAccess | undefined> {
  const fetchFn = transferFetch(options)
  let edrResponse: EdcForwardResult
  try {
    edrResponse = await forwardToEdc(
      proxy,
      'POST',
      '/v3/edrs/request',
      buildCachedEdrQueryBody(assetId, providerId),
      fetchFn,
    )
  } catch (error) {
    if (options.signal?.aborted) {
      throw error
    }
    return warnNoCachedEdr(proxy, describeFetchError(error))
  }
  // E.g. an EDC that doesn't know the filter or the sort of the query: negotiating still works
  if (edrResponse.status < 200 || edrResponse.status >= 300) {
    return warnNoCachedEdr(proxy, [String(edrResponse.status), getEdcErrorDetails(edrResponse.data)].filter(Boolean).join(': '))
  }

  for (const edrEntry of asArray<Record<string, unknown>>(edrResponse.data)) {
    // An EDC that ignores the filter returns EDRs of other assets or providers, whose data address would get the data
    if (trimString(edrEntry.assetId) !== assetId || trimString(edrEntry.providerId) !== providerId) {
      continue
    }

    const transferProcessId = edrTransferProcessId(edrEntry)
    if (!transferProcessId) {
      continue
    }

    let dataAddress: Record<string, unknown>
    try {
      dataAddress = await getDataAddress(proxy, transferProcessId, fetchFn)
    } catch (error) {
      if (options.signal?.aborted) {
        throw error
      }
      continue // Can't be refreshed anymore, or the EDC timed out: try the next one, then negotiate
    }

    return {
      dataAddress,
      metadata: {
        assetId,
        providerId,
        agreementId: trimString(edrEntry.agreementId) || undefined,
        contractNegotiationId: trimString(edrEntry.contractNegotiationId) || undefined,
        transferProcessId,
      },
    }
  }

  return undefined
}

// Logged, as a lookup that always fails would negotiate a new contract on every transfer
function warnNoCachedEdr (proxy: EdcProxyConfig, reason: string): undefined {
  console.warn(`Catena-X EDC BFF: EDR lookup of EDC proxy "${proxy.id}" failed (${reason}), negotiating the asset instead`)
  return undefined
}

/** The transfer process of an EDR entry: the EDC names it in `transferProcessId`, and uses it as the `@id` of the entry */
function edrTransferProcessId (edrEntry: Record<string, unknown>): string {
  return trimString(edrEntry.transferProcessId) || trimString(edrEntry['@id'])
}

async function negotiateEdrAccess (
  proxy: EdcProxyConfig,
  offer: EdcAssetOffer,
  negotiationResponse: EdcForwardResult,
  options: EdcTransferOptions,
  fetchFn: typeof fetch,
): Promise<EdcTransferAccess> {
  assertSuccessfulEdcResponse(negotiationResponse, 'Contract negotiation failed')

  const contractNegotiationId = trimString((negotiationResponse.data as Record<string, unknown>)?.['@id'])
  if (!contractNegotiationId) {
    throw createHttpError('Contract negotiation did not return a negotiation ID', 502)
  }

  const edrEntry = await pollEdrEntry(
    proxy,
    contractNegotiationId,
    offer.assetId,
    fetchFn,
    options.pollingAttempts ?? proxy.edrPollingAttempts,
    options.pollingIntervalMs ?? proxy.edrPollingIntervalMs,
    options.signal,
  )
  const normalizedTransferProcessId = edrTransferProcessId(edrEntry)
  if (!normalizedTransferProcessId) {
    throw createHttpError('EDC EDR entry did not include a transfer process ID', 502)
  }

  const dataAddress = await getDataAddress(proxy, normalizedTransferProcessId, fetchFn)
  return {
    dataAddress,
    metadata: {
      assetId: trimString(edrEntry.assetId) || offer.assetId,
      providerId: trimString(edrEntry.providerId) || offer.participantId,
      agreementId: trimString(edrEntry.agreementId) || undefined,
      contractNegotiationId,
      transferProcessId: normalizedTransferProcessId,
    },
  }
}

/**
 * Throws if the EDC refused a request. The messages of the EDC response become the error details, e.g. why the
 * counterparty rejected a catalog request, while the message keeps the failed step and its status.
 */
function assertSuccessfulEdcResponse (result: EdcForwardResult, message: string): void {
  if (result.status < 200 || result.status >= 300) {
    throw createHttpError(`${message} (${result.status})`, 502, getEdcErrorDetails(result.data))
  }
}

/**
 * Joins the distinct messages of an EDC error response (`ApiErrorDetail[]`) or of a failed forward (`{ error }`).
 */
function getEdcErrorDetails (data: unknown): string | undefined {
  const messages = asArray<Record<string, unknown>>(data)
    .map(entry => trimString(entry?.message) || trimString(entry?.error))
    .filter(Boolean)

  return messages.length > 0 ? [...new Set(messages)].join('; ') : undefined
}

async function pollEdrEntry (
  proxy: EdcProxyConfig,
  contractNegotiationId: string,
  assetId: string,
  fetchFn: typeof fetch,
  attempts: number,
  intervalMs: number,
  signal?: AbortSignal,
): Promise<Record<string, unknown>> {
  const maxAttempts = Math.max(1, attempts)

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const edrResponse = await forwardToEdc(
      proxy,
      'POST',
      '/v3/edrs/request',
      buildEdrRequestQueryBody(contractNegotiationId),
      fetchFn,
    )
    assertSuccessfulEdcResponse(edrResponse, 'EDC EDR lookup failed')

    // The query filters by the negotiation, so an entry may leave out these fields, but one of another negotiation or asset doesn't count
    const edrEntry = asArray<Record<string, unknown>>(edrResponse.data).find(entry =>
      matchesIfSet(entry.contractNegotiationId, contractNegotiationId) && matchesIfSet(entry.assetId, assetId))
    if (edrEntry) {
      return edrEntry
    }

    if (attempt < maxAttempts - 1) {
      await delay(intervalMs, signal)
    }
  }

  throw createHttpError('EDC EDR was not available before polling timed out', 504)
}

function matchesIfSet (value: unknown, expected: string): boolean {
  const normalizedValue = trimString(value)
  return normalizedValue === '' || normalizedValue === expected
}

async function getDataAddress (
  proxy: EdcProxyConfig,
  transferProcessId: string,
  fetchFn: typeof fetch,
): Promise<Record<string, unknown>> {
  const dataAddressResponse = await forwardToEdc(
    proxy,
    'GET',
    `/v3/edrs/${encodeURIComponent(transferProcessId)}/dataaddress?auto_refresh=true`,
    undefined,
    fetchFn,
  )
  assertSuccessfulEdcResponse(dataAddressResponse, 'EDC dataaddress lookup failed')

  if (!dataAddressResponse.data || typeof dataAddressResponse.data !== 'object') {
    throw createHttpError('EDC dataaddress lookup returned an invalid response', 502)
  }

  const dataAddress = dataAddressResponse.data as Record<string, unknown>
  if (!trimString(dataAddress.endpoint)) {
    throw createHttpError('EDC dataaddress did not include an endpoint', 502)
  }
  if (!trimString(dataAddress.authorization)) {
    throw createHttpError('EDC dataaddress did not include authorization', 502)
  }

  return dataAddress
}

async function fetchDtrData (
  proxy: EdcProxyConfig,
  access: EdcTransferAccess,
  path: string,
  queryParams: URLSearchParams,
  fetchFn: typeof fetch,
): Promise<EdcTransferResult> {
  const url = buildDtrDataUrl(trimString(access.dataAddress.endpoint), path, queryParams)
  return requestEdrData(proxy, access, url, { method: 'GET' }, 'DTR data plane request failed', fetchFn)
}

async function fetchSubmodelData (
  proxy: EdcProxyConfig,
  access: EdcTransferAccess,
  href: string,
  fetchFn: typeof fetch,
): Promise<EdcTransferResult> {
  const url = buildSubmodelDataUrl(trimString(access.dataAddress.endpoint), href)
  return requestEdrData(proxy, access, url, { method: 'GET' }, 'Submodel data plane request failed', fetchFn)
}

/**
 * Sends a JSON request with the authorization of the EDR to its data plane and answers with the data and the EDC metadata.
 * A failed response, and a JSON response that doesn't parse, become a 502 error that starts with `failureMessage`.
 */
async function requestEdrData (
  proxy: EdcProxyConfig,
  access: EdcTransferAccess,
  url: string,
  init: { method: 'GET' | 'POST', headers?: Record<string, string>, body?: string },
  failureMessage: string,
  fetchFn: typeof fetch,
): Promise<EdcTransferResult> {
  const { response, body } = await requestDataPlane(proxy, url, {
    ...init,
    headers: {
      Authorization: trimString(access.dataAddress.authorization),
      Accept: 'application/json',
      ...init.headers,
    },
  }, fetchFn)

  if (!response.ok) {
    // The body is left out on purpose: it comes from the provider's backend and can hold internal details
    // (e.g. stack traces or host names) the consumer shouldn't see. The provider finds the cause in its data plane log.
    throw createHttpError(`${failureMessage} (${response.status})`, 502)
  }

  // The charset the data plane declares, e.g. ISO-8859-1 for a CSV of an older system, and strict UTF-8 without one
  const charset = declaredCharset(response)
  let decoder: TextDecoder
  try {
    decoder = new TextDecoder(charset ?? 'utf8', { fatal: true })
  } catch {
    throw createHttpError(
      `${failureMessage} (unsupported charset)`,
      502,
      `The data plane answered in the charset "${charset}", which the BFF can't decode.`,
      'DATA_PLANE_RESPONSE_NOT_TEXT',
    )
  }

  let text: string
  try {
    text = decoder.decode(body)
  } catch {
    // Decoding binary content as text would garble it, e.g. a PDF or CAD file of the asset
    throw createHttpError(
      `${failureMessage} (binary response)`,
      502,
      charset
        ? `The data plane answered with content that is not text in its charset "${charset}", e.g. a PDF or an image. The BFF passes on only text and JSON.`
        : 'The data plane answered with content that is not UTF-8 text, e.g. a PDF or an image. The BFF passes on only text and JSON.',
      'DATA_PLANE_RESPONSE_NOT_TEXT',
    )
  }

  let data: unknown
  try {
    data = parseBodyText(text, response)
  } catch {
    // A bad response of the provider, not of the BFF (500) or the client (400)
    throw createHttpError(
      `${failureMessage} (invalid JSON response)`,
      502,
      'The data plane answered with a JSON content type, but its body is not valid JSON.',
    )
  }

  return {
    status: response.status,
    data,
    metadata: access.metadata,
  }
}

/**
 * Calls the data plane endpoint of an EDR. The provider chooses this endpoint, so it has to be on the data plane allowlist,
 * redirects aren't followed (they could lead past the allowlist), and the request ends after `requestTimeoutMs`.
 * An endpoint off the allowlist is a 502, not a 403: the provider named it, and the UI takes a 403 for missing rights of the user.
 * The body is read within that time, up to `maxResponseBytes`, but neither decoded nor parsed, so the caller can check
 * the status first.
 */
async function requestDataPlane (
  proxy: EdcProxyConfig,
  url: string,
  init: RequestInit,
  fetchFn: typeof fetch,
): Promise<{ response: Response, body: Uint8Array }> {
  if (!isDataPlaneAddressAllowed(proxy, url)) {
    throw createHttpError(
      'Data plane address is not allowed by the EDC proxy allowlist',
      502,
      `Add the data plane ${describeOrigin(url)} to CX_EDC_ALLOWED_DATA_PLANE_ADDRESSES (or allowedDataPlaneAddresses of the EDC proxy "${proxy.id}").`,
      'DATA_PLANE_ADDRESS_NOT_ALLOWED',
    )
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), proxy.requestTimeoutMs)

  try {
    const response = await fetchFn(url, { ...init, redirect: 'manual', signal: controller.signal })
    if (response.status >= 300 && response.status < 400) {
      throw createHttpError(
        `Data plane redirect was not followed (${response.status})`,
        502,
        `The data plane ${describeOrigin(url)} redirected to ${describeRedirectOrigin(url, response)}. `
        + 'Redirects of a data plane are not followed, as they could lead past the data plane allowlist.',
        'DATA_PLANE_REDIRECT_REFUSED',
      )
    }
    return { response, body: await readBody(response, 'Data plane response is too large', 'DATA_PLANE_RESPONSE_TOO_LARGE') }
  } finally {
    clearTimeout(timeout)
  }
}

// Only the origin: path and query of the endpoint may carry tokens
function describeOrigin (url: string): string {
  try {
    return new URL(url).origin
  } catch {
    return 'address'
  }
}

// The origin of the `Location` header, which may be relative to the requested URL
function describeRedirectOrigin (url: string, response: Response): string {
  const location = response.headers.get('Location')
  if (!location) {
    return 'another address'
  }
  try {
    return new URL(location, url).origin
  } catch {
    return 'another address'
  }
}

function buildDtrDataUrl (endpoint: string, path: string, queryParams: URLSearchParams): string {
  const baseUrl = endpoint.replace(/\/+$/, '')
  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  const queryString = queryParams.toString()
  return `${baseUrl}${normalizedPath}${queryString ? `?${queryString}` : ''}`
}

function buildSubmodelDataUrl (endpoint: string, href: string): string {
  const normalizedEndpoint = trimString(endpoint)
  const normalizedHref = trimString(href)
  if (!normalizedEndpoint) {
    throw createHttpError('EDC dataaddress did not include an endpoint', 502)
  }
  if (!normalizedHref) {
    throw createHttpError('Submodel descriptor did not include an endpoint href', 400)
  }

  try {
    const endpointUrl = new URL(normalizedEndpoint)
    const hrefUrl = new URL(normalizedHref, endpointUrl)
    const baseUrl = endpointUrl.toString().replace(/[?#].*$/, '').replace(/\/+$/, '')
    const hrefPath = stripBasePath(hrefUrl.pathname, endpointUrl.pathname)
    return `${baseUrl}${hrefPath}${hrefUrl.search}`
  } catch {
    throw createHttpError('Submodel endpoint URL is invalid', 400)
  }
}

function normalizeLimit (limit: unknown): number | undefined {
  const numericLimit = Number(limit)
  if (!Number.isInteger(numericLimit) || numericLimit <= 0) {
    return undefined
  }
  return Math.min(numericLimit, 1000)
}

function asArray<T = unknown> (value: unknown): T[] {
  if (Array.isArray(value)) {
    return value as T[]
  }
  if (value && typeof value === 'object') {
    return [value as T]
  }
  return []
}

/**
 * Returns the expanded `dct:type` of a dataset. Catalogs write it as an `@id` or a string, expanded or compacted, e.g.
 * `cx-taxo:DigitalTwinRegistry`, the same forms the catalog page accepts.
 */
function getDatasetTypeId (dataset: unknown): string {
  const type = getRecordValue(dataset as Record<string, unknown> | undefined, datasetTypeKeys)
  const typeId = trimString((type as Record<string, unknown> | undefined)?.['@id'] ?? type)
  return typeId.startsWith('cx-taxo:') ? contractContext['cx-taxo'] + typeId.slice('cx-taxo:'.length) : typeId
}

function getRecordValue (record: Record<string, unknown> | undefined, keys: string[]): unknown {
  if (!record) {
    return undefined
  }

  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(record, key)) {
      return record[key]
    }
  }

  return undefined
}

function getDatasetId (value: unknown): string {
  const record = value as Record<string, unknown> | undefined
  return trimString(record?.['@id']) || trimString(record?.id)
}

function stripBasePath (hrefPath: string, endpointPath: string): string {
  const normalizedHrefPath = normalizeUrlPath(hrefPath)
  const normalizedEndpointPath = normalizeUrlPath(endpointPath)

  if (normalizedEndpointPath === '/') {
    return normalizedHrefPath
  }

  if (normalizedHrefPath === normalizedEndpointPath) {
    return ''
  }

  if (normalizedHrefPath.startsWith(`${normalizedEndpointPath}/`)) {
    return normalizedHrefPath.slice(normalizedEndpointPath.length)
  }

  return normalizedHrefPath
}

function normalizeUrlPath (path: string): string {
  const normalizedPath = `/${path.replace(/^\/+/, '').replace(/\/+$/, '')}`
  return normalizedPath === '' ? '/' : normalizedPath
}

function getSubmodelDescriptorEndpoint (descriptor: unknown): { href: string, subprotocolBody: string } {
  const endpoints = asArray((descriptor as Record<string, unknown> | undefined)?.endpoints)
  const dspEndpoint = endpoints.find(endpoint => {
    const protocolInformation = (endpoint as Record<string, unknown> | undefined)?.protocolInformation as Record<string, unknown> | undefined
    return trimString(protocolInformation?.subprotocol).toUpperCase() === 'DSP'
      && trimString(protocolInformation?.subprotocolBody) !== ''
  })
  const endpoint = dspEndpoint ?? endpoints.find(candidate => {
    const protocolInformation = (candidate as Record<string, unknown> | undefined)?.protocolInformation as Record<string, unknown> | undefined
    return trimString(protocolInformation?.subprotocolBody) !== ''
  })
  const protocolInformation = (endpoint as Record<string, unknown> | undefined)?.protocolInformation as Record<string, unknown> | undefined

  return {
    href: trimString(protocolInformation?.href),
    subprotocolBody: trimString(protocolInformation?.subprotocolBody),
  }
}

function cloneRecord (record: Record<string, unknown>): Record<string, unknown> {
  return structuredClone(record)
}

function base64UrlEncode (value: string): string {
  return Buffer.from(value.trim(), 'utf8').toString('base64url')
}

function delay (durationMs: number, signal?: AbortSignal): Promise<void> {
  return sleep(Math.max(0, durationMs), undefined, { signal })
}

/**
 * The fetch of a data transfer or catalog request. Once its signal is aborted, it sends nothing more, e.g. no push
 * to the data plane after the client is gone, and it aborts the requests still running.
 */
export function transferFetch (options: EdcTransferOptions): typeof fetch {
  const fetchFn = options.fetchFn ?? fetch
  const { signal } = options
  if (!signal) {
    return fetchFn
  }

  return (input, init) => {
    signal.throwIfAborted()
    return fetchFn(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, signal]) : signal })
  }
}

/**
 * Reads the body of a response of the EDC or a data plane, at most `maxResponseBytes`.
 * A larger body is a bad response of the other side (502): reading ends there, so it doesn't fill the memory of the BFF.
 */
async function readBody (response: Response, message: string, code: string): Promise<Uint8Array> {
  const tooLarge = () => createHttpError(
    message,
    502,
    `The response is larger than ${maxResponseBytes / (1024 * 1024)} MiB, the most the BFF reads.`,
    code,
  )
  // A compressed body is smaller than its decompressed form, so a Content-Length above the limit is enough to stop
  if (Number(response.headers.get('content-length')) > maxResponseBytes) {
    await response.body?.cancel()
    throw tooLarge()
  }
  if (!response.body) {
    return new Uint8Array()
  }

  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let totalBytes = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) {
      return Buffer.concat(chunks, totalBytes)
    }
    totalBytes += value.byteLength
    if (totalBytes > maxResponseBytes) {
      await reader.cancel()
      throw tooLarge()
    }
    chunks.push(value)
  }
}

function isHttpError (error: unknown): boolean {
  return typeof (error as { status?: unknown } | null | undefined)?.status === 'number'
}

/** Parses the body text of the response as JSON if its content type says so; throws a SyntaxError if it isn't JSON. */
function declaredCharset (response: Response): string | undefined {
  return /;\s*charset\s*=\s*"?([^";\s]+)/i.exec(response.headers.get('content-type') ?? '')?.[1]
}

function parseBodyText (text: string, response: Response): unknown {
  if (text.trim() === '') {
    return {}
  }

  const contentType = response.headers.get('content-type') ?? ''
  if (contentType.includes('application/json') || contentType.includes('+json')) {
    return JSON.parse(text)
  }

  return text
}

function trimString (value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}
