// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type {
  EdcBffAuthConfig,
  EdcBffAuthMode,
  EdcBffPrincipal,
  EdcBffRuntimeConfig,
  EdcProxyConfig,
  RedactedEdcProxyConfig,
} from './types.js'
import { readFileSync } from 'node:fs'
import { hasAnyRole } from './auth.js'

type Env = NodeJS.ProcessEnv
type FileReader = (path: string, encoding: BufferEncoding) => string

interface RawProxyConfig {
  id?: unknown
  managementUrl?: unknown
  apiKey?: unknown
  apiKeyHeader?: unknown
  participantId?: unknown
  dspEndpoint?: unknown
  dataPlaneProxyUrl?: unknown
  allowedCounterPartyAddresses?: unknown
  allowedDataPlaneAddresses?: unknown
  allowInsecureCounterPartyAddresses?: unknown
  readRoles?: unknown
  allowManagementWrites?: unknown
  managementWriteRoles?: unknown
  allowDataPush?: unknown
  dataPushRoles?: unknown
  requestTimeoutMs?: unknown
  edrPollingAttempts?: unknown
  edrPollingIntervalMs?: unknown
}

// What each key of a proxy in the JSON config may hold. A key the BFF doesn't know, or a value of another type,
// stops the start: a typo like `readrole` would otherwise leave the proxy open to every user
const proxyKeyTypes = {
  id: 'string',
  managementUrl: 'string',
  apiKey: 'string',
  apiKeyHeader: 'string',
  participantId: 'string',
  dspEndpoint: 'string',
  dataPlaneProxyUrl: 'string',
  allowedCounterPartyAddresses: 'stringList',
  allowedDataPlaneAddresses: 'stringList',
  allowInsecureCounterPartyAddresses: 'boolean',
  readRoles: 'stringList',
  allowManagementWrites: 'boolean',
  managementWriteRoles: 'stringList',
  allowDataPush: 'boolean',
  dataPushRoles: 'stringList',
  requestTimeoutMs: 'integer',
  edrPollingAttempts: 'integer',
  edrPollingIntervalMs: 'integer',
} as const satisfies Record<keyof RawProxyConfig, string>

const proxyValueTypeTexts: Record<(typeof proxyKeyTypes)[keyof typeof proxyKeyTypes], string> = {
  string: 'a string',
  stringList: 'a string or a list of strings',
  boolean: 'true or false',
  integer: 'an integer',
}

interface RawProxyConfigDocument {
  proxies?: Record<string, RawProxyConfig> | RawProxyConfig[]
}

const defaultProxyId = 'default'
const defaultApiKeyHeader = 'X-Api-Key'
const defaultRequestTimeoutMs = 30_000
const maxRequestTimeoutMs = 120_000
const defaultEdrPollingAttempts = 30
const defaultEdrPollingIntervalMs = 2000
const maxEdrPollingAttempts = 120
const maxEdrPollingIntervalMs = 30_000
const unsetIntegerValues = new Set<unknown>([undefined, null, ''])

export function loadRuntimeConfig (
  env: Env = process.env,
  readFile: FileReader = readFileSync,
): EdcBffRuntimeConfig {
  const auth = loadAuthConfig(env)
  const proxies = loadProxyConfigMap(env, readFile)
  assertWriteRolesConfigured(auth, proxies)

  return {
    port: parseInteger(env.CX_EDC_BFF_PORT, 3001, 1, 65_535),
    auth,
    proxies,
  }
}

export function loadAuthConfig (env: Env = process.env): EdcBffAuthConfig {
  const mode = normalizeAuthMode(env.CX_EDC_BFF_AUTH_MODE)
  const audience = trimToUndefined(env.CX_EDC_BFF_AUTH_AUDIENCE)
  const auth: EdcBffAuthConfig = {
    mode,
    issuer: trimToUndefined(env.CX_EDC_BFF_AUTH_ISSUER),
    audience,
    // The client whose roles count, by default the audience the tokens are issued for
    clientId: trimToUndefined(env.CX_EDC_BFF_AUTH_CLIENT_ID) ?? audience,
    jwksUrl: trimToUndefined(env.CX_EDC_BFF_AUTH_JWKS_URL),
    requiredRoles: splitCsv(env.CX_EDC_BFF_REQUIRED_ROLES),
  }

  if (mode === 'jwt' && !auth.jwksUrl) {
    throw new Error('CX_EDC_BFF_AUTH_JWKS_URL is required when CX_EDC_BFF_AUTH_MODE=jwt')
  }

  return auth
}

