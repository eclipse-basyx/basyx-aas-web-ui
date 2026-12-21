// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { EdcForwardResult, EdcTransferOptions, EdcTransferResult } from './edcRequests.js'
import type {
  EdcBffPrincipal,
  EdcBffRuntimeConfig,
  EdcCatalogRequest,
  EdcDiscoveryRequest,
  EdcProxyConfig,
  EdcQuerySpecRequest,
} from './types.js'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { pathToFileURL } from 'node:url'
import {
  assertNoSecretPlaceholders,
  hasSecretPlaceholders,
  redactAssetSecrets,
  restoreAssetSecrets,
} from './assetSecrets.js'
import { authorizeRequest, createAuthError } from './auth.js'
import {
  getConfigWarnings,
  isDataPushAllowed,
  isManagementWriteAllowed,
  isProxyReadAllowed,
  loadRuntimeConfig,
  redactProxyConfig,
} from './config.js'
import {
  buildCatalogRequestBody,
  buildConnectorDiscoveryRequestBody,
  buildDspVersionParamsRequestBody,
  buildQuerySpecRequestBody,
  fetchData,
  fetchDtrShellDescriptorById,
  fetchDtrShellDescriptors,
  fetchSubmodel,
  forwardToEdc,
  pushData,
  requestCatalog,
  transferFetch,
} from './edcRequests.js'
import { createHttpError } from './httpErrors.js'

const proxyUrls = getProxyUrls()
if (proxyUrls.length > 0) {
  const redactedProxyUrls = proxyUrls
    .map(([name, url]) => `${name}=${redactCredentials(url)}`)
    .join(', ')
  if (isEnvProxyEnabled()) {
    console.log(`Catena-X EDC BFF using proxy configuration: ${redactedProxyUrls}`)
  } else {
    console.warn(
      `Catena-X EDC BFF: HTTP(S)_PROXY is set (${redactedProxyUrls}) but environment proxy support `
      + 'was not enabled before Node.js started. '
      + 'Outgoing EDC requests will not be routed through the proxy.',
    )
  }
}

function getProxyUrls (): Array<[string, string]> {
  const proxyUrls: Array<[string, string]> = []
  const httpsProxy = process.env.https_proxy ?? process.env.HTTPS_PROXY
  const httpProxy = process.env.http_proxy ?? process.env.HTTP_PROXY

  if (httpsProxy) {
    proxyUrls.push(['HTTPS_PROXY', httpsProxy])
  }
  if (httpProxy) {
    proxyUrls.push(['HTTP_PROXY', httpProxy])
  }

  return proxyUrls
}

function isEnvProxyEnabled (): boolean {
  let enabled = process.env.NODE_USE_ENV_PROXY === '1'
  const nodeOptionArguments = process.env.NODE_OPTIONS
    ?.match(/(?:^|\s)--(?:no-)?use-env-proxy(?:=(?:true|false))?(?=\s|$)/g)
    ?.map(argument => argument.trim()) ?? []

  for (const argument of [...nodeOptionArguments, ...process.execArgv]) {
    const match = /^--(no-)?use-env-proxy(?:=(?:true|false))?$/.exec(argument)
    if (match) {
      enabled = match[1] !== 'no-'
    }
  }

  return enabled
}

function redactCredentials (url: string): string {
  try {
    const parsed = new URL(url)
    if (parsed.username || parsed.password) {
      parsed.username = '***'
      parsed.password = '***'
    }
    return parsed.toString()
  } catch {
    return url.replace(/\/\/[^@/]+@/, '//***:***@')
  }
}

const apiBasePath = '/api/catena-x/edc'
const maxBodyBytes = 64 * 1024
const maxPushBodyBytes = 16 * 1024 * 1024 // Pushed AAS or Submodels may be large
/**
 * How the BFF handles each EDC management resource:
 * - `hasSecrets`: the asset keeps secrets in its data address and private properties, see `assetSecrets.ts`
 * - `updatesByPathId`: the EDC updates policies by the ID in the path, assets and contracts by the `@id` in the body
 */
const managementResources = {
  assets: { hasSecrets: true, updatesByPathId: false },
  contractdefinitions: { hasSecrets: false, updatesByPathId: false },
  policydefinitions: { hasSecrets: false, updatesByPathId: true },
} as const

type EdcManagementResource = keyof typeof managementResources

