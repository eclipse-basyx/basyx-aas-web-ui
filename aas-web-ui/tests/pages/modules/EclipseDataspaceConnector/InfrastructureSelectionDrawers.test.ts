// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { flushPromises, shallowMount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { reactive } from 'vue'
import InfrastructureSelectionDrawers from '@/pages/modules/EclipseDataspaceConnector/components/Shared/InfrastructureSelectionDrawers.vue'
import { useEdcDialogLogins } from '@/pages/modules/EclipseDataspaceConnector/composables/EdcDialogLogins'

const store = vi.hoisted(() => ({ infrastructures: [] as any[] }))

const mocks = vi.hoisted(() => ({
  clearInfrastructureToken: vi.fn(),
  loginToInfrastructure: vi.fn(),
}))

vi.mock('@/store/InfrastructureStore', () => ({
  useInfrastructureStore: () => ({
    get getInfrastructures () {
      return store.infrastructures
    },
    getSelectedInfrastructureId: 'catena-x',
  }),
}))

vi.mock('@/composables/Auth/useAuth', () => ({
  useAuth: () => ({
    clearInfrastructureToken: mocks.clearInfrastructureToken,
    loginToInfrastructure: mocks.loginToInfrastructure,
  }),
}))

vi.mock('@/composables/AAS/ReferableUtils', () => ({
  useReferableUtils: () => ({ nameToDisplay: () => '' }),
}))

vi.mock('@/utils/InfrastructureUtils', () => ({
  getInfrastructureTemplateDefinition: () => ({ label: '' }),
  isAasSourceInfrastructure: () => true,
}))

function oauth2Infrastructure (id: string, accessToken?: string): any {
  return reactive({
    id,
    name: id,
    auth: { securityType: 'OAuth2' },
    token: accessToken ? { accessToken } : undefined,
  })
}

function mountDrawers (infrastructureId: string) {
  return shallowMount(InfrastructureSelectionDrawers, {
    props: { infrastructureId },
  })
}

describe('InfrastructureSelectionDrawers', () => {
  const { isDialogLogin, setDialogLogin } = useEdcDialogLogins()

  beforeEach(() => {
    vi.clearAllMocks()
    sessionStorage.clear()
    store.infrastructures = [oauth2Infrastructure('infra-a', 'token-a'), oauth2Infrastructure('infra-b')]
  })

  it('keeps a login from the app when switching to another infrastructure or closing the dialog', async () => {
    const wrapper = mountDrawers('infra-a')

    await wrapper.setProps({ infrastructureId: 'infra-b' })
    await wrapper.setProps({ infrastructureId: null })

    expect(mocks.clearInfrastructureToken).not.toHaveBeenCalled()
  })

  it('logs out of an infrastructure logged in to from the dialog when switching to another one', async () => {
    setDialogLogin('infra-a', true) // As after the redirect of the authorization code flow
    const wrapper = mountDrawers('infra-a')

    await wrapper.setProps({ infrastructureId: 'infra-b' })

    expect(mocks.clearInfrastructureToken).toHaveBeenCalledWith(store.infrastructures[0])
    expect(isDialogLogin('infra-a')).toBe(false)
  })

  it('logs out of an infrastructure logged in to from the dialog when closing the dialog', async () => {
    setDialogLogin('infra-a', true)
    const wrapper = mountDrawers('infra-a')

    await wrapper.setProps({ infrastructureId: null })

    expect(mocks.clearInfrastructureToken).toHaveBeenCalledWith(store.infrastructures[0])
  })

  it('remembers a login from the dialog before it redirects', async () => {
    mocks.loginToInfrastructure.mockImplementation(async () => {
      expect(isDialogLogin('infra-b')).toBe(true)
      store.infrastructures[1].token = { accessToken: 'token-b' }
    })
    const wrapper = mountDrawers('infra-b')

    await (wrapper.vm as any).login()
    await flushPromises()
    await wrapper.setProps({ infrastructureId: 'infra-a' })

    expect(mocks.loginToInfrastructure).toHaveBeenCalledWith(store.infrastructures[1])
    expect(mocks.clearInfrastructureToken).toHaveBeenCalledWith(store.infrastructures[1])
  })

  it('forgets a login from the dialog that failed', async () => {
    mocks.loginToInfrastructure.mockResolvedValue(undefined)
    const wrapper = mountDrawers('infra-b')

    await (wrapper.vm as any).login()

    expect(isDialogLogin('infra-b')).toBe(false)
  })
})

describe('useEdcDialogLogins', () => {
  beforeEach(() => sessionStorage.clear())

  it('keeps the logins in the session storage', () => {
    useEdcDialogLogins().setDialogLogin('infra-a', true)
    useEdcDialogLogins().setDialogLogin('infra-b', true)
    useEdcDialogLogins().setDialogLogin('infra-a', false)

    expect(JSON.parse(sessionStorage.getItem('edcDialogLogins')!)).toEqual(['infra-b'])
    expect(useEdcDialogLogins().isDialogLogin('infra-b')).toBe(true)
  })

  it('removes the entry when no login is left', () => {
    const { setDialogLogin } = useEdcDialogLogins()
    setDialogLogin('infra-a', true)
    setDialogLogin('infra-a', false)

    expect(sessionStorage.getItem('edcDialogLogins')).toBeNull()
  })

  it('ignores invalid content', () => {
    sessionStorage.setItem('edcDialogLogins', '{not json')

    expect(useEdcDialogLogins().isDialogLogin('infra-a')).toBe(false)
  })
})
