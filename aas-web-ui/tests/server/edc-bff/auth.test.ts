// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { EdcBffAuthConfig } from '../../../server/edc-bff/types'
import type { IncomingMessage } from 'node:http'
import { describe, expect, it, vi } from 'vitest'
import { authorizeRequest, hasAnyRole, validateJwt } from '../../../server/edc-bff/auth'
import { createJwt, createTestKeyPair } from '../../helpers/jwt'

describe('EDC BFF auth', () => {
  it('refreshes JWKS when a token references a new signing key ID', async () => {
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
    await validateJwt(secondToken, authConfig, fetchMock as typeof fetch)

    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('refetches the JWKS for unknown signing key IDs at most every 30 seconds', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      const authConfig: EdcBffAuthConfig = {
        mode: 'jwt',
        jwksUrl: 'https://issuer.example.test/jwks-unknown-kid',
        requiredRoles: [],
      }
      const knownKey = await createTestKeyPair('kid-1')
      const fetchMock = vi.fn(async () => Response.json({ keys: [knownKey.jwk] }))
      const unknownKidToken = async () => createJwt(await createTestKeyPair(crypto.randomUUID()), {})

      await validateJwt(await createJwt(knownKey, {}), authConfig, fetchMock as typeof fetch)
      for (let i = 0; i < 3; i++) {
        await expect(validateJwt(await unknownKidToken(), authConfig, fetchMock as typeof fetch))
          .rejects
          .toMatchObject({ status: 401, message: 'JWT signing key not found' })
      }
      // The first fetch and one refetch; the other unknown key IDs are answered from the cache
      expect(fetchMock).toHaveBeenCalledTimes(2)

      vi.setSystemTime(Date.now() + 30_000)
      await expect(validateJwt(await unknownKidToken(), authConfig, fetchMock as typeof fetch)).rejects.toThrow()
      expect(fetchMock).toHaveBeenCalledTimes(3)
    } finally {
      vi.useRealTimers()
    }
  })

  it('rejects a token without exp', async () => {
    const signingKey = await createTestKeyPair('kid-1')
    const token = await createJwt(signingKey, { exp: undefined })
    const fetchMock = vi.fn(async () => Response.json({ keys: [signingKey.jwk] }))

    await expect(validateJwt(
      token,
      { mode: 'jwt', jwksUrl: 'https://issuer.example.test/jwks-no-exp', requiredRoles: [] },
      fetchMock as typeof fetch,
    ))
      .rejects
      .toMatchObject({ status: 401, message: 'JWT expiration missing' })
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

    for (const [claims, message] of [
      [{ iss: 'https://other.example.test', aud: authConfig.audience }, 'JWT issuer mismatch'],
      [{ iss: authConfig.issuer, aud: 'other-app' }, 'JWT audience mismatch'],
    ] as const) {
      await expect(validateJwt(await createJwt(signingKey, claims), authConfig, fetchMock as typeof fetch))
        .rejects
        .toMatchObject({ status: 401, message })
    }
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
