// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { InfrastructureConfig } from '@/types/Infrastructure'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { reactive, toRaw } from 'vue'

const state = vi.hoisted(() => ({
  others: [] as InfrastructureConfig[],
  selectedInfrastructure: {
    id: 'secured-infrastructure',
    auth: {
      securityType: 'OAuth2',
      oauth2: {
        host: 'https://idp.example',
        clientId: 'web-ui',
        authFlow: 'auth-code',
      },
    },
  } as any,
  snackbar: { status: false } as any,
}))

const mocks = vi.hoisted(() => ({
  dispatchSnackbar: vi.fn((snackbar: any) => {
    state.snackbar = snackbar
  }),
  dispatchUpdateInfrastructure: vi.fn(),
  setAuthenticationStatusForInfrastructure: vi.fn(),
  dispatchClearAASList: vi.fn(),
  dispatchClearTreeview: vi.fn(),
  dispatchTriggerAASListReload: vi.fn(),
  dispatchTriggerTreeviewReload: vi.fn(),
  discoverOpenIdConfiguration: vi.fn(),
  startLogoutTransaction: vi.fn(() => ({
    callbackPath: '/',
    redirectUri: 'http://localhost:3000/',
  })),
  routerReplace: vi.fn(),
  authenticateOAuth2ClientCredentials: vi.fn(),
}))

vi.mock('@/composables/Auth/OAuth2Auth', () => ({
  authenticateOAuth2ClientCredentials: mocks.authenticateOAuth2ClientCredentials,
}))

vi.mock('@/composables/Auth/OpenIdConnect', () => ({
  discoverOpenIdConfiguration: mocks.discoverOpenIdConfiguration,
}))

vi.mock('@/composables/Auth/OAuth2Navigation', () => ({
  startLogoutTransaction: mocks.startLogoutTransaction,
}))

vi.mock('@/store/InfrastructureStore', () => ({
  useInfrastructureStore: () => ({
    get getInfrastructures () {
      return [state.selectedInfrastructure, ...state.others]
    },
    get getSelectedInfrastructure () {
      return state.selectedInfrastructure
    },
    get getIsLoginAvailable () {
      return true
    },
    dispatchUpdateInfrastructure: mocks.dispatchUpdateInfrastructure,
    setAuthenticationStatusForInfrastructure: mocks.setAuthenticationStatusForInfrastructure,
  }),
}))

vi.mock('@/store/NavigationStore', () => ({
  useNavigationStore: () => ({
    get getSnackbar () {
      return state.snackbar
    },
    dispatchSnackbar: mocks.dispatchSnackbar,
    dispatchClearAASList: mocks.dispatchClearAASList,
    dispatchClearTreeview: mocks.dispatchClearTreeview,
    dispatchTriggerAASListReload: mocks.dispatchTriggerAASListReload,
    dispatchTriggerTreeviewReload: mocks.dispatchTriggerTreeviewReload,
  }),
}))

