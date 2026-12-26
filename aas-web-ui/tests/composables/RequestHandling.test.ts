// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockState = vi.hoisted(() => ({
  selectedInfrastructure: {
    id: 'infra-1',
    auth: { securityType: 'Bearer Token', bearerToken: { token: 'token-1' } },
    token: undefined,
  } as any,
  isLoginAvailable: true,
  authPrefix: 'Bearer',
  authDescriptionExemption: false,
}))

const mockDeps = vi.hoisted(() => ({
  dispatchSnackbar: vi.fn(),
  setAuthenticationStatusForInfrastructure: vi.fn(),
  login: vi.fn(),
  showLoginRequiredSnackbar: vi.fn(),
}))

vi.mock('@/store/NavigationStore', () => ({
  useNavigationStore: () => ({
    getSnackbar: { status: false },
    dispatchSnackbar: mockDeps.dispatchSnackbar,
  }),
}))

vi.mock('@/store/InfrastructureStore', () => ({
  useInfrastructureStore: () => ({
    get getSelectedInfrastructure () {
      return mockState.selectedInfrastructure
    },
    get getIsLoginAvailable () {
      return mockState.isLoginAvailable
    },
    setAuthenticationStatusForInfrastructure: mockDeps.setAuthenticationStatusForInfrastructure,
  }),
}))

vi.mock('@/store/EnvironmentStore', () => ({
  useEnvStore: () => ({
    getAuthorizationPrefix: mockState.authPrefix,
    getAuthorizationDescriptionEndpointExemption: mockState.authDescriptionExemption,
  }),
}))

vi.mock('@/composables/Auth/useAuth', () => ({
  useAuth: () => ({
    login: mockDeps.login,
    showLoginRequiredSnackbar: mockDeps.showLoginRequiredSnackbar,
  }),
}))

