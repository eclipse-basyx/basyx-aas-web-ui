// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { EdcBffAuthConfig } from '../../../server/edc-bff/types'
import type { IncomingMessage } from 'node:http'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { authorizeRequest, hasAnyRole, validateJwt } from '../../../server/edc-bff/auth'
import { createJwt, createTestKeyPair } from '../../helpers/jwt'

describe('EDC BFF auth', () => {
  // Fake only the clocks and timeouts, so that tests can move past the JWKS refresh interval and fetch timeout
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'performance', 'setTimeout', 'clearTimeout'] })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('refreshes JWKS when a token references a new signing key ID, also for concurrent requests', async () => {
    const authConfig: EdcBffAuthConfig = {
      mode: 'jwt',
      jwksUrl: 'https://issuer.example.test/jwks-rotation',
      issuer: 'https://issuer.example.test',
      audience: 'basyx-aas-web-ui',
      requiredRoles: [],
    }
    const firstKey = await createTestKeyPair('kid-1')
    const secondKey = await createTestKeyPair('kid-2')
    const claims = { iss: authConfig.issuer, aud: authConfig.audience }
    const firstToken = await createJwt(firstKey, claims)
    const secondToken = await createJwt(secondKey, claims)
    const fetchMock = vi.fn(async () => Response.json({
      keys: fetchMock.mock.calls.length === 1
        ? [firstKey.jwk]
        : [firstKey.jwk, secondKey.jwk],
    }))

    await validateJwt(firstToken, authConfig, fetchMock as typeof fetch)
    vi.advanceTimersByTime(30_000)
    // The second request waits for the refetch the first one started, instead of using the old keys
    await Promise.all([secondToken, secondToken].map(token => validateJwt(token, authConfig, fetchMock as typeof fetch)))

    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('fetches the JWKS at most every 30 seconds, also for unknown signing key IDs', async () => {
    const authConfig: EdcBffAuthConfig = {
      mode: 'jwt',
      jwksUrl: 'https://issuer.example.test/jwks-unknown-kid',
      requiredRoles: [],
    }
    const knownKey = await createTestKeyPair('kid-1')
    const knownToken = await createJwt(knownKey, {})
    const unknownToken = await createJwt(await createTestKeyPair('kid-unknown'), {})
    const fetchMock = vi.fn(async () => Response.json({ keys: [knownKey.jwk] }))

    // Concurrent requests share the first fetch
    await Promise.all([knownToken, knownToken].map(token => validateJwt(token, authConfig, fetchMock as typeof fetch)))
    for (let i = 0; i < 3; i++) {
      await expect(validateJwt(unknownToken, authConfig, fetchMock as typeof fetch))
        .rejects
        .toMatchObject({ status: 401, message: 'JWT signing key not found' })
    }
    expect(fetchMock).toHaveBeenCalledTimes(1)

    // Setting the clock back doesn't delay the next fetch
    vi.setSystemTime(Date.now() - 3_600_000)
    vi.advanceTimersByTime(30_000)
    await expect(validateJwt(unknownToken, authConfig, fetchMock as typeof fetch)).rejects.toThrow()
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('fetches the JWKS again only after 30 seconds when fetching it failed', async () => {
    const authConfig: EdcBffAuthConfig = {
      mode: 'jwt',
      jwksUrl: 'https://issuer.example.test/jwks-unavailable',
      requiredRoles: [],
    }
    const signingKey = await createTestKeyPair('kid-1')
    const token = await createJwt(signingKey, {})
    const fetchMock = vi.fn(async () => fetchMock.mock.calls.length <= 1
      ? new Response('Service Unavailable', { status: 503 })
      : Response.json({ keys: [signingKey.jwk] }))

    for (let i = 0; i < 2; i++) {
      await expect(validateJwt(token, authConfig, fetchMock as typeof fetch))
        .rejects
        .toMatchObject({ status: 500, message: 'Could not fetch JWKS: 503' })
    }
    expect(fetchMock).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(30_000)
    await validateJwt(token, authConfig, fetchMock as typeof fetch)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('cancels the body of a failed JWKS response, so that its connection closes', async () => {
    const token = await createJwt(await createTestKeyPair('kid-1'), {})
    const cancel = vi.fn()
    // An identity provider that sends the status of an error, but never finishes its body
    const fetchMock = vi.fn(async () => new Response(new ReadableStream({ cancel }), { status: 503 }))

    await expect(validateJwt(
      token,
      { mode: 'jwt', jwksUrl: 'https://issuer.example.test/jwks-unfinished-body', requiredRoles: [] },
      fetchMock as typeof fetch,
    ))
      .rejects
      .toMatchObject({ status: 500, message: 'Could not fetch JWKS: 503' })
    expect(cancel).toHaveBeenCalled()
  })

  it('gives up fetching the JWKS after 10 seconds', async () => {
    const token = await createJwt(await createTestKeyPair('kid-1'), {})
    // An identity provider that doesn't answer
    const fetchMock = vi.fn((_input: string | URL | Request, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new DOMException('This operation was aborted', 'AbortError')))
    }))

    const validation = expect(validateJwt(
      token,
      { mode: 'jwt', jwksUrl: 'https://issuer.example.test/jwks-hanging', requiredRoles: [] },
      fetchMock as typeof fetch,
    ))
      .rejects
      .toMatchObject({ status: 500, message: 'Could not fetch JWKS: timeout' })
    await vi.advanceTimersByTimeAsync(10_000)
    await validation
  })

  it('rejects a token without exp, or with an exp that is no number', async () => {
    const signingKey = await createTestKeyPair('kid-1')
    const fetchMock = vi.fn(async () => Response.json({ keys: [signingKey.jwk] }))

    for (const exp of [undefined, 'never']) {
      await expect(validateJwt(
        await createJwt(signingKey, { exp }),
        { mode: 'jwt', jwksUrl: 'https://issuer.example.test/jwks-no-exp', requiredRoles: [] },
        fetchMock as typeof fetch,
      ))
        .rejects
        .toMatchObject({ status: 401, message: 'JWT expiration missing' })
    }
  })

  it('rejects a token of another issuer or for another audience as not authenticated', async () => {
    const authConfig: EdcBffAuthConfig = {
      mode: 'jwt',
      jwksUrl: 'https://issuer.example.test/jwks-iss-aud',
      issuer: 'https://issuer.example.test',
      audience: 'basyx-aas-web-ui',
      requiredRoles: [],
    }
    const signingKey = await createTestKeyPair('kid-1')
    const fetchMock = vi.fn(async () => Response.json({ keys: [signingKey.jwk] }))
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    for (const [claims, message, warning] of [
      [{ iss: 'https://other.example.test', aud: authConfig.audience }, 'JWT issuer mismatch', 'expected https://issuer.example.test, got "https://other.example.test"'],
      [{ iss: authConfig.issuer, aud: 'other-app' }, 'JWT audience mismatch', 'expected basyx-aas-web-ui, got "other-app"'],
    ] as const) {
      await expect(validateJwt(await createJwt(signingKey, claims), authConfig, fetchMock as typeof fetch))
        .rejects
        .toMatchObject({ status: 401, message })
      // The UI asks to sign in again, so only the log tells the admin which setting to check
      expect(warn).toHaveBeenLastCalledWith(`${message}: ${warning}`)
    }
    warn.mockRestore()
  })

  it('fetches the JWKS again after 10 minutes, without making tokens with a cached key wait', async () => {
    const authConfig: EdcBffAuthConfig = {
      mode: 'jwt',
      jwksUrl: 'https://issuer.example.test/jwks-max-age',
      requiredRoles: [],
    }
    const oldKey = await createTestKeyPair('kid-old')
    const newKey = await createTestKeyPair('kid-new')
    let jwksResponse = async (_signal?: AbortSignal | null): Promise<Response> => Response.json({ keys: [oldKey.jwk] })
    const fetchMock = vi.fn((_input: string | URL | Request, init?: RequestInit) => jwksResponse(init?.signal))

    await validateJwt(await createJwt(oldKey, {}), authConfig, fetchMock as typeof fetch)

    // The identity provider doesn't answer: a token with a cached key passes at once, a new key ID gets 401 after the timeout
    jwksResponse = signal => new Promise((_resolve, reject) => {
      signal?.addEventListener('abort', () => reject(new DOMException('This operation was aborted', 'AbortError')))
    })
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.advanceTimersByTime(600_000)
    await validateJwt(await createJwt(oldKey, {}), authConfig, fetchMock as typeof fetch)
    const newKeyValidation = expect(validateJwt(await createJwt(newKey, {}), authConfig, fetchMock as typeof fetch))
      .rejects
      .toMatchObject({ status: 401, message: 'JWT signing key not found' })
    await vi.advanceTimersByTimeAsync(10_000)
    await newKeyValidation
    expect(fetchMock).toHaveBeenCalledTimes(2)
    // No request waited for the refresh the first token started, so only the log tells that it failed
    expect(warn).toHaveBeenCalledWith(
      'JWKS refresh from https://issuer.example.test/jwks-max-age failed:',
      expect.objectContaining({ message: 'Could not fetch JWKS: timeout' }),
    )
    warn.mockRestore()

    // The identity provider removed the old key, e.g. after it leaked: refused once the fetch it starts is done
    jwksResponse = async () => Response.json({ keys: [newKey.jwk] })
    vi.advanceTimersByTime(600_000)
    await validateJwt(await createJwt(oldKey, {}), authConfig, fetchMock as typeof fetch)
    await new Promise(resolve => setImmediate(resolve))
    await expect(validateJwt(await createJwt(oldKey, {}), authConfig, fetchMock as typeof fetch))
      .rejects
      .toMatchObject({ status: 401, message: 'JWT signing key not found' })
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('rejects a token whose header or payload is not JSON as an invalid JWT', async () => {
    const authConfig: EdcBffAuthConfig = {
      mode: 'jwt',
      jwksUrl: 'https://issuer.example.test/jwks-malformed-token',
      requiredRoles: [],
    }
    const signingKey = await createTestKeyPair('kid-1')
    const [header, payload, signature] = (await createJwt(signingKey, {})).split('.')
    const fetchMock = vi.fn(async () => Response.json({ keys: [signingKey.jwk] }))

    for (const token of [`abc.${payload}.${signature}`, `${header}.abc.${signature}`]) {
      await expect(validateJwt(token, authConfig, fetchMock as typeof fetch))
        .rejects
        .toMatchObject({ status: 401, message: 'Invalid JWT format' })
    }
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('reports a JWKS that is not JSON as a server error', async () => {
    const authConfig: EdcBffAuthConfig = {
      mode: 'jwt',
      jwksUrl: 'https://issuer.example.test/jwks-not-json',
      requiredRoles: [],
    }
    const token = await createJwt(await createTestKeyPair('kid-1'), {})
    const fetchMock = vi.fn(async () => new Response('<html>Gateway Timeout</html>', {
      headers: { 'Content-Type': 'application/json' },
    }))

    await expect(validateJwt(token, authConfig, fetchMock as typeof fetch))
      .rejects
      .toMatchObject({ status: 500, message: 'Could not parse JWKS' })
  })

  it('keeps the cached keys when a refreshed JWKS holds no list of keys', async () => {
    const authConfig: EdcBffAuthConfig = {
      mode: 'jwt',
      jwksUrl: 'https://issuer.example.test/jwks-no-keys',
      requiredRoles: [],
    }
    const signingKey = await createTestKeyPair('kid-1')
    const token = await createJwt(signingKey, {})
    let jwks: unknown = { keys: [signingKey.jwk] }
    const fetchMock = vi.fn(async () => Response.json(jwks))
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    await validateJwt(token, authConfig, fetchMock as typeof fetch)
    // An identity provider that answers an outage with 200 and an error object, or with a list whose entries are no keys
    for (const brokenJwks of [{ error: 'Unavailable' }, { keys: [null] }, { keys: [[]] }, { keys: [{}] }]) {
      jwks = brokenJwks
      vi.advanceTimersByTime(600_000)
      // The first request starts the refresh, the second comes after it failed
      await validateJwt(token, authConfig, fetchMock as typeof fetch)
      await new Promise(resolve => setImmediate(resolve))
      await validateJwt(token, authConfig, fetchMock as typeof fetch)
    }
    expect(fetchMock).toHaveBeenCalledTimes(5)
    expect(warn).toHaveBeenCalledTimes(4)
    expect(warn).toHaveBeenCalledWith(
      'JWKS refresh from https://issuer.example.test/jwks-no-keys failed:',
      expect.objectContaining({ message: 'Could not parse JWKS' }),
    )
    warn.mockRestore()
  })

  it('drops the cached keys when a refreshed JWKS holds an empty list of keys', async () => {
    const authConfig: EdcBffAuthConfig = {
      mode: 'jwt',
      jwksUrl: 'https://issuer.example.test/jwks-empty',
      requiredRoles: [],
    }
    const signingKey = await createTestKeyPair('kid-1')
    const token = await createJwt(signingKey, {})
    let jwks: unknown = { keys: [signingKey.jwk] }
    const fetchMock = vi.fn(async () => Response.json(jwks))

    await validateJwt(token, authConfig, fetchMock as typeof fetch)
    // The identity provider withdrew all its keys
    jwks = { keys: [] }
    vi.advanceTimersByTime(600_000)
    await validateJwt(token, authConfig, fetchMock as typeof fetch)
    await new Promise(resolve => setImmediate(resolve))
    await expect(validateJwt(token, authConfig, fetchMock as typeof fetch))
      .rejects
      .toMatchObject({ status: 401, message: 'JWT signing key not found' })
  })

  it('returns the roles of the token from roles, the realm and the configured client, for the checks per proxy', async () => {
    const authConfig: EdcBffAuthConfig = {
      mode: 'jwt',
      jwksUrl: 'https://issuer.example.test/jwks-roles',
      clientId: 'basyx-aas-web-ui',
      requiredRoles: [],
    }
    const signingKey = await createTestKeyPair('kid-1')
    const token = await createJwt(signingKey, {
      roles: ['plain-role'],
      realm_access: { roles: ['realm-role'] },
      resource_access: { 'basyx-aas-web-ui': { roles: ['client-role'] }, 'unrelated-app': { roles: ['tenant-b'] } },
      scope: 'openid tenant-b',
    })
    const request = { headers: { authorization: `Bearer ${token}` } } as IncomingMessage
    const fetchMock = vi.fn(async () => Response.json({ keys: [signingKey.jwk] }))

    const principal = await authorizeRequest(request, authConfig, fetchMock as typeof fetch)

    // Roles of other clients and scopes, which users can request themselves, don't count
    expect([...principal!.roles].toSorted()).toEqual(['client-role', 'plain-role', 'realm-role'])
    expect(hasAnyRole(principal, ['other-role', 'client-role'])).toBe(true)
    expect(hasAnyRole(principal, ['tenant-b'])).toBe(false)
    // A proxy without roles allows no user in JWT auth mode
    expect(hasAnyRole(principal, [])).toBe(false)
  })

  it('takes no client roles without a configured client', async () => {
    const signingKey = await createTestKeyPair('kid-1')
    const token = await createJwt(signingKey, { resource_access: { 'basyx-aas-web-ui': { roles: ['client-role'] } } })
    const fetchMock = vi.fn(async () => Response.json({ keys: [signingKey.jwk] }))

    const principal = await authorizeRequest(
      { headers: { authorization: `Bearer ${token}` } } as IncomingMessage,
      { mode: 'jwt', jwksUrl: 'https://issuer.example.test/jwks-no-client', requiredRoles: [] },
      fetchMock as typeof fetch,
    )

    expect(principal!.roles.size).toBe(0)
  })

  it('reads role claims that are no list of strings as no roles, instead of failing', async () => {
    const authConfig: EdcBffAuthConfig = {
      mode: 'jwt',
      jwksUrl: 'https://issuer.example.test/jwks-odd-claims',
      clientId: 'basyx-aas-web-ui',
      requiredRoles: [],
    }
    const signingKey = await createTestKeyPair('kid-1')
    const token = await createJwt(signingKey, {
      roles: 'plain-role',
      realm_access: { roles: { 0: 'realm-role' } },
      resource_access: { 'basyx-aas-web-ui': { roles: ['client-role', 42, null] } },
      scope: ['openid', 'tenant-b'],
    })
    const fetchMock = vi.fn(async () => Response.json({ keys: [signingKey.jwk] }))

    const principal = await authorizeRequest(
      { headers: { authorization: `Bearer ${token}` } } as IncomingMessage,
      authConfig,
      fetchMock as typeof fetch,
    )

    expect([...principal!.roles]).toEqual(['client-role'])
  })

  it('returns no principal in auth mode none, where only the flags of a proxy decide', async () => {
    const principal = await authorizeRequest({ headers: {} } as IncomingMessage, { mode: 'none', requiredRoles: [] })

    expect(principal).toBeUndefined()
    expect(hasAnyRole(principal, [])).toBe(true)
  })
})