export function createEdcBffServer (config: EdcBffRuntimeConfig) {
  return createServer(async (request, response) => {
    const clientGone = abortWhenClientGone(response)
    try {
      await handleRequest(request, response, config, clientGone)
    } catch (error) {
      if (clientGone.aborted) {
        console.warn(`${request.method ?? 'UNKNOWN'} ${getRequestPath(request)}: the client closed the connection before the answer, so the BFF stopped the request`)
        return
      }
      handleError(response, request, error)
    }
  })
}

export function startEdcBffServer (config = loadRuntimeConfig()): void {
  const server = createEdcBffServer(config)

  server.once('error', error => {
    handleStartupError(error, config.port)
  })

  server.listen(config.port, () => {
    console.log(`Catena-X EDC BFF listening on port ${config.port}`)
    for (const warning of getConfigWarnings(config)) {
      console.warn(`Catena-X EDC BFF: ${warning}`)
    }
  })
}

/**
 * Aborts when the client closes the connection before the answer, e.g. when nginx gives up after its
 * `proxy_read_timeout`. A data transfer then stops, so a push that looks failed doesn't reach the partner later.
 */
function abortWhenClientGone (response: ServerResponse): AbortSignal {
  const controller = new AbortController()
  response.once('close', () => {
    if (!response.writableFinished) {
      controller.abort(new DOMException('The client closed the connection before the EDC BFF answered', 'AbortError'))
    }
  })
  return controller.signal
}

async function handleRequest (
  request: IncomingMessage,
  response: ServerResponse,
  config: EdcBffRuntimeConfig,
  clientGone: AbortSignal,
): Promise<void> {
  if (request.method === 'OPTIONS') {
    writeJsonResponse(response, 204, {})
    return
  }

  if (request.url === '/health') {
    writeJsonResponse(response, 200, { status: 'ok' })
    return
  }

  const route = parseRoute(request)
  // The proxy ID comes from the browser: the permissions are checked per proxy, against these roles
  const principal = await authorizeRequest(request, config.auth)

  const proxy = config.proxies.get(route.proxyId)
  if (!proxy) {
    // With users, an unknown proxy gets the answer of a proxy the user may not read: a 404 would tell which proxy IDs exist
    if (principal) {
      throw createProxyReadRoleMissingError(route.proxyId)
    }
    writeJsonResponse(response, 404, {
      status: 404,
      ...redactProxyConfig(undefined, route.proxyId, principal),
    })
    return
  }

  assertProxyReadAllowed(proxy, principal)

  if (route.action === 'status' && request.method === 'GET') {
    writeJsonResponse(response, 200, redactProxyConfig(proxy, route.proxyId, principal))
    return
  }

  if (route.action === 'connectors/discover' && request.method === 'POST') {
    await handleDiscoveryRequest(request, response, proxy)
    return
  }

  if (route.action === 'catalog/request' && request.method === 'POST') {
    await handleCatalogRequest(request, response, proxy, clientGone)
    return
  }

  for (const resource of Object.keys(managementResources) as EdcManagementResource[]) {
    if (await handleManagementResourceRoute(request, response, proxy, principal, route.action, resource)) {
      return
    }
  }

  if (route.action === 'dtr/shell-descriptors' && request.method === 'POST') {
    await handleTransferRequest(request, response, proxy, clientGone, fetchDtrShellDescriptors)
    return
  }

  if (route.action === 'dtr/shell-descriptors/by-id' && request.method === 'POST') {
    await handleTransferRequest(request, response, proxy, clientGone, fetchDtrShellDescriptorById)
    return
  }

  if (route.action === 'submodels/fetch' && request.method === 'POST') {
    await handleTransferRequest(request, response, proxy, clientGone, fetchSubmodel)
    return
  }

  if (route.action === 'data/fetch' && request.method === 'POST') {
    await handleTransferRequest(request, response, proxy, clientGone, fetchData)
    return
  }

  if (route.action === 'data/push' && request.method === 'POST') {
    assertDataPushAllowed(proxy, principal) // Before reading the body, which may be large
    await handleTransferRequest(request, response, proxy, clientGone, pushData, maxPushBodyBytes)
    return
  }

  throw createHttpError('Route not found', 404)
}