describe('RequestHandling.ts', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()

    mockState.selectedInfrastructure = {
      id: 'infra-1',
      auth: { securityType: 'Bearer Token', bearerToken: { token: 'token-1' } },
      token: undefined,
    }
    mockState.isLoginAvailable = true
    mockState.authPrefix = 'Bearer'
    mockState.authDescriptionExemption = false
  })

  it.each(['postRequest', 'putRequest', 'patchRequest', 'deleteRequest'] as const)(
    'uses instance error defaults for %s and preserves the failure payload', async method => {
      const data = { message: 'Invalid document' }
      global.fetch = vi.fn().mockImplementation(() => Promise.resolve(Response.json(data, {
        status: 400, headers: { 'Content-Type': 'application/json' },
      }))) as unknown as typeof fetch
      const { useRequestHandling } = await import('@/composables/RequestHandling')
      const requests = useRequestHandling({ suppressStatuses: [400] })
      const response = method === 'deleteRequest'
        ? await requests.deleteRequest('/draft', new Headers(), 'updating', false)
        : await requests[method]('/draft', '{}', new Headers(), 'updating', false)
      expect(response).toEqual(expect.objectContaining({ success: false, status: 400, data }))
      expect(mockDeps.dispatchSnackbar).not.toHaveBeenCalled()
    },
  )

  it('keeps instance defaults isolated and allows explicit per-request overrides', async () => {
    global.fetch = vi.fn().mockImplementation(() => Promise.resolve(new Response('{"message":"Invalid document"}', {
      status: 400, headers: { 'Content-Type': 'application/json' },
    }))) as unknown as typeof fetch
    const { useRequestHandling } = await import('@/composables/RequestHandling')
    const mutations = useRequestHandling({ suppressStatuses: [400] })
    const reads = useRequestHandling()

    await mutations.putRequest('/draft', '{}', new Headers(), 'updating', false)
    expect(mockDeps.dispatchSnackbar).not.toHaveBeenCalled()
    await reads.getRequest('/draft', 'reading', false)
    expect(mockDeps.dispatchSnackbar).toHaveBeenCalledOnce()

    mockDeps.dispatchSnackbar.mockClear()
    const response = await mutations.putRequest('/draft', '{}', new Headers(), 'updating', false, {})
    expect(response.data).toBeUndefined()
    expect(mockDeps.dispatchSnackbar).toHaveBeenCalledOnce()
  })

  it('shows setup guidance when a configured BaSyx component cannot be reached', async () => {
    global.fetch = vi.fn().mockRejectedValue(new TypeError('Load failed')) as unknown as typeof fetch
    const { useRequestHandling } = await import('@/composables/RequestHandling')

    const response = await useRequestHandling().getRequest('/shells', 'Checking repository availability', false, new Headers(), { connectionCheck: 'AASRepo' })

    expect(response).toMatchObject({ success: false, failureKind: 'network' })

    expect(mockDeps.dispatchSnackbar).toHaveBeenCalledWith(expect.objectContaining({
      baseError: 'Unable to connect to the configured BaSyx environment.',
      extendedError: expect.stringContaining('Make sure the corresponding BaSyx component is running'),
      kind: 'network-error',
      infrastructureId: 'infra-1',
      networkRequest: { url: '/shells', operation: 'connection-check', component: 'AASRepo' },
    }))
    expect(mockDeps.dispatchSnackbar).toHaveBeenCalledWith(expect.objectContaining({
      extendedError: expect.stringContaining('AAS Repository URL could not be reached.'),
    }))
    expect(mockDeps.dispatchSnackbar).toHaveBeenCalledWith(expect.objectContaining({
      extendedError: expect.stringContaining('Technical details: Load failed'),
    }))
    expect(mockDeps.dispatchSnackbar).not.toHaveBeenCalledWith(expect.objectContaining({
      text: expect.stringContaining('TypeError: Load failed'),
    }))
  })

  it('identifies ordinary GET network failures with their owning infrastructure', async () => {
    global.fetch = vi.fn().mockRejectedValue(new TypeError('Load failed')) as unknown as typeof fetch
    const { useRequestHandling } = await import('@/composables/RequestHandling')

    const response = await useRequestHandling().getRequest('/shells', 'loading AAS list', false)

    expect(response).toMatchObject({ success: false, failureKind: 'network' })

    expect(mockDeps.dispatchSnackbar).toHaveBeenCalledWith(expect.objectContaining({
      text: expect.stringContaining('TypeError: Load failed'),
      kind: 'network-error',
      infrastructureId: 'infra-1',
      networkRequest: { url: '/shells', operation: 'read' },
    }))
  })

  it('does not classify a GET as a connection check based on its display context', async () => {
    global.fetch = vi.fn().mockRejectedValue(new TypeError('Load failed')) as unknown as typeof fetch
    const { useRequestHandling } = await import('@/composables/RequestHandling')
    await useRequestHandling().getRequest('/companies', 'Connecting to Company Lookup URL', false)
    expect(mockDeps.dispatchSnackbar).toHaveBeenCalledWith(expect.objectContaining({
      networkRequest: { url: '/companies', operation: 'read' },
      text: expect.stringContaining('TypeError: Load failed'),
    }))
  })

  it('keeps isolated draft checks outside setup coverage even for the saved infrastructure and endpoint', async () => {
    global.fetch = vi.fn().mockRejectedValue(new TypeError('Load failed')) as unknown as typeof fetch
    const { useRequestHandling } = await import('@/composables/RequestHandling')
    await useRequestHandling().getRequest('/shells', 'Connecting to AAS Repository URL', false, new Headers(), {
      connectionCheck: 'AASRepo',
    }, 'auto', {
      infrastructure: mockState.selectedInfrastructure,
      isolateAuthenticationFailures: true,
    })
    expect(mockDeps.dispatchSnackbar).toHaveBeenCalledWith(expect.objectContaining({
      kind: 'network-error', infrastructureId: 'infra-1', text: expect.stringContaining('TypeError: Load failed'),
    }))
    expect(mockDeps.dispatchSnackbar.mock.calls[0][0]).not.toHaveProperty('networkRequest')
  })

  it.each(['postRequest', 'putRequest', 'patchRequest', 'deleteRequest'] as const)(
    'keeps %s network failures outside setup-banner GET coverage', async method => {
      global.fetch = vi.fn().mockRejectedValue(new TypeError('Load failed')) as unknown as typeof fetch
      const { useRequestHandling } = await import('@/composables/RequestHandling')
      const requests = useRequestHandling()
      await (method === 'deleteRequest'
        ? requests.deleteRequest('/shells', new Headers(), 'deleting shell', false)
        : requests[method]('/shells', '{}', new Headers(), 'updating shell', false))
      expect(mockDeps.dispatchSnackbar).toHaveBeenCalledWith(expect.objectContaining({ kind: 'network-error' }))
      expect(mockDeps.dispatchSnackbar.mock.calls[0][0]).not.toHaveProperty('networkRequest')
    },
  )

  it('keeps malformed connection responses as response errors', async () => {
    global.fetch = vi.fn().mockResolvedValue(new Response('{ malformed JSON', {
      headers: { 'Content-Type': 'application/json' },
    })) as unknown as typeof fetch
    const { useRequestHandling } = await import('@/composables/RequestHandling')

    const response = await useRequestHandling().getRequest('/shells', 'Connecting to AAS Repository URL', false)

    expect(response).toMatchObject({ success: false, failureKind: 'invalid-response' })

    expect(mockDeps.dispatchSnackbar).toHaveBeenCalledWith(expect.objectContaining({
      text: expect.stringContaining('SyntaxError'),
    }))
    expect(mockDeps.dispatchSnackbar).not.toHaveBeenCalledWith(expect.objectContaining({ kind: 'network-error' }))
    expect(mockDeps.dispatchSnackbar).not.toHaveBeenCalledWith(expect.objectContaining({
      baseError: 'Unable to connect to the configured BaSyx environment.',
    }))
  })

  it('keeps local connection configuration failures as configuration errors', async () => {
    global.fetch = vi.fn()
    mockState.selectedInfrastructure = { id: 'infra-1', auth: { securityType: 'Custom Header' } }
    const { useRequestHandling } = await import('@/composables/RequestHandling')

    const response = await useRequestHandling().getRequest('/shells', 'Connecting to AAS Repository URL', false)

    expect(response).toMatchObject({ success: false, failureKind: 'configuration' })
    expect(global.fetch).not.toHaveBeenCalled()

    expect(mockDeps.dispatchSnackbar).toHaveBeenCalledWith(expect.objectContaining({
      text: expect.stringContaining('Invalid custom header configuration'),
    }))
    expect(mockDeps.dispatchSnackbar).not.toHaveBeenCalledWith(expect.objectContaining({ kind: 'network-error' }))
    expect(mockDeps.dispatchSnackbar).not.toHaveBeenCalledWith(expect.objectContaining({
      baseError: 'Unable to connect to the configured BaSyx environment.',
    }))
  })

  it('keeps invalid bearer headers as local configuration failures', async () => {
    global.fetch = vi.fn()
    mockState.selectedInfrastructure.auth.bearerToken.token = 'first\nsecond'
    const { useRequestHandling } = await import('@/composables/RequestHandling')

    const response = await useRequestHandling().getRequest('/shells', 'Connecting to AAS Repository URL', false)

    expect(response).toMatchObject({ success: false, failureKind: 'configuration' })
    expect(global.fetch).not.toHaveBeenCalled()
    expect(mockDeps.dispatchSnackbar).toHaveBeenCalledOnce()
    expect(mockDeps.dispatchSnackbar).toHaveBeenCalledWith(expect.objectContaining({
      text: expect.stringContaining('TypeError'),
    }))
    expect(mockDeps.dispatchSnackbar).not.toHaveBeenCalledWith(expect.objectContaining({ kind: 'network-error' }))
    expect(mockDeps.dispatchSnackbar).not.toHaveBeenCalledWith(expect.objectContaining({
      baseError: 'Unable to connect to the configured BaSyx environment.',
    }))
  })

  it('rejects credentials embedded in a trusted endpoint as configuration errors without exposing them', async () => {
    global.fetch = vi.fn()
    mockState.selectedInfrastructure.components = { AASRepo: { url: 'https://aas.example' } }
    const { useRequestHandling } = await import('@/composables/RequestHandling')
    const requests = useRequestHandling()
    const target = 'https://user:password@aas.example/shells'

    const response = await requests.getRequest(target, 'Connecting to AAS Repository URL', false)

    expect(response).toMatchObject({ success: false, failureKind: 'configuration' })
    expect(global.fetch).not.toHaveBeenCalled()
    expect(mockDeps.dispatchSnackbar).toHaveBeenCalledOnce()
    expect(mockDeps.dispatchSnackbar).toHaveBeenCalledWith(expect.objectContaining({
      text: expect.stringContaining('Credentials in endpoint URLs are not supported. Use the infrastructure authentication settings.'),
    }))
    expect(mockDeps.dispatchSnackbar).not.toHaveBeenCalledWith(expect.objectContaining({ kind: 'network-error' }))
    expect(mockDeps.dispatchSnackbar).not.toHaveBeenCalledWith(expect.objectContaining({
      baseError: 'Unable to connect to the configured BaSyx environment.',
    }))
    const reportedError = JSON.stringify(mockDeps.dispatchSnackbar.mock.calls) + requests.consumeLastRequestFailureDetails()
    expect(reportedError).not.toContain(target)
    expect(reportedError).not.toContain('user:password')
    expect(reportedError).not.toContain('password')
  })

  it('keeps response body TypeErrors as response errors', async () => {
    const response = new Response('{"result":[]}', {
      headers: { 'Content-Type': 'application/json' },
    })
    vi.spyOn(response, 'text').mockRejectedValue(new TypeError('Failed to decode response body'))
    global.fetch = vi.fn().mockResolvedValue(response) as unknown as typeof fetch
    const { useRequestHandling } = await import('@/composables/RequestHandling')

    const result = await useRequestHandling().getRequest('/shells', 'Connecting to AAS Repository URL', false)

    expect(result).toMatchObject({ success: false, failureKind: 'invalid-response' })
    expect(mockDeps.dispatchSnackbar).toHaveBeenCalledWith(expect.objectContaining({
      text: expect.stringContaining('Failed to decode response body'),
    }))
    expect(mockDeps.dispatchSnackbar).not.toHaveBeenCalledWith(expect.objectContaining({ kind: 'network-error' }))
    expect(mockDeps.dispatchSnackbar).not.toHaveBeenCalledWith(expect.objectContaining({
      baseError: 'Unable to connect to the configured BaSyx environment.',
    }))
  })

  it.each([401, 403, 500])('preserves HTTP %s connection failures without classifying them as network failures', async status => {
    global.fetch = vi.fn().mockResolvedValue(Response.json({ message: 'Service request failed' }, { status })) as unknown as typeof fetch
    const { useRequestHandling } = await import('@/composables/RequestHandling')

    const response = await useRequestHandling().getRequest('/shells', 'Connecting to AAS Repository URL', false)

    expect(response).toMatchObject({ success: false, status, raw: expect.any(Response) })
    expect(response).not.toHaveProperty('failureKind')
    expect(mockDeps.dispatchSnackbar).not.toHaveBeenCalledWith(expect.objectContaining({ kind: 'network-error' }))
    expect(mockDeps.dispatchSnackbar).not.toHaveBeenCalledWith(expect.objectContaining({
      baseError: 'Unable to connect to the configured BaSyx environment.',
    }))
  })

  it.each(['{ "value": 1 }\n', '{ malformed JSON', '', 'false'])('preserves attachment bytes in blob mode: %s', async source => {
    global.fetch = vi.fn().mockResolvedValue(new Response(source, {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })) as unknown as typeof fetch
    const { useRequestHandling } = await import('@/composables/RequestHandling')
    const response = await useRequestHandling().getRequest('/attachment', 'previewing', true, new Headers(), {}, 'blob')
    expect(response.success).toBe(true)
    expect(await response.data.text()).toBe(source)
  })

  it('keeps JSON parsing as the default and preserves error handling in blob mode', async () => {
    global.fetch = vi.fn()
      .mockResolvedValueOnce(new Response('{"value":1}', { headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(new Response('{"message":"Forbidden"}', { status: 403, headers: { 'Content-Type': 'application/json' } })) as unknown as typeof fetch
    const { useRequestHandling } = await import('@/composables/RequestHandling')
    const { getRequest } = useRequestHandling()
    expect((await getRequest('/data', 'loading', true)).data).toEqual({ value: 1 })
    expect(await getRequest('/attachment', 'previewing', true, new Headers(), {}, 'blob')).toMatchObject({ success: false, status: 403 })
  })

  it('handles 401 with authentication-required snackbar and infra auth reset', async () => {
    global.fetch = vi.fn().mockResolvedValue(
      new Response('', {
        status: 401,
        statusText: 'Unauthorized',
      }),
    ) as unknown as typeof fetch

    const { useRequestHandling } = await import('@/composables/RequestHandling')
    const { deleteRequest } = useRequestHandling()

    const response = await deleteRequest('/api/submodels/1', new Headers(), 'deleting Submodel', false)

    expect(response).toEqual(expect.objectContaining({ success: false, status: 401, raw: expect.any(Response) }))
    expect(mockDeps.setAuthenticationStatusForInfrastructure).toHaveBeenCalledWith('infra-1', false)
    expect(mockDeps.showLoginRequiredSnackbar).toHaveBeenCalledOnce()
  })

  it('handles 403 with dedicated forbidden snackbar and no login action', async () => {
    global.fetch = vi.fn().mockResolvedValue(
      new Response('', {
        status: 403,
        statusText: 'Forbidden',
      }),
    ) as unknown as typeof fetch

    const { useRequestHandling } = await import('@/composables/RequestHandling')
    const { deleteRequest, consumeLastRequestFailureStatus } = useRequestHandling()

    const response = await deleteRequest('/api/submodels/1', new Headers(), 'deleting Submodel', false)

    expect(response).toEqual(expect.objectContaining({ success: false, status: 403, raw: expect.any(Response) }))
    expect(consumeLastRequestFailureStatus()).toBe(403)
    expect(consumeLastRequestFailureStatus()).toBeUndefined()
    expect(mockDeps.setAuthenticationStatusForInfrastructure).not.toHaveBeenCalled()
    expect(mockDeps.dispatchSnackbar).toHaveBeenCalledWith(
      expect.objectContaining({
        color: 'warning',
        baseError: 'Access denied!',
        extendedError: 'You are not allowed to perform this action.',
      }),
    )
  })

  it('keeps the general text for a 403 of a client without formatErrorDetails, e.g. a Spring error body', async () => {
    global.fetch = vi.fn().mockResolvedValue(
      Response.json({
        timestamp: '2026-12-08T12:00:00.000+00:00',
        status: 403,
        error: 'Forbidden',
        path: '/shells',
      }, { status: 403 }),
    ) as unknown as typeof fetch

    const { useRequestHandling } = await import('@/composables/RequestHandling')
    const { getRequest } = useRequestHandling()

    const response = await getRequest('/shells', 'fetching AAS', false)

    expect(response).toEqual(expect.objectContaining({ success: false, status: 403 }))
    expect(mockDeps.dispatchSnackbar).toHaveBeenCalledWith(expect.objectContaining({
      baseError: 'Access denied!',
      extendedError: 'You are not allowed to perform this action.',
    }))
  })

  it('shows the reason of a 403 from the response body for a client with formatErrorDetails, e.g. the missing role', async () => {
    global.fetch = vi.fn().mockResolvedValue(
      Response.json({
        error: 'EDC proxy read role missing',
        status: 403,
        code: 'EDC_PROXY_READ_ROLE_MISSING',
        details: 'Using the EDC proxy "tenant-b" needs one of its readRoles.',
      }, { status: 403 }),
    ) as unknown as typeof fetch

    const { useRequestHandling } = await import('@/composables/RequestHandling')
    // Like the EDC client, which knows the error format of its server
    const { getRequest } = useRequestHandling({ formatErrorDetails: () => undefined })

    const response = await getRequest('/api/catena-x/edc/tenant-b/status', 'fetching EDC proxy status', true)

    expect(response).toEqual(expect.objectContaining({ success: false, status: 403 }))
    expect(mockDeps.dispatchSnackbar).toHaveBeenCalledWith(expect.objectContaining({
      color: 'warning',
      baseError: 'Access denied!',
      extendedError: expect.stringContaining('Code: EDC_PROXY_READ_ROLE_MISSING'),
    }))
    expect(mockDeps.dispatchSnackbar).toHaveBeenCalledWith(expect.objectContaining({
      extendedError: expect.stringContaining('Details: Using the EDC proxy "tenant-b" needs one of its readRoles.'),
    }))
  })

  it.each([
    ['GET', 'getRequest'],
    ['POST', 'postRequest'],
    ['PUT', 'putRequest'],
    ['PATCH', 'patchRequest'],
    ['DELETE', 'deleteRequest'],
  ] as const)('preserves status and headers for empty %s error responses', async (_method, requestName) => {
    global.fetch = vi.fn().mockResolvedValue(
      new Response(null, {
        status: 412,
        headers: { ETag: '"revision-2"' },
      }),
    ) as unknown as typeof fetch

    const { useRequestHandling } = await import('@/composables/RequestHandling')
    const requests = useRequestHandling()
    const headers = new Headers()
    const options = { suppressStatuses: [412] }
    let response
    switch (requestName) {
      case 'getRequest': {
        response = await requests.getRequest('/resource', 'loading', true, headers, options)
        break
      }
      case 'deleteRequest': {
        response = await requests.deleteRequest('/resource', headers, 'updating', true, options)
        break
      }
      case 'postRequest': {
        response = await requests.postRequest('/resource', '{}', headers, 'updating', true, false, options)
        break
      }
      default: {
        response = await requests[requestName]('/resource', '{}', headers, 'updating', true, options)
      }
    }

    expect(response).toEqual(expect.objectContaining({ success: false, status: 412, raw: expect.any(Response) }))
    expect(response.raw.headers.get('ETag')).toBe('"revision-2"')
  })

  it('treats a BaSyx Go 403 error payload without an OAuth token as a login-required response', async () => {
    mockState.selectedInfrastructure = {
      id: 'infra-1',
      auth: {
        securityType: 'OAuth2',
        oauth2: {
          authFlow: 'auth-code',
        },
      },
      token: undefined,
    }

    global.fetch = vi.fn().mockResolvedValue(
      Response.json(
        [{
          code: 403,
          messageType: 'Error',
          correlationId: 'Middleware-403-Rules-Forbidden-Denied',
          text: 'access denied',
        }],
        {
          status: 403,
          statusText: 'Forbidden',
          headers: { 'Content-Type': 'application/json' },
        },
      ),
    ) as unknown as typeof fetch

    const { useRequestHandling } = await import('@/composables/RequestHandling')
    const { getRequest } = useRequestHandling()

    const response = await getRequest('/api/shell-descriptors/old-aas', 'retrieving AAS Descriptor', false)

    expect(response).toEqual(expect.objectContaining({ success: false, status: 403 }))
    expect(mockDeps.setAuthenticationStatusForInfrastructure).toHaveBeenCalledWith('infra-1', false)
    expect(mockDeps.showLoginRequiredSnackbar).toHaveBeenCalledOnce()
  })

  it('shows the login prompt again after switching away from and back to an unauthenticated OAuth infrastructure', async () => {
    const oauthInfrastructure = {
      id: 'infra-secured',
      auth: {
        securityType: 'OAuth2',
        oauth2: {
          authFlow: 'auth-code',
        },
      },
      token: undefined,
    }

    global.fetch = vi.fn()
      .mockResolvedValueOnce(
        Response.json([{ code: 403, text: 'access denied' }], {
          status: 403,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        Response.json({}, {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        Response.json([{ code: 403, text: 'access denied' }], {
          status: 403,
          headers: { 'Content-Type': 'application/json' },
        }),
      ) as unknown as typeof fetch

    const { useRequestHandling } = await import('@/composables/RequestHandling')

    mockState.selectedInfrastructure = oauthInfrastructure
    await useRequestHandling().getRequest('/secured/shells', 'retrieving AAS list', false)

    mockState.selectedInfrastructure = {
      id: 'infra-local',
      auth: { securityType: 'No Authentication' },
      token: undefined,
    }
    await useRequestHandling().getRequest('/local/description', 'connecting to AAS Environment', true)

    mockState.selectedInfrastructure = oauthInfrastructure
    await useRequestHandling().getRequest('/secured/shells', 'retrieving AAS list', false)

    expect(mockDeps.showLoginRequiredSnackbar).toHaveBeenCalledTimes(2)
  })

  it('does not apply a late authentication failure to a newly selected infrastructure', async () => {
    mockState.selectedInfrastructure = {
      id: 'infra-old',
      auth: { securityType: 'OAuth2', oauth2: { authFlow: 'auth-code' } },
      token: undefined,
    }

    let resolveRequest!: (response: Response) => void
    global.fetch = vi.fn().mockReturnValue(new Promise<Response>(resolve => {
      resolveRequest = resolve
    })) as unknown as typeof fetch

    const { useRequestHandling } = await import('@/composables/RequestHandling')
    const pendingRequest = useRequestHandling().getRequest('/old/shells', 'retrieving AAS list', false)

    mockState.selectedInfrastructure = {
      id: 'infra-new',
      auth: { securityType: 'OAuth2', oauth2: { authFlow: 'auth-code' } },
      token: undefined,
    }
    resolveRequest(Response.json([{ code: 403, text: 'access denied' }], {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
    }))

    await pendingRequest

    expect(mockDeps.setAuthenticationStatusForInfrastructure).not.toHaveBeenCalled()
    expect(mockDeps.showLoginRequiredSnackbar).not.toHaveBeenCalled()
  })

  it('returns structured status for non-auth failures and keeps generic error snackbar', async () => {
    global.fetch = vi.fn().mockResolvedValue(
      new Response('', {
        status: 500,
        statusText: 'Internal Server Error',
      }),
    ) as unknown as typeof fetch

    const { useRequestHandling } = await import('@/composables/RequestHandling')
    const { deleteRequest } = useRequestHandling()

    const response = await deleteRequest('/api/submodels/1', new Headers(), 'deleting Submodel', false)

    expect(response).toEqual(expect.objectContaining({ success: false, status: 500, raw: expect.any(Response) }))
    expect(mockDeps.dispatchSnackbar).toHaveBeenCalledWith(
      expect.objectContaining({
        color: 'error',
      }),
    )
  })

  it('suppresses only an explicitly expected 404 while retaining its structured result', async () => {
    global.fetch = vi.fn().mockResolvedValue(
      Response.json([{ code: 404, text: 'Submodel Descriptor not found' }], {
        status: 404,
        statusText: 'Not Found',
        headers: { 'Content-Type': 'application/json' },
      }),
    ) as unknown as typeof fetch

    const { useRequestHandling } = await import('@/composables/RequestHandling')
    const { getRequest, consumeLastRequestFailureStatus } = useRequestHandling()

    const response = await getRequest(
      '/api/submodel-descriptors/hidden',
      'retrieving SM Descriptor',
      false,
      new Headers(),
      { suppressStatuses: [404] },
    )

    expect(response).toEqual(expect.objectContaining({ success: false, status: 404 }))
    expect(consumeLastRequestFailureStatus()).toBe(404)
    expect(mockDeps.dispatchSnackbar).not.toHaveBeenCalled()
  })

  it('continues to report a normal 404 when the caller has not marked it as expected', async () => {
    global.fetch = vi.fn().mockResolvedValue(
      Response.json([{ code: 404, text: 'Submodel Descriptor not found' }], {
        status: 404,
        statusText: 'Not Found',
        headers: { 'Content-Type': 'application/json' },
      }),
    ) as unknown as typeof fetch

    const { useRequestHandling } = await import('@/composables/RequestHandling')
    const { getRequest } = useRequestHandling()

    await getRequest('/api/submodel-descriptors/missing', 'retrieving SM Descriptor', false)

    expect(mockDeps.dispatchSnackbar).toHaveBeenCalledWith(
      expect.objectContaining({
        color: 'error',
        baseError: 'Error retrieving SM Descriptor!',
      }),
    )
  })

  it('treats PUT array error payload with code 403 as failure', async () => {
    global.fetch = vi.fn().mockResolvedValue(
      Response.json([{ code: 403, text: 'Forbidden' }], {
        status: 200,
        statusText: 'OK',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': '36',
        },
      }),
    ) as unknown as typeof fetch

    const { useRequestHandling } = await import('@/composables/RequestHandling')
    const { putRequest, consumeLastRequestFailureStatus } = useRequestHandling()

    const response = await putRequest('/api/sme/1', '{}', new Headers(), 'updating Submodel Element', false)

    expect(response).toEqual(expect.objectContaining({ success: false, status: 403, raw: expect.any(Response) }))
    expect(consumeLastRequestFailureStatus()).toBe(403)
    expect(mockDeps.dispatchSnackbar).toHaveBeenCalledWith(
      expect.objectContaining({
        color: 'warning',
        baseError: 'Access denied!',
      }),
    )
  })

  it('stores backend payload details for follow-up UI messaging', async () => {
    global.fetch = vi.fn().mockResolvedValue(
      Response.json(
        [
          {
            messageType: 'Error',
            text: 'access denied',
            code: '403',
            correlationId: 'Middleware-403-Rules-Forbidden-Denied',
            timestamp: '2026-04-02T07:12:28Z',
          },
        ],
        {
          status: 200,
          statusText: 'OK',
          headers: {
            'Content-Type': 'application/json',
            'Content-Length': '171',
          },
        },
      ),
    ) as unknown as typeof fetch

    const { useRequestHandling } = await import('@/composables/RequestHandling')
    const { postRequest, consumeLastRequestFailureStatus, consumeLastRequestFailureDetails } = useRequestHandling()

    const response = await postRequest('/api/submodels', '{}', new Headers(), 'creating Submodel', false)

    expect(response).toEqual(expect.objectContaining({ success: false, status: 403, raw: expect.any(Response) }))
    expect(consumeLastRequestFailureStatus()).toBe(403)
    const details = consumeLastRequestFailureDetails()
    expect(details).toContain('Status: 403')
    expect(details).toContain('Message Type: Error')
    expect(details).toContain('Text: access denied')
    expect(details).toContain('Correlation ID: Middleware-403-Rules-Forbidden-Denied')
    expect(consumeLastRequestFailureDetails()).toBeUndefined()
  })

  it.each(['getRequest', 'postRequest', 'putRequest', 'patchRequest', 'deleteRequest'] as const)(
    'preserves all BaSyx Go Result messages for %s', async method => {
      const messages = [{
        code: '500', messageType: 'Error', text: 'Repository write failed',
        correlationId: 'SMREPO-500-PutSubmodel-InternalServerError-Write', timestamp: '2026-11-11T16:29:44Z',
      }, { code: '500', messageType: 'Error', text: 'Storage is unavailable' }]
      global.fetch = vi.fn().mockResolvedValue(Response.json({ messages }, { status: 500 }))
      const { useRequestHandling } = await import('@/composables/RequestHandling')
      const requests = useRequestHandling()
      const response = method === 'getRequest'
        ? await requests.getRequest('/api/submodels', 'reading', false)
        : (method === 'deleteRequest'
            ? await requests.deleteRequest('/api/submodels', new Headers(), 'deleting', false)
            : await requests[method]('/api/submodels', '{}', new Headers(), 'writing', false))
      expect(response).toMatchObject({ success: false, status: 500 })
      expect(requests.consumeLastRequestFailureStatus()).toBe(500)
      const details = requests.consumeLastRequestFailureDetails()
      expect(details).toContain('Status: 500')
      expect(details).toContain('Message Type: Error')
      expect(details).toContain('Text: Repository write failed')
      expect(details).toContain('Text: Storage is unavailable')
      expect(details).toContain('Correlation ID: SMREPO-500-PutSubmodel-InternalServerError-Write')
      expect(details).toContain('Timestamp:')
      expect(mockDeps.dispatchSnackbar).toHaveBeenCalledWith(expect.objectContaining({ extendedError: details }))
    },
  )

  it('preserves every message in a Java error array too', async () => {
    global.fetch = vi.fn().mockResolvedValue(Response.json([
      { code: 400, text: 'Invalid shell' }, { code: 400, text: 'Missing asset kind' },
    ], { status: 400 }))
    const { useRequestHandling } = await import('@/composables/RequestHandling')
    const requests = useRequestHandling()
    await requests.postRequest('/api/shells', '{}', new Headers(), 'creating', true)
    expect(requests.consumeLastRequestFailureDetails()).toContain('Text: Missing asset kind')
  })

  it('treats HTTP 409 JSON response without payload code as failure', async () => {
    global.fetch = vi.fn().mockResolvedValue(
      Response.json(
        { message: 'Submodel already exists' },
        {
          status: 409,
          statusText: 'Conflict',
          headers: {
            'Content-Type': 'application/json',
            'Content-Length': '37',
          },
        },
      ),
    ) as unknown as typeof fetch

    const { useRequestHandling } = await import('@/composables/RequestHandling')
    const { postRequest, consumeLastRequestFailureStatus } = useRequestHandling()

    const response = await postRequest('/api/submodels', '{}', new Headers(), 'creating Submodel', true)

    expect(response).toEqual(expect.objectContaining({ success: false, status: 409, raw: expect.any(Response) }))
    expect(consumeLastRequestFailureStatus()).toBe(409)
  })

  it('stores object error payload details from BFF responses', async () => {
    global.fetch = vi.fn().mockResolvedValue(
      Response.json(
        {
          error: 'Route not found',
          status: 404,
          code: 'ROUTE_NOT_FOUND',
          method: 'POST',
          path: '/api/catena-x/edc/default/submodels/fetch',
        },
        {
          status: 404,
          statusText: 'Not Found',
          headers: {
            'Content-Type': 'application/json',
            'Content-Length': '156',
          },
        },
      ),
    ) as unknown as typeof fetch

    const { useRequestHandling } = await import('@/composables/RequestHandling')
    const { postRequest, consumeLastRequestFailureDetails, consumeLastRequestFailureStatus } = useRequestHandling()

    const response = await postRequest('/api/catena-x/edc/default/submodels/fetch', '{}', new Headers(), 'fetching Submodel', true)

    expect(response).toEqual(expect.objectContaining({ success: false, status: 404, raw: expect.any(Response) }))
    expect(consumeLastRequestFailureStatus()).toBe(404)
    const details = consumeLastRequestFailureDetails()
    expect(details).toContain('Status: 404')
    expect(details).toContain('Code: ROUTE_NOT_FOUND')
    expect(details).toContain('Message: Route not found')
    expect(details).toContain('Route: POST /api/catena-x/edc/default/submodels/fetch')
  })

  it('stores the EDC messages of a BFF error payload as details', async () => {
    global.fetch = vi.fn().mockResolvedValue(Response.json(
      {
        error: 'Catalog request failed (502)',
        status: 502,
        code: 'CATALOG_REQUEST_FAILED',
        details: 'Counter-party returned 400 for the catalog request',
        method: 'POST',
        path: '/api/catena-x/edc/default/submodels/fetch',
      },
      { status: 502, headers: { 'Content-Type': 'application/json' } },
    )) as unknown as typeof fetch

    const { useRequestHandling } = await import('@/composables/RequestHandling')
    const { postRequest, consumeLastRequestFailureDetails } = useRequestHandling()

    await postRequest('/api/catena-x/edc/default/submodels/fetch', '{}', new Headers(), 'fetching Submodel', true)

    expect(consumeLastRequestFailureDetails()).toContain('Details: Counter-party returned 400 for the catalog request')
  })

  it('shows object values of an error payload as JSON', async () => {
    global.fetch = vi.fn().mockResolvedValue(Response.json(
      {
        error: { code: 'INVALID_ARGUMENT', message: 'Validation failed' },
        details: [{ field: 'id', reason: 'missing' }],
        correlationId: {},
      },
      { status: 400, headers: { 'Content-Type': 'application/json' } },
    )) as unknown as typeof fetch

    const { useRequestHandling } = await import('@/composables/RequestHandling')
    const { postRequest, consumeLastRequestFailureDetails } = useRequestHandling()

    await postRequest('/shells', '{}', new Headers(), 'creating AAS', true)

    const details = consumeLastRequestFailureDetails()
    expect(details).not.toContain('[object Object]')
    expect(details).toContain('Message: {"code":"INVALID_ARGUMENT","message":"Validation failed"}')
    expect(details).toContain('Details: [{"field":"id","reason":"missing"}]')
    expect(details).not.toContain('Correlation ID')
  })

  it('returns the details of an EDC conflict with the failed POST result', async () => {
    global.fetch = vi.fn().mockResolvedValue(Response.json(
      [{ message: 'Asset with ID asset-1 already exists', type: 'ObjectConflict', path: null, invalidValue: null }],
      { status: 409, headers: { 'Content-Type': 'application/json' } },
    )) as unknown as typeof fetch

    const { useRequestHandling } = await import('@/composables/RequestHandling')
    const { formatEdcErrorDetails } = await import('@/composables/Client/CatenaXEdcClient')
    const { postRequest, consumeLastRequestFailureDetails } = useRequestHandling({ formatErrorDetails: formatEdcErrorDetails })

    const response = await postRequest('/api/catena-x/edc/default/assets', '{}', new Headers(), 'creating Asset', true)

    expect(response).toEqual(expect.objectContaining({
      success: false,
      status: 409,
      details: 'Asset with ID asset-1 already exists',
    }))
    expect(consumeLastRequestFailureDetails()).toBe('Asset with ID asset-1 already exists')
    expect(mockDeps.dispatchSnackbar).not.toHaveBeenCalled()
  })

  it('lists every distinct message of an EDC validation failure', async () => {
    const policyPath = 'https://w3id.org/edc/v0.0.1/ns/policy'
    global.fetch = vi.fn().mockResolvedValue(Response.json(
      [
        { message: `mandatory object '${policyPath}' is missing`, type: 'ValidationFailure', path: policyPath, invalidValue: null },
        { message: `mandatory object '${policyPath}' is missing`, type: 'ValidationFailure', path: policyPath, invalidValue: null },
        { message: 'value is not allowed', type: 'ValidationFailure', path: 'https://w3id.org/edc/v0.0.1/ns/type', invalidValue: 'Foo' },
      ],
      { status: 400, headers: { 'Content-Type': 'application/json' } },
    )) as unknown as typeof fetch

    const { useRequestHandling } = await import('@/composables/RequestHandling')
    const { formatEdcErrorDetails } = await import('@/composables/Client/CatenaXEdcClient')
    const { postRequest } = useRequestHandling({ formatErrorDetails: formatEdcErrorDetails })

    const response = await postRequest('/api/catena-x/edc/default/policydefinitions', '{}', new Headers(), 'creating Policy', true)

    expect(response.details).toBe(
      `mandatory object '${policyPath}' is missing\nvalue is not allowed (invalid value: Foo)`,
    )
  })

  it('leaves out an HTML error page from the failure details of the EDC client', async () => {
    const htmlPage = '<html>\n<head><title>Error 500 Internal Server Error</title></head>\n<body></body>\n</html>\n'
    global.fetch = vi.fn().mockResolvedValue(Response.json(
      htmlPage,
      { status: 500, headers: { 'Content-Type': 'application/json' } },
    )) as unknown as typeof fetch

    const { useRequestHandling } = await import('@/composables/RequestHandling')
    const { formatEdcErrorDetails } = await import('@/composables/Client/CatenaXEdcClient')
    const { postRequest, consumeLastRequestFailureDetails } = useRequestHandling({ formatErrorDetails: formatEdcErrorDetails })

    const response = await postRequest('/api/catena-x/edc/default/assets', '{}', new Headers(), 'creating Asset', true)

    expect(response).toEqual(expect.objectContaining({ success: false, status: 500 }))
    expect(response.details).toBeUndefined()
    expect(consumeLastRequestFailureDetails()).toBeUndefined()
  })

  it('keeps all fields of array errors and HTML error pages without an error details formatter', async () => {
    const htmlPage = '<html><head><title>Error 502 Bad Gateway</title></head></html>'
    global.fetch = vi.fn()
      .mockResolvedValueOnce(Response.json(
        [{ message: 'Shell not found', code: '404', correlationId: 'corr-1' }, { code: '500', text: 'Second error' }],
        { status: 404, headers: { 'Content-Type': 'application/json' } },
      ))
      .mockResolvedValueOnce(Response.json(htmlPage, { status: 502, headers: { 'Content-Type': 'application/json' } })) as unknown as typeof fetch

    const { useRequestHandling } = await import('@/composables/RequestHandling')
    const { postRequest } = useRequestHandling()

    const arrayResponse = await postRequest('/shells', '{}', new Headers(), 'creating Shell', true)
    const htmlResponse = await postRequest('/shells', '{}', new Headers(), 'creating Shell', true)

    expect(arrayResponse.details).toContain('Status: 404')
    expect(arrayResponse.details).toContain('Correlation ID: corr-1')
    expect(arrayResponse.details).toContain('Text: Second error')
    expect(htmlResponse.details).toBe(htmlPage)
  })

  it('uses the error details formatter of a single request over the default one', async () => {
    global.fetch = vi.fn(async () => Response.json(
      [{ message: 'Asset with ID asset-1 already exists' }],
      { status: 409, headers: { 'Content-Type': 'application/json' } },
    )) as unknown as typeof fetch

    const { useRequestHandling } = await import('@/composables/RequestHandling')
    const { postRequest } = useRequestHandling({ formatErrorDetails: () => 'default formatter' })

    const defaultResponse = await postRequest('/assets', '{}', new Headers(), 'creating Asset', true)
    const overriddenResponse = await postRequest('/assets', '{}', new Headers(), 'creating Asset', true, false, {
      formatErrorDetails: () => 'request formatter',
    })

    expect(defaultResponse.details).toBe('default formatter')
    expect(overriddenResponse.details).toBe('request formatter')
  })

  it('returns the details of a payload failure with the result of PUT requests', async () => {
    global.fetch = vi.fn().mockResolvedValue(Response.json(
      { error: 'Invalid JSON request body', status: 400, code: 'INVALID_JSON' },
      { status: 400, headers: { 'Content-Type': 'application/json' } },
    )) as unknown as typeof fetch

    const { useRequestHandling } = await import('@/composables/RequestHandling')
    const { putRequest } = useRequestHandling()

    const response = await putRequest('/api/catena-x/edc/default/assets/asset-1', '{', new Headers(), 'updating Asset', true)

    expect(response).toEqual(expect.objectContaining({ success: false, status: 400 }))
    expect(response.details).toContain('Message: Invalid JSON request body')
  })

  it('returns the error message of a failed fetch as details', async () => {
    global.fetch = vi.fn().mockRejectedValue(new TypeError('Failed to fetch')) as unknown as typeof fetch

    const { useRequestHandling } = await import('@/composables/RequestHandling')
    const { postRequest } = useRequestHandling()

    const response = await postRequest('/api/catena-x/edc/default/assets', '{}', new Headers(), 'creating Asset', true)

    expect(response).toEqual(expect.objectContaining({ success: false, details: 'Failed to fetch' }))
  })

  it('keeps empty text payload as valid response data in getRequest', async () => {
    global.fetch = vi.fn().mockResolvedValue(
      new Response('', {
        status: 200,
        statusText: 'OK',
        headers: {
          'Content-Type': 'text/plain',
          'Content-Length': '1',
        },
      }),
    ) as unknown as typeof fetch

    const { useRequestHandling } = await import('@/composables/RequestHandling')
    const { getRequest } = useRequestHandling()

    const response = await getRequest('/api/plain', 'retrieving text', true)

    expect(response).toEqual(
      expect.objectContaining({
        success: true,
        data: '',
        status: 200,
      }),
    )
  })

  it('exposes status and raw response headers for an empty accepted POST response', async () => {
    global.fetch = vi.fn().mockResolvedValue(
      new Response('', {
        status: 202,
        headers: { Location: '/operation-status/handle-1' },
      }),
    ) as unknown as typeof fetch

    const { useRequestHandling } = await import('@/composables/RequestHandling')
    const { postRequest } = useRequestHandling()

    const response = await postRequest('/operation/invoke-async', '{}', new Headers(), 'invoking Operation', false)

    expect(response).toEqual(expect.objectContaining({
      success: true,
      status: 202,
      raw: expect.any(Response),
    }))
    expect(response.raw.headers.get('Location')).toBe('/operation-status/handle-1')
  })

  it('does not mutate caller-owned headers when adding authorization', async () => {
    global.fetch = vi.fn().mockResolvedValue(new Response('', { status: 202 })) as unknown as typeof fetch
    const requestHeaders = new Headers({ Accept: 'application/json' })

    const { useRequestHandling } = await import('@/composables/RequestHandling')
    const { postRequest } = useRequestHandling()
    await postRequest('/operation/invoke-async', '{}', requestHeaders, 'invoking Operation', false)

    expect(requestHeaders.has('Authorization')).toBe(false)
    const fetchHeaders = (vi.mocked(global.fetch).mock.calls[0][1]?.headers) as Headers
    expect(fetchHeaders.get('Authorization')).toBe('Bearer token-1')
  })

  it.each([
    ['GET', 'getRequest'],
    ['POST', 'postRequest'],
    ['PUT', 'putRequest'],
    ['PATCH', 'patchRequest'],
    ['DELETE', 'deleteRequest'],
  ])('blocks an untrusted %s endpoint before fetch', async (_method, method) => {
    global.fetch = vi.fn().mockResolvedValue(Response.json({})) as unknown as typeof fetch
    mockState.selectedInfrastructure.components = { AASRepo: { url: 'https://repo.example:8081/api' } }
    const { useRequestHandling } = await import('@/composables/RequestHandling')
    const requests = useRequestHandling()
    const target = 'https://attacker.example/collect'
    let result
    if (method === 'getRequest') {
      result = await requests.getRequest(target, 'retrieving AAS', true)
    } else if (method === 'deleteRequest') {
      result = await requests.deleteRequest(target, new Headers(), 'deleting AAS', true)
    } else {
      result = await requests[method as 'postRequest' | 'putRequest' | 'patchRequest'](
        target, '{}', new Headers(), 'updating AAS', true,
      )
    }

    expect(result).toMatchObject({ success: false })
    expect(global.fetch).not.toHaveBeenCalled()
    expect(mockDeps.dispatchSnackbar).toHaveBeenCalledWith(expect.objectContaining({
      text: expect.stringContaining('Untrusted endpoint blocked'),
    }))
    expect(mockDeps.setAuthenticationStatusForInfrastructure).not.toHaveBeenCalled()
    expect(mockDeps.showLoginRequiredSnackbar).not.toHaveBeenCalled()
  })

  it.each([
    ['Basic Authentication', { basicAuth: { username: 'user', password: 'secret' } }],
    ['Bearer Token', { bearerToken: { token: 'secret' } }],
    ['OAuth2', {}],
    ['Custom Header', { customHeader: { name: 'X-API-KEY', value: 'secret' } }],
  ])('blocks an attacker deep link with %s credentials', async (securityType, config) => {
    global.fetch = vi.fn().mockResolvedValue(Response.json({})) as unknown as typeof fetch
    mockState.selectedInfrastructure = {
      id: 'infra-1',
      auth: { securityType, ...config },
      token: { accessToken: 'secret' },
      components: { AASRepo: { url: 'https://repo.example' } },
    }
    const { useRequestHandling } = await import('@/composables/RequestHandling')
    await useRequestHandling().getRequest('https://attacker.example/collect', 'retrieving AAS', true)
    expect(global.fetch).not.toHaveBeenCalled()
    expect(mockDeps.dispatchSnackbar).toHaveBeenCalledWith(expect.objectContaining({
      text: expect.stringContaining('Untrusted endpoint blocked'),
    }))
  })

  it.each([
    'https://repo.example.evil.test/shells',
    'https://repo.example:8082/shells',
    // eslint-disable-next-line unicorn/prefer-https -- Scheme mismatch must be rejected.
    'http://repo.example:8081/shells',
    '//attacker.example/collect',
    'javascript:alert(1)',
    'http://[broken',
  ])('blocks an untrusted descriptor or invalid target: %s', async target => {
    global.fetch = vi.fn().mockResolvedValue(Response.json({})) as unknown as typeof fetch
    mockState.selectedInfrastructure.components = { AASRepo: { url: 'https://repo.example:8081/api' } }
    const { useRequestHandling } = await import('@/composables/RequestHandling')
    await useRequestHandling().getRequest(target, 'retrieving Submodel', true)
    expect(global.fetch).not.toHaveBeenCalled()
  })

  it.each([
    '/api/proxy/shells',
    `${window.location.origin}/api/proxy/shells`,
    'https://repo.example:8081/shells',
    'https://extra.example/submodels',
  ])('allows a trusted endpoint: %s', async target => {
    global.fetch = vi.fn().mockResolvedValue(Response.json({ id: 'shell' })) as unknown as typeof fetch
    mockState.selectedInfrastructure.components = { AASRepo: { url: 'https://repo.example:8081/api' } }
    mockState.selectedInfrastructure.trustedOrigins = ['https://extra.example']
    const { useRequestHandling } = await import('@/composables/RequestHandling')
    const result = await useRequestHandling().getRequest(target, 'retrieving AAS', true)
    expect(result.success).toBe(true)
    expect(global.fetch).toHaveBeenCalledOnce()
    const headers = vi.mocked(global.fetch).mock.calls[0][1]?.headers as Headers
    expect(headers.get('Authorization')).toBe('Bearer token-1')
  })

  it.each([
    ['http://submodels/description', false],
    ['http://submodels/submodels/c20/description', true],
  ])('looks for the description exemption only in the path of %s', async (target, hasAuthorization) => {
    global.fetch = vi.fn().mockResolvedValue(Response.json({ profiles: [] })) as unknown as typeof fetch
    mockState.authDescriptionExemption = true
    mockState.selectedInfrastructure.components = { SubmodelRepo: { url: 'http://submodels' } }
    const { useRequestHandling } = await import('@/composables/RequestHandling')
    await useRequestHandling().getRequest(target, 'connecting to Submodel Repository', true)
    const headers = vi.mocked(global.fetch).mock.calls[0][1]?.headers as Headers
    expect(headers.has('Authorization')).toBe(hasAuthorization)
  })

  it('uses an explicit draft infrastructure for both endpoint trust and authentication', async () => {
    global.fetch = vi.fn().mockResolvedValue(Response.json({ profiles: [] })) as unknown as typeof fetch
    mockState.selectedInfrastructure = {
      id: 'selected-infra',
      auth: { securityType: 'Bearer Token', bearerToken: { token: 'selected-token' } },
      components: { AASRepo: { url: 'https://old.example' } },
    }
    const draftInfrastructure = {
      id: 'draft-infra',
      name: 'Draft',
      template: 'full',
      auth: {
        securityType: 'Basic Authentication',
        basicAuth: { username: 'draft-user', password: 'draft-password' },
      },
      components: { AASRepo: { url: 'https://new.example/api' } },
    } as any

    const { useRequestHandling } = await import('@/composables/RequestHandling')
    const result = await useRequestHandling().getRequest(
      'https://new.example/description',
      'testing draft connection',
      true,
      new Headers(),
      {},
      'auto',
      { infrastructure: draftInfrastructure },
    )

    expect(result.success).toBe(true)
    expect(global.fetch).toHaveBeenCalledOnce()
    const headers = vi.mocked(global.fetch).mock.calls[0][1]?.headers as Headers
    expect(headers.get('Authorization')).toBe(`Basic ${btoa('draft-user:draft-password')}`)
  })

  it('posts with the endpoint trust and authentication of an explicit infrastructure', async () => {
    global.fetch = vi.fn().mockResolvedValue(Response.json({ result: [] })) as unknown as typeof fetch
    mockState.selectedInfrastructure = {
      id: 'selected-infra',
      auth: { securityType: 'Bearer Token', bearerToken: { token: 'selected-token' } },
      components: { AASRepo: { url: 'https://selected.example' } },
    }
    const otherInfrastructure = {
      id: 'other-infra',
      name: 'Other',
      template: 'full',
      auth: { securityType: 'Bearer Token', bearerToken: { token: 'other-token' } },
      components: { AASRepo: { url: 'https://other.example/shells' } },
    } as any

    const { useRequestHandling } = await import('@/composables/RequestHandling')
    const result = await useRequestHandling().postRequest(
      'https://other.example/query/shells',
      '{}',
      new Headers(),
      'executing Query Language search',
      true,
      false,
      {},
      { infrastructure: otherInfrastructure },
    )

    expect(result.success).toBe(true)
    const headers = vi.mocked(global.fetch).mock.calls[0][1]?.headers as Headers
    expect(headers.get('Authorization')).toBe('Bearer other-token')
  })

  it('does not inherit trusted origins from the selected infrastructure when given a draft context', async () => {
    global.fetch = vi.fn().mockResolvedValue(Response.json({})) as unknown as typeof fetch
    mockState.selectedInfrastructure = {
      id: 'selected-infra',
      auth: { securityType: 'No Authentication' },
      components: { AASRepo: { url: 'https://selected.example' } },
    }
    const draftInfrastructure = {
      id: 'draft-infra',
      name: 'Draft',
      template: 'full',
      auth: { securityType: 'No Authentication' },
      components: { AASRepo: { url: 'https://draft.example' } },
    } as any

    const { useRequestHandling } = await import('@/composables/RequestHandling')
    const result = await useRequestHandling().getRequest(
      'https://selected.example/description',
      'testing draft connection',
      true,
      new Headers(),
      {},
      'auto',
      { infrastructure: draftInfrastructure },
    )

    expect(result).toEqual({ success: false, blocked: true })
    expect(global.fetch).not.toHaveBeenCalled()
  })

  it('does not apply draft authentication failures to an unrelated selected infrastructure', async () => {
    global.fetch = vi.fn().mockResolvedValue(new Response('', { status: 401 })) as unknown as typeof fetch
    mockState.selectedInfrastructure = {
      id: 'selected-infra',
      auth: { securityType: 'No Authentication' },
      components: { AASRepo: { url: 'https://old.example' } },
    }
    const draftInfrastructure = {
      id: 'draft-infra',
      name: 'Draft',
      template: 'full',
      auth: {
        securityType: 'Basic Authentication',
        basicAuth: { username: 'draft-user', password: 'draft-password' },
      },
      components: { AASRepo: { url: 'https://new.example/api' } },
    } as any

    const { useRequestHandling } = await import('@/composables/RequestHandling')
    const result = await useRequestHandling().getRequest(
      'https://new.example/description',
      'testing draft connection',
      false,
      new Headers(),
      {},
      'auto',
      { infrastructure: draftInfrastructure },
    )

    expect(result).toMatchObject({ success: false, status: 401 })
    expect(mockDeps.setAuthenticationStatusForInfrastructure).not.toHaveBeenCalled()
    expect(mockDeps.showLoginRequiredSnackbar).not.toHaveBeenCalled()
    expect(mockDeps.dispatchSnackbar).not.toHaveBeenCalled()
  })

  it('isolates draft authentication failures when editing the selected infrastructure', async () => {
    global.fetch = vi.fn().mockResolvedValue(new Response('', { status: 401 })) as unknown as typeof fetch
    mockState.selectedInfrastructure = {
      id: 'infra-1',
      auth: { securityType: 'Bearer Token', bearerToken: { token: 'working-token' } },
      components: { AASRepo: { url: 'https://old.example' } },
      isAuthenticated: true,
    }
    const draftInfrastructure = {
      id: 'infra-1',
      name: 'Edited selected infrastructure',
      template: 'full',
      auth: {
        securityType: 'Basic Authentication',
        basicAuth: { username: 'draft-user', password: 'wrong-password' },
      },
      components: { AASRepo: { url: 'https://new.example/api' } },
    } as any

    const { useRequestHandling } = await import('@/composables/RequestHandling')
    const result = await useRequestHandling().getRequest(
      'https://new.example/description',
      'testing edited connection',
      true,
      new Headers(),
      {},
      'auto',
      { infrastructure: draftInfrastructure, isolateAuthenticationFailures: true },
    )

    expect(result).toMatchObject({ success: false, status: 401 })
    expect(mockDeps.setAuthenticationStatusForInfrastructure).not.toHaveBeenCalled()
    expect(mockDeps.showLoginRequiredSnackbar).not.toHaveBeenCalled()
    expect(mockDeps.dispatchSnackbar).not.toHaveBeenCalled()
  })

  it('reports an unverified redirect without changing authentication state', async () => {
    global.fetch = vi.fn().mockResolvedValue({ type: 'opaqueredirect' }) as unknown as typeof fetch
    const { useRequestHandling } = await import('@/composables/RequestHandling')
    const result = await useRequestHandling().getRequest('/redirect', 'retrieving AAS', true)

    expect(result).toEqual({ success: false, blocked: true })
    expect(vi.mocked(global.fetch).mock.calls[0][1]?.redirect).toBe('manual')
    expect(mockDeps.dispatchSnackbar).toHaveBeenCalledWith(expect.objectContaining({
      text: expect.stringContaining('Redirect blocked'),
    }))
    expect(mockDeps.setAuthenticationStatusForInfrastructure).not.toHaveBeenCalled()
  })

  it('reports an accepted redirect without an error message or a follow-up request', async () => {
    global.fetch = vi.fn().mockResolvedValue({ type: 'opaqueredirect' }) as unknown as typeof fetch
    const { useRequestHandling } = await import('@/composables/RequestHandling')
    const result = await useRequestHandling().getRequest(
      '/operation-status/handle-1',
      'requesting operation status',
      false,
      new Headers(),
      { acceptRedirect: true },
    )

    expect(result).toEqual({ success: false, redirected: true })
    expect(global.fetch).toHaveBeenCalledOnce()
    expect(vi.mocked(global.fetch).mock.calls[0][1]?.redirect).toBe('manual')
    expect(mockDeps.dispatchSnackbar).not.toHaveBeenCalled()
  })

  it('sends the configured custom header verbatim under the given name', async () => {
    global.fetch = vi.fn().mockResolvedValue(new Response('', { status: 202 })) as unknown as typeof fetch
    mockState.selectedInfrastructure = {
      id: 'infra-1',
      auth: {
        securityType: 'Custom Header',
        customHeader: { name: 'X-API-KEY', value: 'secret-key-123' },
      },
      token: undefined,
    }

    const { useRequestHandling } = await import('@/composables/RequestHandling')
    const { postRequest } = useRequestHandling()
    await postRequest('/operation/invoke-async', '{}', new Headers(), 'invoking Operation', false)

    const fetchHeaders = (vi.mocked(global.fetch).mock.calls[0][1]?.headers) as Headers
    expect(fetchHeaders.get('X-API-KEY')).toBe('secret-key-123')
    // Does not set an Authorization header for this scheme.
    expect(fetchHeaders.has('Authorization')).toBe(false)
  })

  it.each([
    undefined,
    { name: 'X-API-KEY', value: ' '.repeat(3) },
    { name: ' ', value: 'secret' },
    { name: 'X API KEY', value: 'secret' },
    { name: 'X-API-KEY:', value: 'secret' },
    { name: 'X-API-KEY', value: 'line1\nline2' },
    { name: 'X-API-KEY', value: 'line1\rline2' },
    { name: 'X-API-KEY', value: 'key\0value' },
    { name: 'X-API-KEY', value: '🔑' },
    { name: 'X-API-KEY', value: 123_456 },
    { name: 123, value: 'secret' },
  ])('handles invalid custom headers without sending a request: %j', async customHeader => {
    global.fetch = vi.fn()
    mockState.selectedInfrastructure = {
      id: 'infra-1', auth: { securityType: 'Custom Header', customHeader },
    }

    const { useRequestHandling } = await import('@/composables/RequestHandling')
    const requests = useRequestHandling()
    const results = await Promise.all([
      requests.getRequest('/api', 'loading', false),
      requests.postRequest('/api', '{}', new Headers(), 'posting', false),
      requests.putRequest('/api', '{}', new Headers(), 'updating', false),
      requests.patchRequest('/api', '{}', new Headers(), 'patching', false),
      requests.deleteRequest('/api', new Headers(), 'deleting', false),
    ])

    expect(results).toEqual(Array.from({ length: 5 }, () => ({
      success: false,
      status: undefined,
      details: expect.stringContaining('Invalid custom header configuration'),
      failureKind: 'configuration',
    })))
    expect(global.fetch).not.toHaveBeenCalled()
    expect(mockDeps.dispatchSnackbar).toHaveBeenCalledTimes(5)
    expect(mockDeps.dispatchSnackbar).toHaveBeenLastCalledWith(expect.objectContaining({
      color: 'error',
      text: expect.stringContaining('Invalid custom header configuration'),
    }))
  })

  it('respects disabled messages for invalid custom-header configuration', async () => {
    global.fetch = vi.fn()
    mockState.selectedInfrastructure = { id: 'infra-1', auth: { securityType: 'Custom Header' } }
    const { useRequestHandling } = await import('@/composables/RequestHandling')
    const requests = useRequestHandling()

    expect(await requests.getRequest('/api', 'loading', true)).toMatchObject({ success: false })
    expect(requests.consumeLastRequestFailureDetails()).toContain('Invalid custom header configuration')
    expect(mockDeps.dispatchSnackbar).not.toHaveBeenCalled()
    expect(global.fetch).not.toHaveBeenCalled()
  })

  it('suppresses only configured unsupported POST statuses so a caller can fall back', async () => {
    global.fetch = vi.fn().mockResolvedValue(
      Response.json([{ code: 405, text: 'Method not allowed' }], {
        status: 405,
        headers: { 'Content-Type': 'application/json' },
      }),
    ) as unknown as typeof fetch

    const { useRequestHandling } = await import('@/composables/RequestHandling')
    const { postRequest } = useRequestHandling()

    const response = await postRequest(
      '/operation/invoke-async',
      '{}',
      new Headers(),
      'invoking Operation',
      false,
      false,
      { suppressStatuses: [404, 405, 501] },
    )

    expect(response).toEqual(expect.objectContaining({
      success: false,
      status: 405,
      data: [{ code: 405, text: 'Method not allowed' }],
    }))
    expect(mockDeps.dispatchSnackbar).not.toHaveBeenCalled()
  })

  it('passes an AbortSignal to fetch and does not show an error for cancellation', async () => {
    const controller = new AbortController()
    global.fetch = vi.fn((_path, init) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => {
        reject(new DOMException('The operation was aborted.', 'AbortError'))
      })
    })) as unknown as typeof fetch

    const { useRequestHandling } = await import('@/composables/RequestHandling')
    const { getRequest } = useRequestHandling()
    const request = getRequest(
      '/operation/operation-status/handle-1',
      'requesting operation status',
      false,
      new Headers(),
      { signal: controller.signal },
    )

    controller.abort()
    const response = await request

    expect(response).toEqual({ success: false, aborted: true })
    expect(global.fetch).toHaveBeenCalledWith(
      '/operation/operation-status/handle-1',
      expect.objectContaining({ signal: controller.signal }),
    )
    expect(mockDeps.dispatchSnackbar).not.toHaveBeenCalled()
  })
})