/**
 * In auth mode `jwt`, a write flag without roles would let every user with a valid token write through the proxy,
 * and the proxy ID comes from the browser. So the BFF doesn't start with such a proxy.
 */
function assertWriteRolesConfigured (auth: EdcBffAuthConfig, proxies: Map<string, EdcProxyConfig>): void {
  if (auth.mode !== 'jwt') {
    return
  }

  for (const proxy of proxies.values()) {
    if (proxy.allowManagementWrites && proxy.managementWriteRoles.length === 0) {
      throw new Error(`EDC proxy "${proxy.id}" sets allowManagementWrites without managementWriteRoles, which CX_EDC_BFF_AUTH_MODE=jwt requires`)
    }
    if (proxy.allowDataPush && proxy.dataPushRoles.length === 0) {
      throw new Error(`EDC proxy "${proxy.id}" sets allowDataPush without dataPushRoles, which CX_EDC_BFF_AUTH_MODE=jwt requires`)
    }
  }
}

/**
 * Warnings about a configuration the BFF starts with, but that doesn't work or isn't safe as intended.
 * A proxy without a data plane allowlist starts, but every DTR, Submodel and data transfer fails with
 * `502 DATA_PLANE_ADDRESS_NOT_ALLOWED`, e.g. after an upgrade from a version without the allowlist.
 * A write flag in auth mode `none` allows that write to every client that reaches the BFF. Local development
 * uses it on purpose, so it is no startup error.
 */
export function getConfigWarnings (config: EdcBffRuntimeConfig): string[] {
  return [...config.proxies.values()].flatMap(proxy => [
    ...(proxy.allowedDataPlaneAddresses.length === 0
      ? [`EDC proxy "${proxy.id}" has no data plane allowlist, so all its DTR, Submodel and data transfer requests `
        + 'fail with 502 DATA_PLANE_ADDRESS_NOT_ALLOWED. '
        + 'Set CX_EDC_ALLOWED_DATA_PLANE_ADDRESSES or allowedDataPlaneAddresses of the proxy.']
      : []),
    ...(config.auth.mode === 'none' ? writeFlagsOf(proxy) : []).map(({ flag, write }) =>
      `EDC proxy "${proxy.id}" sets ${flag} with CX_EDC_BFF_AUTH_MODE=none, so every client that reaches the BFF `
      + `may ${write}. Use CX_EDC_BFF_AUTH_MODE=jwt with roles, or set ${flag} to false.`,
    ),
  ])
}

function writeFlagsOf (proxy: EdcProxyConfig): Array<{ flag: string, write: string }> {
  return [
    ...(proxy.allowManagementWrites ? [{ flag: 'allowManagementWrites', write: 'create, update and delete assets, policies and contracts' }] : []),
    ...(proxy.allowDataPush ? [{ flag: 'allowDataPush', write: 'send data to partner connectors' }] : []),
  ]
}

export function loadProxyConfigMap (
  env: Env = process.env,
  readFile: FileReader = readFileSync,
): Map<string, EdcProxyConfig> {
  const rawProxies = new Map<string, RawProxyConfig>()

  for (const [id, rawProxy] of readConfiguredProxyEntries(env, readFile)) {
    assertKnownProxyKeys(id, rawProxy)
    rawProxies.set(id, rawProxy)
  }

  // The CX_EDC_DEFAULT_* variables override the default proxy of the JSON config, or create it with a Management URL or API key
  const shorthandProxy = readShorthandProxyConfig(env)
  const configuredDefaultProxy = rawProxies.get(defaultProxyId)
  if (configuredDefaultProxy || shorthandProxy.managementUrl || shorthandProxy.apiKey) {
    rawProxies.set(defaultProxyId, {
      ...configuredDefaultProxy,
      ...shorthandProxy,
    })
  }

  const proxies = new Map<string, EdcProxyConfig>()
  for (const [id, rawProxy] of rawProxies) {
    // Also the values of the CX_EDC_DEFAULT_* variables, e.g. `yes` for a flag
    assertValidProxyValues(id, rawProxy)
    const normalizedProxy = normalizeProxyConfig(id, rawProxy, env)
    if (normalizedProxy) {
      proxies.set(normalizedProxy.id, normalizedProxy)
    }
  }

  return proxies
}

/**
 * The status of a proxy without secrets. `managementWritesAllowed` and `dataPushAllowed` are those of the user
 * who asks, so the UI offers writes only to users who may write. `principal` is undefined in auth mode `none`.
 */