async function handleManagementResourceRoute (
  request: IncomingMessage,
  response: ServerResponse,
  proxy: EdcProxyConfig,
  principal: EdcBffPrincipal | undefined,
  action: string,
  resource: EdcManagementResource,
): Promise<boolean> {
  const { hasSecrets } = managementResources[resource]
  if (request.method === 'POST') {
    if (action === `${resource}/request`) {
      await handleQuerySpecRequest(request, response, proxy, resource, hasSecrets)
      return true
    }
    if (action === resource) {
      assertManagementWritesAllowed(proxy, principal)
      const prepareBody = async (body: Record<string, unknown>) => {
        if (typeof body['@id'] === 'string') {
          assertIdAddressable(body['@id'], 'It could not be updated or deleted later.')
        }
        if (hasSecrets) {
          assertNoSecretPlaceholders(body)
        }
        return body
      }
      await handleManagementWriteRequest(request, response, proxy, `/v3/${resource}`, 'POST', prepareBody)
      return true
    }
  }

  if (!action.startsWith(`${resource}/`)) {
    return false
  }

  if (request.method === 'PUT') {
    assertManagementWritesAllowed(proxy, principal)
    await handleUpdateRequest(request, response, proxy, action, resource)
    return true
  }
  if (request.method === 'DELETE') {
    assertManagementWritesAllowed(proxy, principal)
    await handleDeleteRequest(response, proxy, action, resource)
    return true
  }

  return false
}

/**
 * Every request through a proxy uses its Management API key, so in auth mode `jwt` a proxy with `readRoles`
 * serves only users with one of them, e.g. to separate tenants. Write and push roles come on top of them.
 */
function assertProxyReadAllowed (proxy: EdcProxyConfig, principal: EdcBffPrincipal | undefined): void {
  if (!isProxyReadAllowed(proxy, principal)) {
    throw createProxyReadRoleMissingError(proxy.id)
  }
}

// Also the answer for an unknown proxy in auth mode `jwt`, so the two can't be told apart
function createProxyReadRoleMissingError (proxyId: string): ReturnType<typeof createHttpError> {
  return createHttpError(
    'EDC proxy read role missing',
    403,
    `Using the EDC proxy "${proxyId}" needs one of its readRoles.`,
    'EDC_PROXY_READ_ROLE_MISSING',
  )
}

/**
 * Writes use the server's Management API key, so they need an explicit opt-in per proxy, also in auth mode `none`,
 * and in auth mode `jwt` one of the proxy's `managementWriteRoles`.
 */
function assertManagementWritesAllowed (proxy: EdcProxyConfig, principal: EdcBffPrincipal | undefined): void {
  if (!proxy.allowManagementWrites) {
    throw createHttpError(
      'EDC management writes are disabled for this proxy',
      403,
      `Set allowManagementWrites to true for the EDC proxy "${proxy.id}" to create, update or delete assets, policies and contracts.`,
      'EDC_MANAGEMENT_WRITES_DISABLED',
    )
  }
  if (!isManagementWriteAllowed(proxy, principal)) {
    throw createHttpError(
      'EDC management write role missing',
      403,
      `Creating, updating and deleting assets, policies and contracts through the EDC proxy "${proxy.id}" needs one of its managementWriteRoles.`,
      'EDC_MANAGEMENT_WRITE_ROLE_MISSING',
    )
  }
}

/**
 * A push writes to the partner's system in this connector's name, so it needs an explicit opt-in per proxy,
 * also in auth mode `none`, and in auth mode `jwt` one of the proxy's `dataPushRoles`.
 */
function assertDataPushAllowed (proxy: EdcProxyConfig, principal: EdcBffPrincipal | undefined): void {
  if (!proxy.allowDataPush) {
    throw createHttpError(
      'EDC data push is disabled for this proxy',
      403,
      `Set allowDataPush to true for the EDC proxy "${proxy.id}" to send data to partner connectors.`,
      'EDC_DATA_PUSH_DISABLED',
    )
  }
  if (!isDataPushAllowed(proxy, principal)) {
    throw createHttpError(
      'EDC data push role missing',
      403,
      `Sending data to partner connectors through the EDC proxy "${proxy.id}" needs one of its dataPushRoles.`,
      'EDC_DATA_PUSH_ROLE_MISSING',
    )
  }
}

