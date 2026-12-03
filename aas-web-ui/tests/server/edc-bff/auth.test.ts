import type { EdcBffAuthConfig } from '../../../server/edc-bff/types'
import { describe, expect, it, vi } from 'vitest'
import { validateJwt } from '../../../server/edc-bff/auth'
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
})
