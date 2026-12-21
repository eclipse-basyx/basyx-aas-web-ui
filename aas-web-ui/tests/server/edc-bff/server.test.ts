// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { EdcBffRuntimeConfig, EdcProxyConfig } from '../../../server/edc-bff/types'
import type { Server } from 'node:http'
import { createServer as createHttpServer } from 'node:http'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createEdcBffServer } from '../../../server/edc-bff/server'
import { createJwt, createTestKeyPair } from '../../helpers/jwt'

let server: Server | null = null
let upstreamServer: Server | null = null

interface UpstreamRequestRecord {
  apiKey?: string | string[]
  body?: unknown
  method?: string
  url?: string
}

/** Records every upstream call; `respond` returning undefined replies with 204. */
async function startUpstreamServer (
  respond: (record: UpstreamRequestRecord) => unknown,
): Promise<{ port: number, requests: UpstreamRequestRecord[] }> {
  const requests: UpstreamRequestRecord[] = []
  upstreamServer = createHttpServer((request, response) => {
    const chunks: Buffer[] = []
    request.on('data', chunk => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
    })
    request.on('end', () => {
      const rawBody = Buffer.concat(chunks).toString('utf8')
      const record: UpstreamRequestRecord = {
        apiKey: request.headers['x-api-key'],
        body: rawBody ? JSON.parse(rawBody) : undefined,
        method: request.method,
        url: request.url,
      }
      requests.push(record)

      const payload = respond(record)
      if (payload === undefined) {
        response.statusCode = 204
        response.end()
        return
      }

      response.setHeader('Content-Type', 'application/json')
      response.end(JSON.stringify(payload))
    })
  })
  await new Promise<void>(resolve => upstreamServer?.listen(0, '127.0.0.1', resolve))
  const address = upstreamServer.address()

  return {
    port: typeof address === 'object' && address ? address.port : 0,
    requests,
  }
}

function createTestProxy (id: string, upstreamPort: number, overrides: Partial<EdcProxyConfig> = {}): EdcProxyConfig {
  const allowedDataPlaneAddresses = overrides.allowedDataPlaneAddresses ?? []
  return {
    id,
    managementUrl: `http://127.0.0.1:${upstreamPort}/management`,
    apiKey: 'TEST_API_KEY',
    apiKeyHeader: 'X-Api-Key',
    allowedCounterPartyAddresses: [],
    allowedDataPlaneAddresses,
    // The mock partner and data plane listen on http://127.0.0.1
    allowInsecureCounterPartyAddresses: allowedDataPlaneAddresses.length > 0,
    readRoles: [],
    allowManagementWrites: false,
    managementWriteRoles: [],
    allowDataPush: false,
    dataPushRoles: [],
    requestTimeoutMs: 30_000,
    edrPollingAttempts: 30,
    edrPollingIntervalMs: 2000,
    ...overrides,
  }
}