async function handleDiscoveryRequest (
  request: IncomingMessage,
  response: ServerResponse,
  proxy: EdcProxyConfig,
): Promise<void> {
  assertProxyConfigured(proxy)
  const body = await readJsonBody<EdcDiscoveryRequest>(request)
  const mode = body.mode ?? (body.counterPartyAddress ? 'dspversionparams' : 'connectors')

  if (mode === 'connectors') {
    const edcResponse = await forwardToEdc(
      proxy,
      'POST',
      '/v4alpha/connectordiscovery/connectors',
      buildConnectorDiscoveryRequestBody(body),
    )
    writeEdcResponse(response, proxy, edcResponse)
    return
  }

  if (mode === 'dspversionparams') {
    const edcResponse = await forwardToEdc(
      proxy,
      'POST',
      '/v4alpha/connectordiscovery/dspversionparams',
      buildDspVersionParamsRequestBody(proxy, body),
    )
    writeEdcResponse(response, proxy, edcResponse)
    return
  }

  throw createHttpError('Unsupported connector discovery mode', 400)
}

/** Requests the catalog of a partner. The DSP version lookup and the request stop when the client is gone (`clientGone`). */
async function handleCatalogRequest (
  request: IncomingMessage,
  response: ServerResponse,
  proxy: EdcProxyConfig,
  clientGone: AbortSignal,
): Promise<void> {
  assertProxyConfigured(proxy)
  const body = await readJsonBody<EdcCatalogRequest>(request)
  const { response: edcResponse } = await requestCatalog(
    proxy,
    body.counterPartyAddress,
    buildCatalogRequestBody(proxy, body),
    transferFetch({ signal: clientGone }),
  )
  writeEdcResponse(response, proxy, edcResponse)
}

async function handleQuerySpecRequest (
  request: IncomingMessage,
  response: ServerResponse,
  proxy: EdcProxyConfig,
  resource: EdcManagementResource,
  redactSecrets = false, // Secrets in the data addresses and private properties of assets, see `assetSecrets.ts`
): Promise<void> {
  assertProxyConfigured(proxy)
  const body = await readJsonBody<EdcQuerySpecRequest>(request)
  const edcResponse = await forwardToEdc(proxy, 'POST', `/v3/${resource}/request`, buildQuerySpecRequestBody(resource, body))
  writeEdcResponse(response, proxy, edcResponse, redactSecrets ? redactAssetSecrets : undefined)
}

/** Forwards the JSON body of a create (POST) or update (PUT) to the EDC Management API and answers with its response */
async function handleManagementWriteRequest (
  request: IncomingMessage,
  response: ServerResponse,
  proxy: EdcProxyConfig,
  path: string,
  method: 'POST' | 'PUT',
  prepareBody?: (body: Record<string, unknown>) => Promise<Record<string, unknown>>,
): Promise<void> {
  assertProxyConfigured(proxy)
  const body = await readJsonBody<Record<string, unknown>>(request)
  const edcResponse = await forwardToEdc(proxy, method, path, prepareBody ? await prepareBody(body) : body)
  writeEdcResponse(response, proxy, edcResponse)
}

/**
 * Answers with the status and body of the EDC Management API, e.g. 404 or 409, which the module explains.
 * A 401 or 403 of the EDC is refused, see `assertEdcAcceptedApiKey`.
 */
function writeEdcResponse (
  response: ServerResponse,
  proxy: EdcProxyConfig,
  edcResponse: EdcForwardResult,
  transformData: (data: unknown) => unknown = data => data,
): void {
  assertEdcAcceptedApiKey(proxy, edcResponse)
  writeJsonResponse(response, edcResponse.status, transformData(edcResponse.data))
}

/**
 * A 401 or 403 of the EDC refuses the BFF's Management API key, not the user. Passed on, the UI would ask the user
 * to sign in again, so it becomes a 502, as for the transfer routes.
 */
function assertEdcAcceptedApiKey (proxy: EdcProxyConfig, edcResponse: EdcForwardResult): void {
  if (edcResponse.status === 401 || edcResponse.status === 403) {
    throw createHttpError(
      `The EDC refused the Management API key (${edcResponse.status})`,
      502,
      `Check the API key of the EDC proxy "${proxy.id}" and the header it is sent in (CX_EDC_DEFAULT_API_KEY and CX_EDC_DEFAULT_API_KEY_HEADER, or apiKey and apiKeyHeader of the proxy).`,
      'EDC_MANAGEMENT_API_UNAUTHORIZED',
    )
  }
}

