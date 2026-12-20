// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { EdcBffAuthConfig, EdcBffPrincipal } from './types.js'
import type { IncomingMessage } from 'node:http'

interface JsonWebKeySet {
  keys: KeyedJsonWebKey[]
}

type KeyedJsonWebKey = JsonWebKey & { kid?: string }

interface JwtHeader {
  alg?: string
  kid?: string
}

interface JwtPayload {
  aud?: string | string[]
  exp?: number
  iss?: string
  nbf?: number
  // Role claims are only read as lists of strings, whatever the token holds
  realm_access?: { roles?: unknown }
  resource_access?: Record<string, { roles?: unknown } | undefined>
  roles?: unknown
}

// The JWKS is fetched at most this often, as tokens with random key IDs could flood the identity provider
const JWKS_REFRESH_INTERVAL_MS = 30_000
// Shorter than the refresh interval, so that an identity provider that doesn't answer holds at most one fetch
const JWKS_FETCH_TIMEOUT_MS = 10_000
// The cached JWKS is fetched again after this age, so that a key the identity provider removed is no longer accepted
const JWKS_MAX_AGE_MS = 600_000

const jwksCache = new Map<string, JsonWebKeySet>()
const lastJwksFetch = new Map<string, { at: number, jwks: Promise<JsonWebKeySet> }>()

/** Checks the bearer token and returns the user's roles, for the checks per proxy. Auth mode `none` returns no principal. */
export async function authorizeRequest (
  request: IncomingMessage,
  authConfig: EdcBffAuthConfig,
  fetchFn: typeof fetch = fetch,
): Promise<EdcBffPrincipal | undefined> {
  if (authConfig.mode === 'none') {
    return undefined
  }

  const token = getBearerToken(request.headers.authorization)
  if (!token) {
    throw createAuthError('Missing bearer token', 401)
  }

  const payload = await validateJwt(token, authConfig, fetchFn)
  return { roles: collectRoles(payload, authConfig.clientId) }
}

/**
 * Whether the user has one of the roles. Without a principal (auth mode `none`) there are no roles to check.
 * An empty role list allows no user: a proxy in auth mode `jwt` needs its roles configured.
 */
export function hasAnyRole (principal: EdcBffPrincipal | undefined, roles: string[]): boolean {
  if (!principal) {
    return true
  }
  return roles.some(role => principal.roles.has(role))
}

export async function validateJwt (
  token: string,
  authConfig: EdcBffAuthConfig,
  fetchFn: typeof fetch = fetch,
): Promise<JwtPayload> {
  const [encodedHeader, encodedPayload, encodedSignature] = token.split('.')
  if (!encodedHeader || !encodedPayload || !encodedSignature) {
    throw createAuthError('Invalid JWT format', 401)
  }

  const header = decodeBase64UrlJson<JwtHeader>(encodedHeader)
  const payload = decodeBase64UrlJson<JwtPayload>(encodedPayload)

  if (header.alg !== 'RS256' || !header.kid) {
    throw createAuthError('Unsupported JWT header', 401)
  }

  await verifyJwtSignature(token, header, authConfig, fetchFn)
  validateJwtClaims(payload, authConfig)

  return payload
}

export function createAuthError (message: string, status = 401): Error & { status: number } {
  const error = new Error(message) as Error & { status: number }
  error.status = status
  return error
}

function getBearerToken (authorizationHeader: string | undefined): string {
  if (!authorizationHeader?.toLowerCase().startsWith('bearer ')) {
    return ''
  }

  return authorizationHeader.slice('bearer '.length).trim()
}

async function verifyJwtSignature (
  token: string,
  header: JwtHeader,
  authConfig: EdcBffAuthConfig,
  fetchFn: typeof fetch,
): Promise<void> {
  if (!authConfig.jwksUrl) {
    throw createAuthError('JWKS URL is not configured', 500)
  }

  const [encodedHeader, encodedPayload, encodedSignature] = token.split('.')
  const jwks = await getJwks(authConfig.jwksUrl, fetchFn)
  let jwk = jwks.keys.find(key => key.kid === header.kid)
  if (!jwk) {
    const refreshedJwks = await getJwks(authConfig.jwksUrl, fetchFn, true)
    jwk = refreshedJwks.keys.find(key => key.kid === header.kid)
  }
  if (!jwk) {
    throw createAuthError('JWT signing key not found', 401)
  }

  const key = await crypto.subtle.importKey(
    'jwk',
    jwk,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify'],
  )

  const verified = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    key,
    base64UrlToArrayBuffer(encodedSignature),
    new TextEncoder().encode(`${encodedHeader}.${encodedPayload}`),
  )

  if (!verified) {
    throw createAuthError('Invalid JWT signature', 401)
  }
}