describe('useAuth', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
    state.selectedInfrastructure = {
      id: 'secured-infrastructure',
      auth: {
        securityType: 'OAuth2',
        oauth2: {
          host: 'https://idp.example',
          clientId: 'web-ui',
          authFlow: 'auth-code',
        },
      },
    }
    state.others = []
    state.snackbar = { status: false }
    mocks.discoverOpenIdConfiguration.mockResolvedValue({})
    mocks.routerReplace.mockResolvedValue(undefined)
  })

  it('scopes a login-required snackbar to its infrastructure and ignores a stale Login action', async () => {
    const { useAuth } = await import('@/composables/Auth/useAuth')
    const { showLoginRequiredSnackbar } = useAuth()

    showLoginRequiredSnackbar()
    showLoginRequiredSnackbar()

    expect(mocks.dispatchSnackbar).toHaveBeenCalledTimes(1)
    expect(state.snackbar).toEqual(expect.objectContaining({
      infrastructureId: 'secured-infrastructure',
      actionText: 'Login',
    }))

    state.selectedInfrastructure = {
      id: 'local-infrastructure',
      auth: { securityType: 'No Authentication' },
    }
    await state.snackbar.actionCallback()

    expect(mocks.dispatchSnackbar).toHaveBeenCalledTimes(1)
  })

  it('logs in to an infrastructure other than the selected one', async () => {
    const otherInfrastructure = {
      id: 'other-infrastructure',
      auth: {
        securityType: 'OAuth2',
        oauth2: {
          host: 'https://idp.example',
          clientId: 'service',
          clientSecret: 'secret',
          authFlow: 'client-credentials',
        },
      },
    } as any
    state.others.push(otherInfrastructure)
    mocks.authenticateOAuth2ClientCredentials.mockResolvedValue({ accessToken: 'other-token', expiresAt: 1 })
    const { useAuth } = await import('@/composables/Auth/useAuth')
    const { loginToInfrastructure } = useAuth()

    await loginToInfrastructure(otherInfrastructure)

    expect(mocks.authenticateOAuth2ClientCredentials).toHaveBeenCalledWith(otherInfrastructure.auth.oauth2)
    expect(mocks.dispatchUpdateInfrastructure).toHaveBeenCalledWith(expect.objectContaining({
      id: 'other-infrastructure',
      isAuthenticated: true,
      token: expect.objectContaining({ accessToken: 'other-token' }),
    }))
    // AAS list and tree belong to the selected infrastructure
    expect(mocks.dispatchTriggerAASListReload).not.toHaveBeenCalled()
    expect(mocks.dispatchTriggerTreeviewReload).not.toHaveBeenCalled()
  })

  it('reloads the AAS list and tree after a client-credentials login to the selected infrastructure', async () => {
    state.selectedInfrastructure = {
      id: 'secured-infrastructure',
      auth: {
        securityType: 'OAuth2',
        oauth2: { host: 'https://idp.example', clientId: 'service', clientSecret: 'secret', authFlow: 'client-credentials' },
      },
    }
    mocks.authenticateOAuth2ClientCredentials.mockResolvedValue({ accessToken: 'token', expiresAt: 1 })
    const { useAuth } = await import('@/composables/Auth/useAuth')
    const { login } = useAuth()

    await login()

    expect(mocks.dispatchUpdateInfrastructure).toHaveBeenCalledWith(expect.objectContaining({
      id: 'secured-infrastructure',
      isAuthenticated: true,
    }))
    expect(mocks.dispatchTriggerAASListReload).toHaveBeenCalledTimes(1)
    expect(mocks.dispatchTriggerTreeviewReload).toHaveBeenCalledTimes(1)
  })

  it('ignores a delayed token after a newer service account login', async () => {
    const service = (clientId: string) => ({
      id: 'secured-infrastructure',
      auth: {
        securityType: 'OAuth2',
        oauth2: { host: 'https://idp.example', clientId, clientSecret: 'secret', authFlow: 'client-credentials' },
      },
    })
    let finishFirst!: (result: { accessToken: string }) => void
    mocks.authenticateOAuth2ClientCredentials
      .mockImplementationOnce(() => new Promise(resolve => {
        finishFirst = resolve
      }))
      .mockResolvedValueOnce({ accessToken: 'new-token' })
    const { useAuth } = await import('@/composables/Auth/useAuth')
    const { login } = useAuth()

    state.selectedInfrastructure = service('old')
    const pending = login()
    await vi.waitFor(() => expect(mocks.authenticateOAuth2ClientCredentials).toHaveBeenCalledOnce())
    state.selectedInfrastructure = service('new')
    await login()
    finishFirst({ accessToken: 'old-token' })
    await pending

    expect(mocks.dispatchUpdateInfrastructure).toHaveBeenCalledOnce()
    expect(mocks.dispatchUpdateInfrastructure).toHaveBeenCalledWith(expect.objectContaining({
      token: expect.objectContaining({ accessToken: 'new-token' }),
    }))
  })

  it('clears the token of an infrastructure other than the selected one without leaving the page', async () => {
    const otherInfrastructure = {
      id: 'other-infrastructure',
      auth: { securityType: 'OAuth2', oauth2: { host: 'https://idp.example', clientId: 'web-ui' } },
      token: { accessToken: 'other-token' },
    } as any
    const { useAuth } = await import('@/composables/Auth/useAuth')
    const { clearInfrastructureToken } = useAuth()

    clearInfrastructureToken(otherInfrastructure)

    expect(mocks.setAuthenticationStatusForInfrastructure).toHaveBeenCalledWith('other-infrastructure', false)
    expect(mocks.dispatchUpdateInfrastructure).toHaveBeenCalledWith(expect.objectContaining({
      id: 'other-infrastructure',
      token: undefined,
    }))
    expect(mocks.discoverOpenIdConfiguration).not.toHaveBeenCalled()
    expect(mocks.startLogoutTransaction).not.toHaveBeenCalled()
  })

  it('re-enters the router after a local OAuth logout without an end-session endpoint', async () => {
    state.selectedInfrastructure = reactive({
      ...state.selectedInfrastructure,
      trustedOrigins: ['https://extra.example'],
      token: { accessToken: 'token' },
    })
    const { useAuth } = await import('@/composables/Auth/useAuth')
    const { logout } = useAuth({ replace: mocks.routerReplace } as any)

    await logout()

    const [updated] = mocks.dispatchUpdateInfrastructure.mock.calls[0]
    expect(structuredClone(toRaw(updated))).toEqual({ ...state.selectedInfrastructure, token: undefined })
    expect(mocks.startLogoutTransaction).toHaveBeenCalledOnce()
    expect(mocks.routerReplace).toHaveBeenCalledWith('/')
    expect(mocks.dispatchTriggerAASListReload).not.toHaveBeenCalled()
    expect(mocks.dispatchTriggerTreeviewReload).not.toHaveBeenCalled()
  })

  it('re-enters the router after a non-OAuth local logout', async () => {
    state.selectedInfrastructure = {
      id: 'secured-infrastructure',
      auth: { securityType: 'Basic' },
      token: { accessToken: 'token' },
    }
    const { useAuth } = await import('@/composables/Auth/useAuth')
    const { logout } = useAuth({ replace: mocks.routerReplace } as any)

    await logout()

    expect(mocks.startLogoutTransaction).toHaveBeenCalledOnce()
    expect(mocks.routerReplace).toHaveBeenCalledWith('/')
  })

  it('keeps a logout discovery failure visible after clearing local authentication', async () => {
    mocks.discoverOpenIdConfiguration.mockRejectedValue(new Error('discovery unavailable'))
    const { useAuth } = await import('@/composables/Auth/useAuth')
    const { logout } = useAuth({ replace: mocks.routerReplace } as any)

    await logout()

    expect(mocks.routerReplace).toHaveBeenCalledWith('/')
    expect(mocks.dispatchSnackbar).toHaveBeenLastCalledWith(expect.objectContaining({
      text: 'Failed to initiate logout',
      extendedError: 'discovery unavailable',
    }))
  })
})