/** Puts the stored secrets of the asset back in place of the placeholders of the query response. */
async function restoreStoredAssetSecrets (
  proxy: EdcProxyConfig,
  asset: Record<string, unknown>,
  assetId: string,
): Promise<Record<string, unknown>> {
  if (!hasSecretPlaceholders(asset)) {
    return asset
  }

  assertIdAddressable(assetId, 'The stored secrets cannot be loaded, so enter them again instead of "<redacted>".')
  const storedAsset = await forwardToEdc(proxy, 'GET', `/v3/assets/${encodeURIComponent(assetId)}`)
  assertEdcAcceptedApiKey(proxy, storedAsset)
  return restoreAssetSecrets(asset, storedAsset.status === 200 ? storedAsset.data : undefined)
}

async function handleUpdateRequest (
  request: IncomingMessage,
  response: ServerResponse,
  proxy: EdcProxyConfig,
  action: string,
  resource: EdcManagementResource,
): Promise<void> {
  const resourceId = getResourceIdFromPath(action, resource)
  const { hasSecrets, updatesByPathId } = managementResources[resource]
  if (updatesByPathId) {
    assertIdAddressable(resourceId)
  }
  const path = updatesByPathId
    ? `/v3/${resource}/${encodeURIComponent(resourceId)}`
    : `/v3/${resource}`
  const prepareBody = async (body: Record<string, unknown>) => {
    assertBodyIdMatchesPath(body, resourceId)
    return hasSecrets ? restoreStoredAssetSecrets(proxy, body, resourceId) : body
  }
  await handleManagementWriteRequest(request, response, proxy, path, 'PUT', prepareBody)
}

/**
 * Reads the resource ID of a route such as `assets/<id>`, refusing a missing one with 400.
 * The ID is not trimmed: the EDC keeps spaces in IDs, so `%20a1` and `a1` name different resources.
 */
function getResourceIdFromPath (action: string, resource: EdcManagementResource): string {
  const resourceId = decodePathSegment(action.slice(resource.length + 1))
  if (resourceId === '') {
    throw createHttpError(`Missing EDC ${resource} ID`, 400)
  }
  return resourceId
}

/**
 * Decodes a part of the request path, refusing an invalid percent-encoding such as `abc%E0` with 400.
 */
function decodePathSegment (segment: string): string {
  try {
    return decodeURIComponent(segment)
  } catch {
    throw createHttpError('Invalid percent-encoding in the request path', 400, undefined, 'INVALID_PATH_ENCODING')
  }
}

/**
 * Jetty in the EDC refuses an encoded "/" (`%2F`) in the path ("Ambiguous URI path separator"),
 * so a resource whose ID contains "/" cannot be read, updated by path or deleted through the Management API.
 */
function assertIdAddressable (resourceId: string, consequence = 'The EDC does not accept it in the request path.'): void {
  if (resourceId.includes('/')) {
    throw createHttpError(
      'EDC resource ID contains "/"',
      400,
      `The ID "${resourceId}" contains "/". ${consequence}`,
      'EDC_ID_NOT_ADDRESSABLE',
    )
  }
}

/**
 * The EDC updates assets and contract definitions by the `@id` in the body, not by the ID in the path,
 * so both have to name the same resource.
 */
function assertBodyIdMatchesPath (body: Record<string, unknown>, pathId: string): void {
  const bodyId = body['@id']
  if (typeof bodyId !== 'string' || bodyId === '') {
    throw createHttpError(
      'Missing @id in the EDC resource',
      400,
      `The body has to contain "@id": "${pathId}".`,
      'EDC_ID_MISSING',
    )
  }
  if (bodyId !== pathId) {
    throw createHttpError(
      '@id differs from the ID in the path',
      400,
      `The body names "${bodyId}", the path "${pathId}". An update cannot change the ID.`,
      'EDC_ID_MISMATCH',
    )
  }
}

async function handleDeleteRequest (
  response: ServerResponse,
  proxy: EdcProxyConfig,
  action: string,
  resource: EdcManagementResource,
): Promise<void> {
  assertProxyConfigured(proxy)
  const resourceId = getResourceIdFromPath(action, resource)
  assertIdAddressable(resourceId)

  const edcResponse = await forwardToEdc(
    proxy,
    'DELETE',
    `/v3/${resource}/${encodeURIComponent(resourceId)}`,
  )
  writeEdcResponse(response, proxy, edcResponse)
}

/**
 * Runs a data transfer, e.g. fetching a Submodel, with the JSON body of a POST and answers with its data and EDC metadata.
 * The transfer stops when the client is gone (`clientGone`).
 */