export function redactProxyConfig (
  proxy: EdcProxyConfig | undefined,
  id: string,
  principal: EdcBffPrincipal | undefined,
): RedactedEdcProxyConfig {
  return {
    id,
    configured: Boolean(proxy?.managementUrl && proxy.apiKey),
    managementUrlConfigured: Boolean(proxy?.managementUrl),
    apiKeyConfigured: Boolean(proxy?.apiKey),
    participantId: proxy?.participantId,
    dspEndpointConfigured: Boolean(proxy?.dspEndpoint),
    dataPlaneProxyUrlConfigured: Boolean(proxy?.dataPlaneProxyUrl),
    allowedCounterPartyAddressCount: proxy?.allowedCounterPartyAddresses.length ?? 0,
    allowedDataPlaneAddressCount: proxy?.allowedDataPlaneAddresses.length ?? 0,
    allowInsecureCounterPartyAddresses: proxy?.allowInsecureCounterPartyAddresses ?? false,
    managementWritesAllowed: isManagementWriteAllowed(proxy, principal),
    dataPushAllowed: isDataPushAllowed(proxy, principal),
  }
}

/** Whether the user may use the proxy at all. Without `readRoles`, every user who passes the token checks may. */
export function isProxyReadAllowed (proxy: EdcProxyConfig, principal: EdcBffPrincipal | undefined): boolean {
  return proxy.readRoles.length === 0 || hasAnyRole(principal, proxy.readRoles)
}

export function isManagementWriteAllowed (proxy: EdcProxyConfig | undefined, principal: EdcBffPrincipal | undefined): boolean {
  return Boolean(proxy?.allowManagementWrites) && hasAnyRole(principal, proxy?.managementWriteRoles ?? [])
}

export function isDataPushAllowed (proxy: EdcProxyConfig | undefined, principal: EdcBffPrincipal | undefined): boolean {
  return Boolean(proxy?.allowDataPush) && hasAnyRole(principal, proxy?.dataPushRoles ?? [])
}

export function isCounterPartyAddressAllowed (proxy: EdcProxyConfig, address: string): boolean {
  return isAddressAllowed(address, proxy.allowedCounterPartyAddresses, proxy.allowInsecureCounterPartyAddresses)
}

/**
 * Whether the BFF may call the data plane endpoint of an EDR. The provider chooses this endpoint,
 * so it needs an allowlist of its own: the DSP allowlist doesn't cover it.
 */
export function isDataPlaneAddressAllowed (proxy: EdcProxyConfig, address: string): boolean {
  return isAddressAllowed(address, proxy.allowedDataPlaneAddresses, proxy.allowInsecureCounterPartyAddresses)
}

function isAddressAllowed (address: string, allowedAddresses: string[], allowInsecure: boolean): boolean {
  const normalizedAddress = normalizeUrl(address)
  if (!normalizedAddress) {
    return false
  }

  if (normalizedAddress.protocol !== 'https:' && !(allowInsecure && normalizedAddress.protocol === 'http:')) {
    return false
  }

  if (allowedAddresses.includes('*')) {
    return true
  }

  return allowedAddresses.some(allowedAddress => {
    const normalizedAllowedAddress = normalizeUrl(allowedAddress)
    if (!normalizedAllowedAddress) {
      return false
    }

    return matchesAllowedAddress(normalizedAddress, normalizedAllowedAddress)
  })
}

export function joinManagementUrl (proxy: EdcProxyConfig, path: string): string {
  const baseUrl = proxy.managementUrl.replace(/\/+$/, '')
  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  return `${baseUrl}${normalizedPath}`
}

function readConfiguredProxyEntries (env: Env, readFile: FileReader): Array<[string, RawProxyConfig]> {
  const jsonSources: string[] = []
  const configFile = trimToUndefined(env.CX_EDC_PROXY_CONFIG_FILE)

  if (configFile) {
    jsonSources.push(readFile(configFile, 'utf8'))
  }

  const inlineConfig = trimToUndefined(env.CX_EDC_PROXY_CONFIG_JSON)
  if (inlineConfig) {
    jsonSources.push(inlineConfig)
  }

  return jsonSources.flatMap(source => normalizeProxyDocument(JSON.parse(source)))
}