async function getJwks (jwksUrl: string, fetchFn: typeof fetch, forceRefresh = false): Promise<JsonWebKeySet> {
  // performance.now() measures the age, as it doesn't jump when the clock is set
  const cached = jwksCache.get(jwksUrl)
  let lastFetch = lastJwksFetch.get(jwksUrl)
  const age = lastFetch ? performance.now() - lastFetch.at : Infinity
  const useCached = cached && !forceRefresh
  if (!lastFetch || age >= (useCached ? JWKS_MAX_AGE_MS : JWKS_REFRESH_INTERVAL_MS)) {
    const jwks = fetchJwks(jwksUrl, fetchFn)
    // A refresh that no request waits for fails silently otherwise, and the cached keys hide it until the next key rotation.
    // The error itself is logged, so that Node shows its cause, e.g. ECONNREFUSED behind "fetch failed".
    jwks.then(
      result => jwksCache.set(jwksUrl, result),
      error => console.warn(`JWKS refresh from ${jwksUrl} failed:`, error),
    )
    lastFetch = { at: performance.now(), jwks }
    lastJwksFetch.set(jwksUrl, lastFetch)
  }

  // A token with a cached key doesn't wait for the fetch, so an identity provider that doesn't answer holds no request.
  // A key it removed is refused once the fetch is done.
  if (useCached) {
    return cached
  }

  // Within the interval, wait for the last fetch, which may still be in flight. If it failed, keep the cached keys,
  // or answer with its error.
  return cached ? lastFetch.jwks.catch(() => cached) : lastFetch.jwks
}

async function fetchJwks (jwksUrl: string, fetchFn: typeof fetch): Promise<JsonWebKeySet> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), JWKS_FETCH_TIMEOUT_MS)
  try {
    const response = await fetchFn(jwksUrl, { signal: controller.signal })
    if (!response.ok) {
      // The timeout is cleared below, so only cancelling the unread body closes the connection
      await response.body?.cancel()
      throw createAuthError(`Could not fetch JWKS: ${response.status}`, 500)
    }

    // Anything but a list of keys, e.g. an error object with status 200, fails the fetch, so that the cached keys stay in use.
    // A key needs a string kty (RFC 7517, section 4.1), which also rules out entries such as null, [] or {}.
    const jwks = await response.json().catch(() => undefined) as JsonWebKeySet | undefined
    if (!Array.isArray(jwks?.keys) || !jwks.keys.every(key => typeof key?.kty === 'string')) {
      throw createAuthError('Could not parse JWKS', 500)
    }
    return jwks
  } catch (error) {
    throw controller.signal.aborted ? createAuthError('Could not fetch JWKS: timeout', 500) : error
  } finally {
    clearTimeout(timeout)
  }
}

function validateJwtClaims (payload: JwtPayload, authConfig: EdcBffAuthConfig): void {
  const now = Math.floor(Date.now() / 1000)
  if (typeof payload.exp !== 'number') {
    throw createAuthError('JWT expiration missing', 401)
  }

  if (payload.exp <= now) {
    throw createAuthError('JWT expired', 401)
  }

  if (payload.nbf !== undefined && payload.nbf > now) {
    throw createAuthError('JWT not active yet', 401)
  }

  // The UI answers a 401 with a sign-in, so the log names the claim: a wrong setting of the BFF is the likely cause
  if (authConfig.issuer && payload.iss !== authConfig.issuer) {
    console.warn(`JWT issuer mismatch: expected ${authConfig.issuer}, got ${JSON.stringify(payload.iss)}`)
    throw createAuthError('JWT issuer mismatch', 401)
  }

  if (authConfig.audience && !hasAudience(payload.aud, authConfig.audience)) {
    console.warn(`JWT audience mismatch: expected ${authConfig.audience}, got ${JSON.stringify(payload.aud)}`)
    throw createAuthError('JWT audience mismatch', 401)
  }

  if (authConfig.requiredRoles.length > 0 && !hasRequiredRole(payload, authConfig)) {
    throw createAuthError('JWT role missing', 403)
  }
}

function hasAudience (audienceClaim: string | string[] | undefined, expectedAudience: string): boolean {
  if (Array.isArray(audienceClaim)) {
    return audienceClaim.includes(expectedAudience)
  }
  return audienceClaim === expectedAudience
}

function hasRequiredRole (payload: JwtPayload, authConfig: EdcBffAuthConfig): boolean {
  const roles = collectRoles(payload, authConfig.clientId)
  return authConfig.requiredRoles.some(role => roles.has(role))
}

/**
 * The roles that only the identity provider assigns: `roles`, the realm roles and the roles of the client the BFF belongs to.
 * Roles of other clients and the `scope` don't count: other clients' roles are managed for other applications,
 * and users can request optional scopes themselves.
 */
function collectRoles (payload: JwtPayload, clientId: string | undefined): Set<string> {
  return new Set<string>([
    ...stringsOf(payload.roles),
    ...stringsOf(payload.realm_access?.roles),
    ...(clientId ? stringsOf(payload.resource_access?.[clientId]?.roles) : []),
  ])
}

// A claim that isn't a list gives no roles, instead of failing the request
function stringsOf (value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
}

function decodeBase64UrlJson<T> (value: string): T {
  try {
    return JSON.parse(new TextDecoder().decode(base64UrlToArrayBuffer(value))) as T
  } catch {
    throw createAuthError('Invalid JWT format', 401)
  }
}

function base64UrlToArrayBuffer (value: string): ArrayBuffer {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/')
  const paddedBase64 = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')
  const buffer = Buffer.from(paddedBase64, 'base64')
  return buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer
}