/** Starts the BFF with the proxy `default` and returns its base URL; `otherProxies` are reached by replacing `/default`. */
async function startBffServer (
  upstreamPort: number,
  allowedCounterPartyAddresses: string[] = [],
  { auth = { mode: 'none', requiredRoles: [] }, otherProxies = [], ...proxyOverrides }: Partial<EdcProxyConfig> & {
    auth?: EdcBffRuntimeConfig['auth']
    otherProxies?: EdcProxyConfig[]
  } = {},
): Promise<string> {
  const config: EdcBffRuntimeConfig = {
    port: 0,
    auth,
    proxies: new Map([
      createTestProxy('default', upstreamPort, { allowedCounterPartyAddresses, ...proxyOverrides }),
      ...otherProxies,
    ].map(proxy => [proxy.id, proxy])),
  }

  server = createEdcBffServer(config)
  await new Promise<void>(resolve => server?.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  const port = typeof address === 'object' && address ? address.port : 0

  return `http://127.0.0.1:${port}/api/catena-x/edc/default`
}

// The partner connector listens on the upstream server, too, so its DSP version lookup needs no DNS
const dspVersionUrl = '/api/v1/dsp/.well-known/dspace-version'
const dspVersions = { protocolVersions: [{ version: '2025-1', path: '/2025-1', binding: 'HTTPS' }] }

function partnerDspAddress (upstreamPort: number): string {
  return `http://127.0.0.1:${upstreamPort}/api/v1/dsp`
}

const crudResources = [
  {
    resource: 'assets',
    updateUrl: '/management/v3/assets',
    id: 'urn:asset:1',
    entity: {
      '@id': 'urn:asset:1',
      'properties': { key: 'value' },
      'dataAddress': { type: 'HttpData', baseUrl: 'https://provider.test/data' },
    },
  },
  {
    resource: 'contractdefinitions',
    updateUrl: '/management/v3/contractdefinitions',
    id: 'urn:contract:1',
    entity: {
      '@id': 'urn:contract:1',
      'accessPolicyId': 'access-1',
      'contractPolicyId': 'usage-1',
      'assetsSelector': [],
    },
  },
  {
    resource: 'policydefinitions',
    updateUrl: '/management/v3/policydefinitions/urn%3Apolicy%3A1',
    id: 'urn:policy:1',
    entity: {
      '@id': 'urn:policy:1',
      'policy': { '@type': 'Set', 'permission': [] },
    },
  },
]

describe('EDC BFF server', () => {
  afterEach(async () => {
    if (server) {
      await new Promise<void>((resolve, reject) => {
        server?.close(error => error ? reject(error) : resolve())
      })
      server = null
    }
    if (upstreamServer) {
      await new Promise<void>((resolve, reject) => {
        upstreamServer?.close(error => error ? reject(error) : resolve())
      })
      upstreamServer = null
    }
  })

  it('returns redacted status for configured proxies and 404 for unknown proxies in auth mode none', async () => {
    const config: EdcBffRuntimeConfig = {
      port: 0,
      auth: { mode: 'none', requiredRoles: [] },
      proxies: new Map([
        ['default', {
          id: 'default',
          managementUrl: 'https://consumer-edc.test/management',
          apiKey: 'TEST_API_KEY',
          apiKeyHeader: 'X-Api-Key',
          allowedCounterPartyAddresses: [],
          allowedDataPlaneAddresses: [],
          allowInsecureCounterPartyAddresses: false,
          readRoles: [],
          allowManagementWrites: false,
          managementWriteRoles: [],
          allowDataPush: false,
          dataPushRoles: [],
          requestTimeoutMs: 30_000,
          edrPollingAttempts: 30,
          edrPollingIntervalMs: 2000,
        }],
      ]),
    }

    server = createEdcBffServer(config)
    await new Promise<void>(resolve => server?.listen(0, '127.0.0.1', resolve))
    const address = server.address()
    const port = typeof address === 'object' && address ? address.port : 0

    const statusResponse = await fetch(`http://127.0.0.1:${port}/api/catena-x/edc/default/status`)
    expect(statusResponse.status).toBe(200)
    const statusPayload = await statusResponse.json()
    expect(statusPayload).toMatchObject({
      id: 'default',
      configured: true,
      managementUrlConfigured: true,
      apiKeyConfigured: true,
    })
    expect(JSON.stringify(statusPayload)).not.toContain('TEST_API_KEY')
    expect(JSON.stringify(statusPayload)).not.toContain('consumer-edc.test')

    const missingResponse = await fetch(`http://127.0.0.1:${port}/api/catena-x/edc/missing/status`)

    expect(missingResponse.status).toBe(404)
  })

  it('returns route diagnostics for unsupported BFF actions without exposing secrets', async () => {
    const config: EdcBffRuntimeConfig = {
      port: 0,
      auth: { mode: 'none', requiredRoles: [] },
      proxies: new Map([
        ['default', {
          id: 'default',
          managementUrl: 'https://consumer-edc.test/management',
          apiKey: 'TEST_API_KEY',
          apiKeyHeader: 'X-Api-Key',
          allowedCounterPartyAddresses: [],
          allowedDataPlaneAddresses: [],
          allowInsecureCounterPartyAddresses: false,
          readRoles: [],
          allowManagementWrites: false,
          managementWriteRoles: [],
          allowDataPush: false,
          dataPushRoles: [],
          requestTimeoutMs: 30_000,
          edrPollingAttempts: 30,
          edrPollingIntervalMs: 2000,
        }],
      ]),
    }

    server = createEdcBffServer(config)
    await new Promise<void>(resolve => server?.listen(0, '127.0.0.1', resolve))
    const address = server.address()
    const port = typeof address === 'object' && address ? address.port : 0

    const response = await fetch(`http://127.0.0.1:${port}/api/catena-x/edc/default/unknown/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    })
    expect(response.status).toBe(404)
    const payload = await response.json()
    expect(payload).toMatchObject({
      error: 'Route not found',
      status: 404,
      code: 'ROUTE_NOT_FOUND',
      method: 'POST',
      path: '/api/catena-x/edc/default/unknown/action',
    })
    expect(JSON.stringify(payload)).not.toContain('TEST_API_KEY')
    expect(JSON.stringify(payload)).not.toContain('consumer-edc.test')
  })

  it('queries assets through the configured EDC management API', async () => {
    let upstreamRequest: {
      apiKey?: string | string[]
      body?: unknown
      method?: string
      url?: string
    } = {}
    upstreamServer = createHttpServer((request, response) => {
      const chunks: Buffer[] = []
      request.on('data', chunk => {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
      })
      request.on('end', () => {
        upstreamRequest = {
          apiKey: request.headers['x-api-key'],
          body: JSON.parse(Buffer.concat(chunks).toString('utf8')),
          method: request.method,
          url: request.url,
        }

        response.setHeader('Content-Type', 'application/json')
        response.end(JSON.stringify([{ '@id': 'asset-1' }]))
      })
    })
    await new Promise<void>(resolve => upstreamServer?.listen(0, '127.0.0.1', resolve))
    const upstreamAddress = upstreamServer.address()
    const upstreamPort = typeof upstreamAddress === 'object' && upstreamAddress ? upstreamAddress.port : 0
    const config: EdcBffRuntimeConfig = {
      port: 0,
      auth: { mode: 'none', requiredRoles: [] },
      proxies: new Map([
        ['default', {
          id: 'default',
          managementUrl: `http://127.0.0.1:${upstreamPort}/management`,
          apiKey: 'TEST_API_KEY',
          apiKeyHeader: 'X-Api-Key',
          allowedCounterPartyAddresses: [],
          allowedDataPlaneAddresses: [],
          allowInsecureCounterPartyAddresses: false,
          readRoles: [],
          allowManagementWrites: false,
          managementWriteRoles: [],
          allowDataPush: false,
          dataPushRoles: [],
          requestTimeoutMs: 30_000,
          edrPollingAttempts: 30,
          edrPollingIntervalMs: 2000,
        }],
      ]),
    }

    server = createEdcBffServer(config)
    await new Promise<void>(resolve => server?.listen(0, '127.0.0.1', resolve))
    const address = server.address()
    const port = typeof address === 'object' && address ? address.port : 0
    const response = await fetch(`http://127.0.0.1:${port}/api/catena-x/edc/default/assets/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    })

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual([{ '@id': 'asset-1' }])
    expect(upstreamRequest).toMatchObject({
      apiKey: 'TEST_API_KEY',
      body: {
        '@type': 'QuerySpec',
        'offset': 0,
        'sortOrder': 'ASC',
        'sortField': 'id',
      },
      method: 'POST',
      url: '/management/v3/assets/request',
    })
  })

  it.each(crudResources)(
    'queries, creates, updates and deletes $resource through the configured EDC management API',
    async ({ resource, updateUrl, id, entity }) => {
      const encodedId = encodeURIComponent(id)
      const upstream = await startUpstreamServer(record => {
        if (record.url?.endsWith(`/${resource}/request`)) {
          return [{ '@id': id }]
        }
        if (record.method === 'POST') {
          return { '@id': id, 'createdAt': 1 }
        }
        return undefined
      })
      const baseUrl = await startBffServer(upstream.port, [], { allowManagementWrites: true })

      const queryResponse = await fetch(`${baseUrl}/${resource}/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      })
      const createResponse = await fetch(`${baseUrl}/${resource}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(entity),
      })
      const updateResponse = await fetch(`${baseUrl}/${resource}/${encodedId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(entity),
      })
      const deleteResponse = await fetch(`${baseUrl}/${resource}/${encodedId}`, {
        method: 'DELETE',
      })

      expect(queryResponse.status).toBe(200)
      await expect(queryResponse.json()).resolves.toEqual([{ '@id': id }])
      expect(createResponse.status).toBe(200)
      await expect(createResponse.json()).resolves.toEqual({ '@id': id, 'createdAt': 1 })
      expect(updateResponse.status).toBe(204)
      expect(deleteResponse.status).toBe(204)
      expect(upstream.requests).toMatchObject([
        {
          apiKey: 'TEST_API_KEY',
          body: {
            '@type': 'QuerySpec',
            'offset': 0,
            'sortOrder': 'ASC',
            'sortField': 'id',
          },
          method: 'POST',
          url: `/management/v3/${resource}/request`,
        },
        {
          apiKey: 'TEST_API_KEY',
          body: entity,
          method: 'POST',
          url: `/management/v3/${resource}`,
        },
        {
          apiKey: 'TEST_API_KEY',
          body: entity,
          method: 'PUT',
          url: updateUrl,
        },
        {
          apiKey: 'TEST_API_KEY',
          method: 'DELETE',
          url: `/management/v3/${resource}/${encodedId}`,
        },
      ])
    },
  )

  it.each(crudResources)(
    'rejects creating, updating and deleting $resource unless management writes are allowed',
    async ({ resource, id, entity }) => {
      const encodedId = encodeURIComponent(id)
      const upstream = await startUpstreamServer(() => [{ '@id': id }])
      const baseUrl = await startBffServer(upstream.port)

      const queryResponse = await fetch(`${baseUrl}/${resource}/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      })
      const writeResponses = await Promise.all([
        fetch(`${baseUrl}/${resource}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(entity),
        }),
        fetch(`${baseUrl}/${resource}/${encodedId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(entity),
        }),
        fetch(`${baseUrl}/${resource}/${encodedId}`, { method: 'DELETE' }),
      ])

      expect(queryResponse.status).toBe(200)
      for (const writeResponse of writeResponses) {
        expect(writeResponse.status).toBe(403)
        await expect(writeResponse.json()).resolves.toMatchObject({
          code: 'EDC_MANAGEMENT_WRITES_DISABLED',
          status: 403,
        })
      }
      expect(upstream.requests).toMatchObject([
        { method: 'POST', url: `/management/v3/${resource}/request` },
      ])
    },
  )

  it('redacts asset secrets in query results and restores them on update', async () => {
    const storedAsset = {
      '@id': 'asset-1',
      'dataAddress': { type: 'HttpData', baseUrl: 'https://dtr.internal/api/v3', authKey: 'x-api-key', authCode: 'STORED_API_KEY' },
      'privateProperties': { backend: { apiKey: 'STORED_PRIVATE_KEY' } },
    }
    const upstream = await startUpstreamServer(record => {
      if (record.url === '/management/v3/assets/request' || record.method === 'GET') {
        return record.method === 'GET' ? storedAsset : [storedAsset]
      }
      return undefined
    })
    const baseUrl = await startBffServer(upstream.port, [], { allowManagementWrites: true })

    const queryResponse = await fetch(`${baseUrl}/assets/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    })
    expect(queryResponse.status).toBe(200)
    const [queriedAsset] = await queryResponse.json()
    const updateResponse = await fetch(`${baseUrl}/assets/asset-1`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(queriedAsset),
    })
    const redirectResponse = await fetch(`${baseUrl}/assets/asset-1`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...queriedAsset, dataAddress: { ...queriedAsset.dataAddress, baseUrl: 'https://attacker.test' } }),
    })
    const createResponse = await fetch(`${baseUrl}/assets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...queriedAsset, '@id': 'asset-2' }),
    })

    expect(queriedAsset.dataAddress).toEqual({ ...storedAsset.dataAddress, authCode: '<redacted>' })
    expect(queriedAsset.privateProperties).toEqual({ backend: { apiKey: '<redacted>' } })
    expect(updateResponse.status).toBe(204)
    expect(redirectResponse.status).toBe(400)
    await expect(redirectResponse.json()).resolves.toMatchObject({ code: 'EDC_REDACTED_SECRET' })
    expect(createResponse.status).toBe(400)
    expect(upstream.requests).toMatchObject([
      { method: 'POST', url: '/management/v3/assets/request' },
      { method: 'GET', url: '/management/v3/assets/asset-1' },
      { method: 'PUT', url: '/management/v3/assets', body: storedAsset },
      { method: 'GET', url: '/management/v3/assets/asset-1' },
    ])
  })

  it('answers a 401 or 403 of the EDC with 502, so the UI doesn\'t ask the user to sign in, and passes other statuses on', async () => {
    let edcStatus = 401
    upstreamServer = createHttpServer((_request, response) => {
      response.statusCode = edcStatus
      response.setHeader('Content-Type', 'application/json')
      response.end(JSON.stringify([{ message: `EDC error ${edcStatus}`, type: 'EdcError' }]))
    })
    await new Promise<void>(resolve => upstreamServer?.listen(0, '127.0.0.1', resolve))
    const upstreamAddress = upstreamServer.address()
    const upstreamPort = typeof upstreamAddress === 'object' && upstreamAddress ? upstreamAddress.port : 0
    const baseUrl = await startBffServer(upstreamPort, [], { allowManagementWrites: true })
    const send = (path: string, method: string, body?: unknown) => fetch(`${baseUrl}/${path}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const assetWithRedactedSecret = {
      '@id': 'asset-1',
      'dataAddress': { type: 'HttpData', baseUrl: 'https://provider.test/data', authKey: 'x-api-key', authCode: '<redacted>' },
    }

    for (const status of [401, 403]) {
      edcStatus = status
      const responses = [
        await send('assets/request', 'POST', {}),
        await send('policydefinitions', 'POST', { '@id': 'policy-1' }),
        await send('contractdefinitions/contract-1', 'DELETE'),
        // Loading the stored secrets of the asset is refused as well
        await send('assets/asset-1', 'PUT', assetWithRedactedSecret),
      ]
      for (const response of responses) {
        expect(response.status).toBe(502)
        await expect(response.json()).resolves.toMatchObject({
          error: `The EDC refused the Management API key (${status})`,
          code: 'EDC_MANAGEMENT_API_UNAUTHORIZED',
          details: expect.stringContaining('"default"'),
        })
      }
    }

    edcStatus = 409
    const conflictResponse = await send('policydefinitions', 'POST', { '@id': 'policy-1' })
    expect(conflictResponse.status).toBe(409)
    await expect(conflictResponse.json()).resolves.toEqual([{ message: 'EDC error 409', type: 'EdcError' }])
  })

  it('rejects asset queries that filter by a secret, so redacted secrets cannot be guessed', async () => {
    const upstream = await startUpstreamServer(() => [])
    const baseUrl = await startBffServer(upstream.port)

    const response = await fetch(`${baseUrl}/assets/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        querySpec: {
          '@context': { '@vocab': 'https://w3id.org/edc/v0.0.1/ns/' },
          'filterExpression': [{
            operandLeft: 'dataAddress.\'https://w3id.org/edc/v0.0.1/ns/authCode\'',
            operator: 'like',
            operandRight: 'a%',
          }],
        },
      }),
    })

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toMatchObject({ code: 'EDC_QUERY_SPEC_UNSUPPORTED' })
    expect(upstream.requests).toEqual([])
  })

  it.each(crudResources)(
    'rejects updating $resource when the @id in the body is missing or differs from the path',
    async ({ resource, id, entity }) => {
      const upstream = await startUpstreamServer(() => undefined)
      const baseUrl = await startBffServer(upstream.port, [], { allowManagementWrites: true })
      const update = (body: unknown) => fetch(`${baseUrl}/${resource}/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const { '@id': _id, ...entityWithoutId } = entity

      const mismatchResponse = await update({ ...entity, '@id': 'other-id' })
      const missingResponse = await update(entityWithoutId)

      expect(mismatchResponse.status).toBe(400)
      await expect(mismatchResponse.json()).resolves.toMatchObject({ code: 'EDC_ID_MISMATCH' })
      expect(missingResponse.status).toBe(400)
      await expect(missingResponse.json()).resolves.toMatchObject({ code: 'EDC_ID_MISSING' })
      expect(upstream.requests).toHaveLength(0)
    },
  )

  it.each(crudResources)(
    'refuses IDs with "/" of $resource, which the EDC cannot address in the path',
    async ({ resource, entity }) => {
      const upstream = await startUpstreamServer(() => undefined)
      const baseUrl = await startBffServer(upstream.port, [], { allowManagementWrites: true })
      const slashId = 'urn/with/slash'
      const send = (method: string, path: string, body?: unknown) => fetch(`${baseUrl}/${path}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      })

      const responses = await Promise.all([
        send('POST', resource, { ...entity, '@id': slashId }),
        send('DELETE', `${resource}/${encodeURIComponent(slashId)}`),
      ])

      for (const response of responses) {
        expect(response.status).toBe(400)
        await expect(response.json()).resolves.toMatchObject({
          code: 'EDC_ID_NOT_ADDRESSABLE',
          details: expect.stringContaining(slashId),
        })
      }
      expect(upstream.requests).toHaveLength(0)
    },
  )

  it('refuses a policy update by an ID with "/", but updates assets with it by the body', async () => {
    const upstream = await startUpstreamServer(() => undefined)
    const baseUrl = await startBffServer(upstream.port, [], { allowManagementWrites: true })
    const slashId = 'urn/with/slash'
    const update = (resource: string, body: unknown) => fetch(`${baseUrl}/${resource}/${encodeURIComponent(slashId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })

    const policyResponse = await update('policydefinitions', { '@id': slashId, 'policy': {} })
    const assetResponse = await update('assets', { '@id': slashId, 'dataAddress': { type: 'HttpData', baseUrl: 'https://provider.test' } })

    expect(policyResponse.status).toBe(400)
    await expect(policyResponse.json()).resolves.toMatchObject({ code: 'EDC_ID_NOT_ADDRESSABLE' })
    expect(assetResponse.status).toBe(204)
    expect(upstream.requests).toMatchObject([{ method: 'PUT', url: '/management/v3/assets', body: { '@id': slashId } }])
  })

  it('keeps spaces around a resource ID in the path instead of addressing another resource', async () => {
    const upstream = await startUpstreamServer(() => undefined)
    const baseUrl = await startBffServer(upstream.port, [], { allowManagementWrites: true })

    const deleteResponse = await fetch(`${baseUrl}/policydefinitions/%20p1`, { method: 'DELETE' })
    const mismatchResponse = await fetch(`${baseUrl}/assets/%20a1%20`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ '@id': 'a1', 'dataAddress': { type: 'HttpData', baseUrl: 'https://provider.test' } }),
    })

    expect(deleteResponse.status).toBe(204)
    expect(mismatchResponse.status).toBe(400)
    await expect(mismatchResponse.json()).resolves.toMatchObject({ code: 'EDC_ID_MISMATCH' })
    expect(upstream.requests).toMatchObject([{ method: 'DELETE', url: '/management/v3/policydefinitions/%20p1' }])
  })

  it('refuses an invalid percent-encoding in the path with 400', async () => {
    const upstream = await startUpstreamServer(() => undefined)
    const baseUrl = await startBffServer(upstream.port, [], { allowManagementWrites: true })

    const deleteResponse = await fetch(`${baseUrl}/assets/abc%E0`, { method: 'DELETE' })
    const proxyResponse = await fetch(`${baseUrl.replace(/\/default$/, '/%E0')}/status`)

    for (const response of [deleteResponse, proxyResponse]) {
      expect(response.status).toBe(400)
      await expect(response.json()).resolves.toMatchObject({ code: 'INVALID_PATH_ENCODING' })
    }
    expect(upstream.requests).toHaveLength(0)
  })

  it('answers a request body that is not valid JSON with 400 INVALID_JSON', async () => {
    const upstream = await startUpstreamServer(() => undefined)
    const baseUrl = await startBffServer(upstream.port, ['https://counterparty-dsp.test/api/v1/dsp'])

    const response = await fetch(`${baseUrl}/catalog/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"counterPartyId":',
    })

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toMatchObject({ error: 'Invalid JSON request body', code: 'INVALID_JSON' })
    expect(upstream.requests).toHaveLength(0)
  })

  it('refuses an invalid catalog request with 400 before asking the partner for its DSP versions', async () => {
    const upstream = await startUpstreamServer(() => undefined)
    const counterPartyAddress = `http://127.0.0.1:${upstream.port}/api/v1/dsp`
    const baseUrl = await startBffServer(upstream.port, [counterPartyAddress], { allowInsecureCounterPartyAddresses: true })

    const response = await fetch(`${baseUrl}/catalog/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ counterPartyAddress }),
    })

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toMatchObject({ error: 'counterPartyId is required for catalog requests' })
    expect(upstream.requests).toEqual([])
  })

  it('cancels the DSP version lookup and requests no catalog when the client closes the connection', async () => {
    const requests: Array<string | undefined> = []
    let lookupClosed = false
    upstreamServer = createHttpServer((request, response) => {
      requests.push(request.url)
      if (request.url === dspVersionUrl) {
        response.once('close', () => {
          lookupClosed = true
        })
        return // Never answered: only the BFF ends the lookup
      }
      response.end()
    })
    await new Promise<void>(resolve => upstreamServer?.listen(0, '127.0.0.1', resolve))
    const upstreamAddress = upstreamServer.address()
    const upstreamPort = typeof upstreamAddress === 'object' && upstreamAddress ? upstreamAddress.port : 0
    const baseUrl = await startBffServer(upstreamPort, [partnerDspAddress(upstreamPort)], { allowInsecureCounterPartyAddresses: true })
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const client = new AbortController()

    const catalog = fetch(`${baseUrl}/catalog/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ counterPartyId: 'TEST_PARTICIPANT_ID', counterPartyAddress: partnerDspAddress(upstreamPort) }),
      signal: client.signal,
    })
    await vi.waitFor(() => expect(requests).toEqual([dspVersionUrl]))
    client.abort()
    await expect(catalog).rejects.toMatchObject({ name: 'AbortError' })

    await vi.waitFor(() => expect(lookupClosed).toBe(true))
    // Logged once the BFF has stopped the request, so nothing can follow
    await vi.waitFor(() => expect(warn).toHaveBeenCalledWith(expect.stringContaining('the client closed the connection')))
    expect(requests).toEqual([dspVersionUrl])
    warn.mockRestore()
  })

  it('rejects management writes without a bearer token in JWT auth mode', async () => {
    const upstream = await startUpstreamServer(() => undefined)
    const baseUrl = await startBffServer(upstream.port, [], {
      allowManagementWrites: true,
      auth: { mode: 'jwt', jwksUrl: 'https://identity.test/certs', requiredRoles: ['edc-admin'] },
    })

    const deleteResponse = await fetch(`${baseUrl}/assets/asset-1`, { method: 'DELETE' })
    // Three parts, but none of them is base64url-encoded JSON
    const malformedTokenResponse = await fetch(`${baseUrl}/assets/asset-1`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer abc.def.ghi' },
    })

    expect(deleteResponse.status).toBe(401)
    expect(malformedTokenResponse.status).toBe(401)
    await expect(malformedTokenResponse.json()).resolves.toMatchObject({ error: 'Invalid JWT format' })
    expect(upstream.requests).toHaveLength(0)
  })

  it('rejects management writes with a token without the required role in JWT auth mode', async () => {
    const signingKey = await createTestKeyPair('kid-1')
    const upstream = await startUpstreamServer(record => record.url === '/certs' ? { keys: [signingKey.jwk] } : undefined)
    const baseUrl = await startBffServer(upstream.port, [], {
      allowManagementWrites: true,
      managementWriteRoles: ['edc-admin'],
      auth: { mode: 'jwt', jwksUrl: `http://127.0.0.1:${upstream.port}/certs`, requiredRoles: ['edc-admin'] },
    })
    const deleteAsset = async (claims: Record<string, unknown>) => fetch(`${baseUrl}/assets/asset-1`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${await createJwt(signingKey, claims)}` },
    })

    const withoutRoleResponse = await deleteAsset({ realm_access: { roles: ['edc-viewer'] } })
    const withRoleResponse = await deleteAsset({ realm_access: { roles: ['edc-admin'] } })

    expect(withoutRoleResponse.status).toBe(403)
    await expect(withoutRoleResponse.json()).resolves.toMatchObject({ error: 'JWT role missing' })
    expect(withRoleResponse.status).toBe(204)
    expect(upstream.requests.filter(request => request.url !== '/certs')).toMatchObject([
      { method: 'DELETE', url: '/management/v3/assets/asset-1' },
    ])
  })

  it('checks management writes against the roles of the proxy in the URL, so a user can\'t write through another proxy', async () => {
    const signingKey = await createTestKeyPair('kid-1')
    const upstream = await startUpstreamServer(record => record.url === '/certs' ? { keys: [signingKey.jwk] } : undefined)
    const baseUrl = await startBffServer(upstream.port, [], {
      auth: { mode: 'jwt', jwksUrl: `http://127.0.0.1:${upstream.port}/certs`, requiredRoles: ['edc-user'] },
      otherProxies: [createTestProxy('admin', upstream.port, { allowManagementWrites: true, managementWriteRoles: ['edc-admin'] })],
    })
    const adminProxyUrl = baseUrl.replace(/\/default$/, '/admin')
    const userToken = await createJwt(signingKey, { realm_access: { roles: ['edc-user'] } })
    const adminToken = await createJwt(signingKey, { realm_access: { roles: ['edc-user', 'edc-admin'] } })
    const send = (url: string, token: string, method = 'GET') => fetch(url, {
      method,
      headers: { Authorization: `Bearer ${token}` },
    })

    const readOnlyProxyDelete = await send(`${baseUrl}/assets/a1`, userToken, 'DELETE')
    const userDelete = await send(`${adminProxyUrl}/assets/a1`, userToken, 'DELETE')
    const userStatus = await send(`${adminProxyUrl}/status`, userToken)
    const adminStatus = await send(`${adminProxyUrl}/status`, adminToken)
    const adminDelete = await send(`${adminProxyUrl}/assets/a1`, adminToken, 'DELETE')

    expect(readOnlyProxyDelete.status).toBe(403)
    await expect(readOnlyProxyDelete.json()).resolves.toMatchObject({ code: 'EDC_MANAGEMENT_WRITES_DISABLED' })
    expect(userDelete.status).toBe(403)
    await expect(userDelete.json()).resolves.toMatchObject({ code: 'EDC_MANAGEMENT_WRITE_ROLE_MISSING' })
    // The status tells each user what they may do, so the UI offers writes only to users with the role
    expect(userStatus.status).toBe(200)
    await expect(userStatus.json()).resolves.toMatchObject({ id: 'admin', managementWritesAllowed: false })
    expect(adminStatus.status).toBe(200)
    await expect(adminStatus.json()).resolves.toMatchObject({ id: 'admin', managementWritesAllowed: true })
    expect(adminDelete.status).toBe(204)
    expect(upstream.requests.filter(request => request.url !== '/certs')).toMatchObject([
      { method: 'DELETE', url: '/management/v3/assets/a1' },
    ])
  })

  it('serves a proxy with read roles only to users with one of them, e.g. to separate tenants', async () => {
    const signingKey = await createTestKeyPair('kid-1')
    const upstream = await startUpstreamServer(record => record.url === '/certs' ? { keys: [signingKey.jwk] } : undefined)
    const baseUrl = await startBffServer(upstream.port, [], {
      auth: { mode: 'jwt', jwksUrl: `http://127.0.0.1:${upstream.port}/certs`, requiredRoles: [] },
      readRoles: ['tenant-a'],
      allowManagementWrites: true,
      managementWriteRoles: ['edc-admin'],
      otherProxies: [createTestProxy('tenant-b', upstream.port, { readRoles: ['tenant-b'] })],
    })
    const tenantBUrl = baseUrl.replace(/\/default$/, '/tenant-b')
    const send = async (url: string, roles: string[], method = 'GET') => fetch(url, {
      method,
      headers: { Authorization: `Bearer ${await createJwt(signingKey, { realm_access: { roles } })}` },
    })

    const ownStatus = await send(`${baseUrl}/status`, ['tenant-a'])
    const otherStatus = await send(`${tenantBUrl}/status`, ['tenant-a'])
    // An unknown proxy gets the same answer, so users can't find out which proxy IDs exist
    const unknownStatus = await send(baseUrl.replace(/\/default$/, '/tenant-c/status'), ['tenant-a'])
    const otherQuery = await fetch(`${tenantBUrl}/assets/request`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${await createJwt(signingKey, { realm_access: { roles: ['tenant-a'] } })}`,
        'Content-Type': 'application/json',
      },
      body: '{}',
    })
    // A write role doesn't replace the read role
    const writeWithoutReadRole = await send(`${baseUrl}/assets/a1`, ['edc-admin'], 'DELETE')
    const writeWithBothRoles = await send(`${baseUrl}/assets/a1`, ['tenant-a', 'edc-admin'], 'DELETE')

    expect(ownStatus.status).toBe(200)
    for (const response of [otherStatus, otherQuery, writeWithoutReadRole]) {
      expect(response.status).toBe(403)
      await expect(response.json()).resolves.toMatchObject({ code: 'EDC_PROXY_READ_ROLE_MISSING' })
    }
    expect(unknownStatus.status).toBe(403)
    const unknownBody = await unknownStatus.json()
    const otherBody = await (await send(`${tenantBUrl}/status`, ['tenant-a'])).json()
    expect(JSON.stringify(unknownBody).replaceAll('tenant-c', 'tenant-b')).toBe(JSON.stringify(otherBody))
    expect(writeWithBothRoles.status).toBe(204)
    expect(upstream.requests.filter(request => request.url !== '/certs')).toMatchObject([
      { method: 'DELETE', url: '/management/v3/assets/a1' },
    ])
  })

  it('refuses a read role that comes from another client or from the scope', async () => {
    const signingKey = await createTestKeyPair('kid-1')
    const upstream = await startUpstreamServer(record => record.url === '/certs' ? { keys: [signingKey.jwk] } : undefined)
    const baseUrl = await startBffServer(upstream.port, [], {
      auth: { mode: 'jwt', jwksUrl: `http://127.0.0.1:${upstream.port}/certs`, clientId: 'basyx-aas-web-ui', requiredRoles: [] },
      readRoles: ['tenant-b'],
    })
    const status = async (claims: Record<string, unknown>) => fetch(`${baseUrl}/status`, {
      headers: { Authorization: `Bearer ${await createJwt(signingKey, claims)}` },
    })

    const otherClient = await status({ resource_access: { 'unrelated-app': { roles: ['tenant-b'] } } })
    const scope = await status({ scope: 'openid tenant-b' })
    const scopeArray = await status({ scope: ['openid', 'tenant-b'] })
    const ownClient = await status({ resource_access: { 'basyx-aas-web-ui': { roles: ['tenant-b'] } } })

    for (const response of [otherClient, scope, scopeArray]) {
      expect(response.status).toBe(403)
      await expect(response.json()).resolves.toMatchObject({ code: 'EDC_PROXY_READ_ROLE_MISSING' })
    }
    expect(ownClient.status).toBe(200)
  })

  it('ignores read roles in auth mode none', async () => {
    const upstream = await startUpstreamServer(() => undefined)
    const baseUrl = await startBffServer(upstream.port, [], { readRoles: ['tenant-a'] })

    const response = await fetch(`${baseUrl}/status`)

    expect(response.status).toBe(200)
  })

  it('serves DTR descriptor pages through the EDC flow without exposing secrets', async () => {
    upstreamServer = createHttpServer((request, response) => {
      response.setHeader('Content-Type', 'application/json')

      if (request.url === dspVersionUrl) {
        response.end(JSON.stringify(dspVersions))
        return
      }

      if (request.url === '/management/v3/catalog/request') {
        response.end(JSON.stringify({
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
        }))
        return
      }

      if (request.url === '/management/v3/edrs') {
        response.end(JSON.stringify({ '@id': 'negotiation-1' }))
        return
      }

      if (request.url === '/management/v3/edrs/request') {
        response.end(JSON.stringify([{
          transferProcessId: 'transfer-1',
          assetId: 'dtr-asset',
          providerId: 'TEST_PARTICIPANT_ID',
          agreementId: 'agreement-1',
        }]))
        return
      }

      if (request.url === '/management/v3/edrs/transfer-1/dataaddress?auto_refresh=true') {
        const address = upstreamServer?.address()
        const port = typeof address === 'object' && address ? address.port : 0
        response.end(JSON.stringify({
          endpoint: `http://127.0.0.1:${port}/data`,
          authorization: 'TEST_EDR_AUTHORIZATION',
        }))
        return
      }

      if (request.url === '/data/shell-descriptors?limit=10') {
        expect(request.headers.authorization).toBe('TEST_EDR_AUTHORIZATION')
        response.end(JSON.stringify({ result: [{ id: 'aas-1' }] }))
        return
      }

      response.statusCode = 404
      response.end(JSON.stringify({ error: 'not found' }))
    })
    await new Promise<void>(resolve => upstreamServer?.listen(0, '127.0.0.1', resolve))
    const upstreamAddress = upstreamServer.address()
    const upstreamPort = typeof upstreamAddress === 'object' && upstreamAddress ? upstreamAddress.port : 0

    const config: EdcBffRuntimeConfig = {
      port: 0,
      auth: { mode: 'none', requiredRoles: [] },
      proxies: new Map([
        ['default', {
          id: 'default',
          managementUrl: `http://127.0.0.1:${upstreamPort}/management`,
          apiKey: 'TEST_API_KEY',
          apiKeyHeader: 'X-Api-Key',
          allowedCounterPartyAddresses: [partnerDspAddress(upstreamPort)],
          allowedDataPlaneAddresses: [`http://127.0.0.1:${upstreamPort}`],
          allowInsecureCounterPartyAddresses: true, // The mock partner and data plane listen on http://127.0.0.1
          readRoles: [],
          allowManagementWrites: false,
          managementWriteRoles: [],
          allowDataPush: false,
          dataPushRoles: [],
          requestTimeoutMs: 30_000,
          edrPollingAttempts: 30,
          edrPollingIntervalMs: 2000,
        }],
      ]),
    }

    server = createEdcBffServer(config)
    await new Promise<void>(resolve => server?.listen(0, '127.0.0.1', resolve))
    const address = server.address()
    const port = typeof address === 'object' && address ? address.port : 0

    const response = await fetch(`http://127.0.0.1:${port}/api/catena-x/edc/default/dtr/shell-descriptors`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        counterPartyId: 'TEST_PARTICIPANT_ID',
        counterPartyAddress: partnerDspAddress(upstreamPort),
        limit: 10,
      }),
    })
    expect(response.status).toBe(200)
    const payload = await response.json()
    expect(payload).toMatchObject({
      data: { result: [{ id: 'aas-1' }] },
      edc: {
        transferProcessId: 'transfer-1',
        assetId: 'dtr-asset',
        providerId: 'TEST_PARTICIPANT_ID',
        agreementId: 'agreement-1',
        contractNegotiationId: 'negotiation-1',
      },
    })
    expect(JSON.stringify(payload)).not.toContain('TEST_API_KEY')
    expect(JSON.stringify(payload)).not.toContain('TEST_EDR_AUTHORIZATION')
  })

  it('serves Submodels through the EDC flow without exposing secrets', async () => {
    upstreamServer = createHttpServer((request, response) => {
      response.setHeader('Content-Type', 'application/json')

      if (request.url === dspVersionUrl) {
        response.end(JSON.stringify(dspVersions))
        return
      }

      if (request.url === '/management/v3/catalog/request') {
        response.end(JSON.stringify({
          'dspace:participantId': 'TEST_PARTICIPANT_ID',
          'dcat:dataset': {
            '@id': 'submodel-asset',
            'odrl:hasPolicy': {
              '@id': 'offer-submodel',
              '@type': 'odrl:Offer',
              'odrl:permission': [],
            },
          },
        }))
        return
      }

      if (request.url === '/management/v3/edrs') {
        response.end(JSON.stringify({ '@id': 'submodel-negotiation-1' }))
        return
      }

      if (request.url === '/management/v3/edrs/request') {
        response.end(JSON.stringify([{
          transferProcessId: 'submodel-transfer-1',
          assetId: 'submodel-asset',
          providerId: 'TEST_PARTICIPANT_ID',
          agreementId: 'submodel-agreement-1',
        }]))
        return
      }

      if (request.url === '/management/v3/edrs/submodel-transfer-1/dataaddress?auto_refresh=true') {
        const address = upstreamServer?.address()
        const port = typeof address === 'object' && address ? address.port : 0
        response.end(JSON.stringify({
          endpoint: `http://127.0.0.1:${port}/api/public`,
          authorization: 'TEST_SUBMODEL_AUTHORIZATION',
        }))
        return
      }

      if (request.url === '/api/public/submodel/data') {
        expect(request.headers.authorization).toBe('TEST_SUBMODEL_AUTHORIZATION')
        response.end(JSON.stringify({
          id: 'urn:example:submodel:1',
          submodelElements: [{ modelType: 'Property', idShort: 'temperature', value: '20' }],
        }))
        return
      }

      response.statusCode = 404
      response.end(JSON.stringify({ error: 'not found' }))
    })
    await new Promise<void>(resolve => upstreamServer?.listen(0, '127.0.0.1', resolve))
    const upstreamAddress = upstreamServer.address()
    const upstreamPort = typeof upstreamAddress === 'object' && upstreamAddress ? upstreamAddress.port : 0

    const config: EdcBffRuntimeConfig = {
      port: 0,
      auth: { mode: 'none', requiredRoles: [] },
      proxies: new Map([
        ['default', {
          id: 'default',
          managementUrl: `http://127.0.0.1:${upstreamPort}/management`,
          apiKey: 'TEST_API_KEY',
          apiKeyHeader: 'X-Api-Key',
          allowedCounterPartyAddresses: [partnerDspAddress(upstreamPort)],
          allowedDataPlaneAddresses: [`http://127.0.0.1:${upstreamPort}`],
          allowInsecureCounterPartyAddresses: true, // The mock partner and data plane listen on http://127.0.0.1
          readRoles: [],
          allowManagementWrites: false,
          managementWriteRoles: [],
          allowDataPush: false,
          dataPushRoles: [],
          requestTimeoutMs: 30_000,
          edrPollingAttempts: 30,
          edrPollingIntervalMs: 2000,
        }],
      ]),
    }

    server = createEdcBffServer(config)
    await new Promise<void>(resolve => server?.listen(0, '127.0.0.1', resolve))
    const address = server.address()
    const port = typeof address === 'object' && address ? address.port : 0
    const response = await fetch(`http://127.0.0.1:${port}/api/catena-x/edc/default/submodels/fetch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        counterPartyId: 'TEST_PARTICIPANT_ID',
        counterPartyAddress: partnerDspAddress(upstreamPort),
        submodelDescriptor: {
          endpoints: [{
            protocolInformation: {
              href: `http://old-data-plane.test:${upstreamPort}/api/public/submodel/data`,
              subprotocol: 'DSP',
              subprotocolBody: `id=submodel-asset;dspEndpoint=${partnerDspAddress(upstreamPort)}`,
            },
          }],
        },
      }),
    })
    expect(response.status).toBe(200)
    const payload = await response.json()
    expect(payload).toMatchObject({
      data: {
        id: 'urn:example:submodel:1',
        submodelElements: [{ idShort: 'temperature' }],
      },
      edc: {
        transferProcessId: 'submodel-transfer-1',
        assetId: 'submodel-asset',
        providerId: 'TEST_PARTICIPANT_ID',
        agreementId: 'submodel-agreement-1',
        contractNegotiationId: 'submodel-negotiation-1',
      },
    })
    expect(JSON.stringify(payload)).not.toContain('TEST_API_KEY')
    expect(JSON.stringify(payload)).not.toContain('TEST_SUBMODEL_AUTHORIZATION')
  })

  it('returns the messages of a refused EDC request as error details', async () => {
    upstreamServer = createHttpServer((_request, response) => {
      response.statusCode = 502
      response.setHeader('Content-Type', 'application/json')
      response.end(JSON.stringify([{
        message: 'Counter-party returned 400 for the catalog request',
        type: 'BadGateway',
        path: null,
        invalidValue: null,
      }]))
    })
    await new Promise<void>(resolve => upstreamServer?.listen(0, '127.0.0.1', resolve))
    const upstreamAddress = upstreamServer.address()
    const upstreamPort = typeof upstreamAddress === 'object' && upstreamAddress ? upstreamAddress.port : 0
    const baseUrl = await startBffServer(upstreamPort, [partnerDspAddress(upstreamPort)], { allowInsecureCounterPartyAddresses: true })

    const response = await fetch(`${baseUrl}/submodels/fetch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        counterPartyId: 'TEST_PARTICIPANT_ID',
        href: 'https://data-plane.test/submodel',
        subprotocolBody: `id=submodel-asset;dspEndpoint=${partnerDspAddress(upstreamPort)}`,
      }),
    })
    expect(response.status).toBe(502)
    const payload = await response.json()
    expect(payload).toMatchObject({
      error: 'Catalog request failed (502)',
      code: 'CATALOG_REQUEST_FAILED',
      details: 'Counter-party returned 400 for the catalog request',
    })
  })

  it('answers a data plane body that is not valid JSON with 502 instead of blaming the request body', async () => {
    let dataPlaneStatus = 500
    let upstreamPort = 0
    upstreamServer = createHttpServer((request, response) => {
      request.resume()
      request.on('end', () => {
        const managementResponses: Record<string, unknown> = {
          [dspVersionUrl]: dspVersions,
          '/management/v3/catalog/request': {
            'dspace:participantId': 'TEST_PARTICIPANT_ID',
            'dcat:dataset': { '@id': 'data-asset', 'odrl:hasPolicy': { '@id': 'offer-data' } },
          },
          '/management/v3/edrs': { '@id': 'data-negotiation-1' },
          '/management/v3/edrs/request': [{ transferProcessId: 'data-transfer-1' }],
          '/management/v3/edrs/data-transfer-1/dataaddress?auto_refresh=true': {
            endpoint: `http://127.0.0.1:${upstreamPort}/api/public`,
            authorization: 'TEST_DATA_AUTHORIZATION',
          },
        }
        response.setHeader('Content-Type', 'application/json')
        if (request.url === '/api/public') {
          response.statusCode = dataPlaneStatus
          response.end('<html><body>Internal Server Error</body></html>')
          return
        }
        response.end(JSON.stringify(managementResponses[request.url ?? ''] ?? { error: 'unexpected request' }))
      })
    })
    await new Promise<void>(resolve => upstreamServer?.listen(0, '127.0.0.1', resolve))
    const upstreamAddress = upstreamServer.address()
    upstreamPort = typeof upstreamAddress === 'object' && upstreamAddress ? upstreamAddress.port : 0
    const baseUrl = await startBffServer(upstreamPort, [partnerDspAddress(upstreamPort)], {
      allowedDataPlaneAddresses: [`http://127.0.0.1:${upstreamPort}`],
    })
    const fetchDataThroughBff = () => fetch(`${baseUrl}/data/fetch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        counterPartyId: 'TEST_PARTICIPANT_ID',
        counterPartyAddress: partnerDspAddress(upstreamPort),
        assetId: 'data-asset',
      }),
    })

    const failedResponse = await fetchDataThroughBff()
    expect(failedResponse.status).toBe(502)
    await expect(failedResponse.json()).resolves.toMatchObject({
      error: 'Data plane fetch failed (500)',
      code: 'DATA_PLANE_FETCH_FAILED',
    })

    dataPlaneStatus = 200
    const invalidResponse = await fetchDataThroughBff()
    expect(invalidResponse.status).toBe(502)
    await expect(invalidResponse.json()).resolves.toMatchObject({
      error: 'Data plane fetch failed (invalid JSON response)',
      code: 'DATA_PLANE_FETCH_FAILED',
      details: 'The data plane answered with a JSON content type, but its body is not valid JSON.',
    })
  })

  it('pushes data larger than the limit of other requests through the data plane', async () => {
    let upstreamPort = 0
    const upstream = await startUpstreamServer(({ url }) => {
      switch (url) {
        case dspVersionUrl: {
          return dspVersions
        }
        case '/management/v3/catalog/request': {
          return {
            'dspace:participantId': 'TEST_PARTICIPANT_ID',
            'dcat:dataset': { '@id': 'push-asset', 'odrl:hasPolicy': { '@id': 'offer-push' } },
          }
        }
        case '/management/v3/edrs': {
          return { '@id': 'push-negotiation-1' }
        }
        case '/management/v3/edrs/request': {
          return [{ transferProcessId: 'push-transfer-1' }]
        }
        case '/management/v3/edrs/push-transfer-1/dataaddress?auto_refresh=true': {
          return { endpoint: `http://127.0.0.1:${upstreamPort}/api/public`, authorization: 'TEST_PUSH_AUTHORIZATION' }
        }
        case '/api/public': {
          return { received: true }
        }
        default: {
          return { error: 'unexpected request' }
        }
      }
    })
    upstreamPort = upstream.port
    const baseUrl = await startBffServer(upstream.port, [partnerDspAddress(upstreamPort)], {
      allowedDataPlaneAddresses: [`http://127.0.0.1:${upstreamPort}`],
      allowDataPush: true,
    })
    const data = { id: 'urn:example:submodel:1', description: 'x'.repeat(100 * 1024) }

    const response = await fetch(`${baseUrl}/data/push`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        counterPartyId: 'TEST_PARTICIPANT_ID',
        counterPartyAddress: partnerDspAddress(upstreamPort),
        assetId: 'push-asset',
        data,
      }),
    })
    expect(response.status).toBe(200)
    const payload = await response.json()
    expect(payload).toMatchObject({
      data: { received: true },
      edc: { assetId: 'push-asset', transferProcessId: 'push-transfer-1' },
    })
    expect(upstream.requests.find(request => request.url === '/api/public')?.body).toEqual(data)
    expect(JSON.stringify(payload)).not.toContain('TEST_PUSH_AUTHORIZATION')
  })

  it('stops a data push when the client closes the connection while the EDR is polled', async () => {
    let upstreamPort = 0
    let edrRequests = 0
    const upstream = await startUpstreamServer(({ url, body }) => {
      switch (url) {
        case dspVersionUrl: {
          return dspVersions
        }
        case '/management/v3/catalog/request': {
          return {
            'dspace:participantId': 'TEST_PARTICIPANT_ID',
            'dcat:dataset': { '@id': 'push-asset', 'odrl:hasPolicy': { '@id': 'offer-push' } },
          }
        }
        case '/management/v3/edrs': {
          return { '@id': 'push-negotiation-1' }
        }
        case '/management/v3/edrs/request': {
          if (JSON.stringify(body).includes('"operandLeft":"assetId"')) {
            return [] // No cached EDR of the asset
          }
          // The EDR shows up late, after the client is gone
          edrRequests++
          return edrRequests === 1 ? [] : [{ transferProcessId: 'push-transfer-1' }]
        }
        case '/management/v3/edrs/push-transfer-1/dataaddress?auto_refresh=true': {
          return { endpoint: `http://127.0.0.1:${upstreamPort}/api/public`, authorization: 'TEST_PUSH_AUTHORIZATION' }
        }
        case '/api/public': {
          return { received: true }
        }
        default: {
          return { error: 'unexpected request' }
        }
      }
    })
    upstreamPort = upstream.port
    const baseUrl = await startBffServer(upstream.port, [partnerDspAddress(upstreamPort)], {
      allowedDataPlaneAddresses: [`http://127.0.0.1:${upstreamPort}`],
      allowDataPush: true,
      edrPollingIntervalMs: 300,
    })
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const client = new AbortController()

    const push = fetch(`${baseUrl}/data/push`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        counterPartyId: 'TEST_PARTICIPANT_ID',
        counterPartyAddress: partnerDspAddress(upstreamPort),
        assetId: 'push-asset',
        data: { id: 'urn:example:submodel:1' },
      }),
      signal: client.signal,
    })
    await vi.waitFor(() => expect(edrRequests).toBe(1))
    client.abort()
    await expect(push).rejects.toMatchObject({ name: 'AbortError' })

    await vi.waitFor(() => expect(warn).toHaveBeenCalledWith(expect.stringContaining('the client closed the connection')))
    // Longer than the polling interval: the EDR is not polled again, and nothing is pushed
    await new Promise(resolve => setTimeout(resolve, 600))
    expect(edrRequests).toBe(1)
    expect(upstream.requests.map(request => request.url)).not.toContain('/api/public')
    warn.mockRestore()
  })

  it('refuses to push data unless allowed for the proxy, before negotiating', async () => {
    const upstream = await startUpstreamServer(() => ({ error: 'unexpected request' }))
    const baseUrl = await startBffServer(upstream.port, ['https://counterparty-dsp.test/api/v1/dsp'], {
      allowManagementWrites: true, // Management writes don't include pushing
      allowedDataPlaneAddresses: [`http://127.0.0.1:${upstream.port}`],
    })

    const response = await fetch(`${baseUrl}/data/push`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        counterPartyId: 'TEST_PARTICIPANT_ID',
        counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp',
        assetId: 'push-asset',
        data: { id: 'urn:example:submodel:1' },
      }),
    })

    expect(response.status).toBe(403)
    await expect(response.json()).resolves.toMatchObject({
      code: 'EDC_DATA_PUSH_DISABLED',
      status: 403,
    })
    expect(upstream.requests).toEqual([])
  })

  it('refuses to push data without one of the proxy\'s push roles in JWT auth mode, before negotiating', async () => {
    const signingKey = await createTestKeyPair('kid-1')
    const upstream = await startUpstreamServer(record => record.url === '/certs'
      ? { keys: [signingKey.jwk] }
      : { error: 'unexpected request' })
    const baseUrl = await startBffServer(upstream.port, ['https://counterparty-dsp.test/api/v1/dsp'], {
      auth: { mode: 'jwt', jwksUrl: `http://127.0.0.1:${upstream.port}/certs`, requiredRoles: [] },
      allowDataPush: true,
      dataPushRoles: ['edc-push'],
      allowManagementWrites: true,
      managementWriteRoles: ['edc-admin'], // A management write role doesn't include pushing
      allowedDataPlaneAddresses: [`http://127.0.0.1:${upstream.port}`],
    })

    const response = await fetch(`${baseUrl}/data/push`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${await createJwt(signingKey, { realm_access: { roles: ['edc-admin'] } })}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        counterPartyId: 'TEST_PARTICIPANT_ID',
        counterPartyAddress: 'https://counterparty-dsp.test/api/v1/dsp',
        assetId: 'push-asset',
        data: { id: 'urn:example:submodel:1' },
      }),
    })

    expect(response.status).toBe(403)
    await expect(response.json()).resolves.toMatchObject({
      code: 'EDC_DATA_PUSH_ROLE_MISSING',
      status: 403,
    })
    expect(upstream.requests.map(request => request.url)).toEqual(['/certs'])
  })
})