function normalizeProxyDocument (document: unknown): Array<[string, RawProxyConfig]> {
  const proxyDocument = document as RawProxyConfigDocument | Record<string, RawProxyConfig>
  const proxies = Object.hasOwn(proxyDocument, 'proxies')
    ? proxyDocument.proxies
    : proxyDocument

  if (Array.isArray(proxies)) {
    return proxies
      .map(rawProxy => [String(rawProxy.id ?? '').trim(), rawProxy] as [string, RawProxyConfig])
      .filter(([id]) => id !== '')
  }

  if (!proxies || typeof proxies !== 'object') {
    return []
  }

  return Object.entries(proxies as Record<string, RawProxyConfig>)
}

function assertKnownProxyKeys (id: string, rawProxy: unknown): asserts rawProxy is RawProxyConfig {
  if (!rawProxy || typeof rawProxy !== 'object' || Array.isArray(rawProxy)) {
    throw new Error(`EDC proxy "${id}" must be a JSON object`)
  }

  const unknownKey = Object.keys(rawProxy).find(key => !Object.hasOwn(proxyKeyTypes, key))
  if (unknownKey !== undefined) {
    throw new Error(`EDC proxy "${id}" has the unknown key "${unknownKey}". Known keys: ${Object.keys(proxyKeyTypes).join(', ')}`)
  }
}

function assertValidProxyValues (id: string, rawProxy: RawProxyConfig): void {
  for (const [key, type] of Object.entries(proxyKeyTypes)) {
    const value = rawProxy[key as keyof RawProxyConfig]
    if (value !== undefined && !hasProxyValueType(value, type)) {
      throw new Error(`EDC proxy "${id}" sets ${key} to ${JSON.stringify(value)}, but it must be ${proxyValueTypeTexts[type]}`)
    }
  }
}

// Strings are accepted for every type, as the CX_EDC_DEFAULT_* variables set the values of the default proxy
function hasProxyValueType (value: unknown, type: (typeof proxyKeyTypes)[keyof typeof proxyKeyTypes]): boolean {
  switch (type) {
    case 'string': {
      return typeof value === 'string'
    }
    case 'stringList': {
      return typeof value === 'string' || (Array.isArray(value) && value.every(item => typeof item === 'string'))
    }
    case 'boolean': {
      return typeof value === 'boolean' || (typeof value === 'string' && /^(?:true|false)$/i.test(value.trim()))
    }
    case 'integer': {
      return unsetIntegerValues.has(value)
        || Number.isInteger(value)
        || (typeof value === 'string' && /^-?\d+$/.test(value.trim()))
    }
  }
}

// Only the variables that are set: an unset or blank one, e.g. from `${VAR:-}` in Docker Compose, keeps the value of the JSON config
function readShorthandProxyConfig (env: Env): RawProxyConfig {
  const shorthandProxy: RawProxyConfig = {
    managementUrl: env.CX_EDC_DEFAULT_MANAGEMENT_URL,
    apiKey: env.CX_EDC_DEFAULT_API_KEY,
    apiKeyHeader: env.CX_EDC_DEFAULT_API_KEY_HEADER,
    participantId: env.CX_EDC_DEFAULT_PARTICIPANT_ID,
    dspEndpoint: env.CX_EDC_DEFAULT_DSP_ENDPOINT,
    dataPlaneProxyUrl: env.CX_EDC_DEFAULT_DATA_PLANE_PROXY_URL,
    readRoles: env.CX_EDC_DEFAULT_READ_ROLES,
    allowManagementWrites: env.CX_EDC_DEFAULT_ALLOW_MANAGEMENT_WRITES,
    managementWriteRoles: env.CX_EDC_DEFAULT_MANAGEMENT_WRITE_ROLES,
    allowDataPush: env.CX_EDC_DEFAULT_ALLOW_DATA_PUSH,
    dataPushRoles: env.CX_EDC_DEFAULT_DATA_PUSH_ROLES,
  }

  return Object.fromEntries(Object.entries(shorthandProxy).filter(([, value]) => trimToUndefined(value) !== undefined))
}