async function handleTransferRequest<TBody> (
  request: IncomingMessage,
  response: ServerResponse,
  proxy: EdcProxyConfig,
  clientGone: AbortSignal,
  runEdcRequest: (proxy: EdcProxyConfig, body: TBody, options: EdcTransferOptions) => Promise<EdcTransferResult>,
  maxBytes = maxBodyBytes,
): Promise<void> {
  assertProxyConfigured(proxy)
  const body = await readJsonBody<TBody>(request, maxBytes)
  const result = await runEdcRequest(proxy, body, { signal: clientGone })
  writeJsonResponse(response, 200, {
    data: result.data,
    edc: result.metadata,
  })
}

function parseRoute (request: IncomingMessage): { proxyId: string, action: string } {
  const url = new URL(request.url ?? '', 'http://localhost')
  if (!url.pathname.startsWith(`${apiBasePath}/`)) {
    throw createHttpError('Route not found', 404)
  }

  const routeParts = url.pathname.slice(apiBasePath.length + 1).split('/').filter(Boolean)
  const proxyId = decodePathSegment(routeParts[0] ?? '')
  if (!proxyId) {
    throw createHttpError('Missing EDC proxy ID', 400)
  }

  return {
    proxyId,
    action: routeParts.slice(1).join('/'),
  }
}

function assertProxyConfigured (proxy: EdcProxyConfig): void {
  if (!proxy.managementUrl || !proxy.apiKey) {
    throw createHttpError('EDC proxy is not fully configured', 503)
  }
}

async function readJsonBody<T> (request: IncomingMessage, maxBytes = maxBodyBytes): Promise<T> {
  const chunks: Buffer[] = []
  let totalBytes = 0

  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    totalBytes += buffer.length
    if (totalBytes > maxBytes) {
      throw createHttpError('Request body is too large', 413)
    }
    chunks.push(buffer)
  }

  const body = Buffer.concat(chunks).toString('utf8').trim()
  if (body === '') {
    return {} as T
  }

  try {
    return JSON.parse(body) as T
  } catch {
    throw createHttpError('Invalid JSON request body', 400, undefined, 'INVALID_JSON')
  }
}

function handleError (response: ServerResponse, request: IncomingMessage, error: unknown): void {
  const status = getErrorStatus(error)
  const message = getErrorMessage(error)
  const details = (error as { details?: unknown }).details
  writeJsonResponse(response, status, {
    error: message,
    status,
    code: getErrorCode(error, message, status),
    ...(typeof details === 'string' && details !== '' ? { details } : {}),
    method: request.method ?? 'UNKNOWN',
    path: getRequestPath(request),
  })
}

function getErrorStatus (error: unknown): number {
  if ((error as Error).name === 'AbortError') {
    return 504
  }

  const status = (error as { status?: unknown }).status
  if (typeof status === 'number' && status >= 400 && status < 600) {
    return status
  }

  return 500
}

function getErrorMessage (error: unknown): string {
  if ((error as Error).name === 'AbortError') {
    return 'EDC request timed out'
  }

  return error instanceof Error ? error.message : String(error)
}

function getErrorCode (error: unknown, message: string, status: number): string {
  const explicitCode = (error as { code?: unknown }).code
  if (typeof explicitCode === 'string' && explicitCode.trim() !== '') {
    return explicitCode.trim()
  }

  if ((error as Error).name === 'AbortError') {
    return 'EDC_REQUEST_TIMEOUT'
  }

  const normalizedMessage = message
    .replace(/\([^)]*\)/g, '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')

  return normalizedMessage || `HTTP_${status}`
}

function getRequestPath (request: IncomingMessage): string {
  try {
    return new URL(request.url ?? '', 'http://localhost').pathname
  } catch {
    return request.url ?? ''
  }
}

function writeJsonResponse (response: ServerResponse, status: number, data: unknown): void {
  response.writeHead(status, {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
  })

  if (status === 204) {
    response.end()
    return
  }

  response.end(JSON.stringify(data))
}

function handleStartupError (error: Error, port: number): void {
  const nodeError = error as NodeJS.ErrnoException
  if (nodeError.code === 'EADDRINUSE') {
    console.error(
      `Catena-X EDC BFF could not start because port ${port} is already in use. `
      + `Stop the process using that port or set CX_EDC_BFF_PORT to another port.`,
    )
  } else {
    console.error(error.message)
  }

  process.exitCode = 1
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    startEdcBffServer()
  } catch (error) {
    const startupError = error instanceof Error ? error : createAuthError(String(error), 500)
    console.error(startupError.message)
    process.exitCode = 1
  }
}