function normalizeProxyConfig (
  id: string,
  rawProxy: RawProxyConfig,
  env: Env,
): EdcProxyConfig | undefined {
  const proxyId = String(rawProxy.id ?? id).trim()
  if (proxyId === '') {
    return undefined
  }

  return {
    id: proxyId,
    managementUrl: trimToUndefined(rawProxy.managementUrl) ?? '',
    apiKey: trimToUndefined(rawProxy.apiKey) ?? '',
    apiKeyHeader: trimToUndefined(rawProxy.apiKeyHeader) ?? defaultApiKeyHeader,
    participantId: trimToUndefined(rawProxy.participantId),
    dspEndpoint: trimToUndefined(rawProxy.dspEndpoint),
    dataPlaneProxyUrl: trimToUndefined(rawProxy.dataPlaneProxyUrl),
    allowedCounterPartyAddresses: uniqueValues([
      ...splitCsv(env.CX_EDC_ALLOWED_COUNTER_PARTY_ADDRESSES),
      ...normalizeStringList(rawProxy.allowedCounterPartyAddresses),
    ]),
    // No fallback to the DSP allowlist: data planes usually run on other hosts or paths than the DSP endpoint
    allowedDataPlaneAddresses: uniqueValues([
      ...splitCsv(env.CX_EDC_ALLOWED_DATA_PLANE_ADDRESSES),
      ...normalizeStringList(rawProxy.allowedDataPlaneAddresses),
    ]),
    allowInsecureCounterPartyAddresses:
      parseBoolean(rawProxy.allowInsecureCounterPartyAddresses)
      || parseBoolean(env.CX_EDC_ALLOW_INSECURE_COUNTER_PARTY_ADDRESSES),
    // A list in the JSON config, comma-separated in a variable
    readRoles: uniqueValues(normalizeStringList(rawProxy.readRoles)),
    // Creating, updating and deleting assets, policies and contracts is opt-in per proxy, in every auth mode
    allowManagementWrites: parseBoolean(rawProxy.allowManagementWrites),
    // A list in the JSON config, comma-separated in a variable
    managementWriteRoles: uniqueValues(normalizeStringList(rawProxy.managementWriteRoles)),
    // Sending data to a partner's data plane is opt-in per proxy as well: it writes to the partner's system in this connector's name
    allowDataPush: parseBoolean(rawProxy.allowDataPush),
    dataPushRoles: uniqueValues(normalizeStringList(rawProxy.dataPushRoles)),
    requestTimeoutMs: parseInteger(
      rawProxy.requestTimeoutMs ?? env.CX_EDC_REQUEST_TIMEOUT_MS,
      defaultRequestTimeoutMs,
      1000,
      maxRequestTimeoutMs,
    ),
    edrPollingAttempts: parseInteger(
      rawProxy.edrPollingAttempts ?? env.CX_EDC_EDR_POLLING_ATTEMPTS,
      defaultEdrPollingAttempts,
      1,
      maxEdrPollingAttempts,
    ),
    edrPollingIntervalMs: parseInteger(
      rawProxy.edrPollingIntervalMs ?? env.CX_EDC_EDR_POLLING_INTERVAL_MS,
      defaultEdrPollingIntervalMs,
      250,
      maxEdrPollingIntervalMs,
    ),
  }
}

function normalizeAuthMode (value: unknown): EdcBffAuthMode {
  const mode = String(value ?? 'jwt').trim().toLowerCase()
  if (mode === 'none' || mode === 'jwt') {
    return mode
  }
  throw new Error('CX_EDC_BFF_AUTH_MODE must be "jwt" or "none"')
}

function normalizeUrl (value: string): URL | null {
  try {
    return new URL(value)
  } catch {
    return null
  }
}

function matchesAllowedAddress (address: URL, allowedAddress: URL): boolean {
  if (address.origin !== allowedAddress.origin) {
    return false
  }

  const allowedPath = allowedAddress.pathname.replace(/\/+$/, '')
  const addressPath = address.pathname.replace(/\/+$/, '')
  return addressPath === allowedPath || addressPath.startsWith(`${allowedPath}/`)
}

function parseInteger (value: unknown, fallback: number, min: number, max: number): number {
  const normalizedValue = typeof value === 'string' ? value.trim() : value
  if (unsetIntegerValues.has(normalizedValue)) {
    return fallback
  }

  const parsed = Number(normalizedValue)
  if (!Number.isInteger(parsed)) {
    return fallback
  }
  return Math.min(max, Math.max(min, parsed))
}

function parseBoolean (value: unknown): boolean {
  return String(value ?? '').trim().toLowerCase() === 'true'
}

function splitCsv (value: unknown): string[] {
  return normalizeStringList(String(value ?? '').split(','))
}

function normalizeStringList (value: unknown): string[] {
  if (typeof value === 'string') {
    return value.split(',').map(item => item.trim()).filter(item => item !== '')
  }

  if (!Array.isArray(value)) {
    return []
  }

  return value.map(item => String(item).trim()).filter(item => item !== '')
}

function uniqueValues (values: string[]): string[] {
  return Array.from(new Set(values))
}

function trimToUndefined (value: unknown): string | undefined {
  const trimmed = String(value ?? '').trim()
  return trimmed === '' ? undefined : trimmed
}
