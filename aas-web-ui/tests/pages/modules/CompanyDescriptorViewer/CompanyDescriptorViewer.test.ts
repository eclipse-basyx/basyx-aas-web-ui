// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import CompanyDescriptorViewer from '@/pages/modules/CompanyDescriptorViewer/index.vue'

const mockState = vi.hoisted(() => ({
  companyDomain: '',
  hasCompanyLookup: true,
  replace: vi.fn(),
}))

vi.mock('vue-router', () => ({
  useRouter: () => ({
    replace: mockState.replace,
    hasRoute: (name: string) => name === 'CompanyLookup' && mockState.hasCompanyLookup,
  }),
}))

vi.mock('@/store/EnvironmentStore', () => ({
  useEnvStore: () => ({
    get getCompanyLookupDomain () {
      return mockState.companyDomain
    },
  }),
}))

describe('CompanyDescriptorViewer', () => {
  beforeEach(() => {
    mockState.companyDomain = ''
    mockState.hasCompanyLookup = true
    mockState.replace.mockReset()
  })

  it('requires the lookup module, endpoint and company domain', () => {
    expect(CompanyDescriptorViewer).toMatchObject({
      needsModules: ['CompanyLookup'],
      needsInfrastructureEndpoints: ['CompanyLookup'],
      needsEnvVariables: ['COMPANY_LOOKUP_DOMAIN'],
    })
  })

  it('encodes the configured company domain before redirecting', () => {
    mockState.companyDomain = 'https://example.com/a%20b'

    mount(CompanyDescriptorViewer, {
      global: {
        stubs: {
          VContainer: true,
        },
      },
    })

    expect(mockState.replace).toHaveBeenCalledWith({
      name: 'CompanyLookup',
      query: {
        id: 'https%3A%2F%2Fexample.com%2Fa%2520b',
        view: 'detailsOnly',
      },
    })
  })

  it('does not redirect without a configured company domain', () => {
    mount(CompanyDescriptorViewer, {
      global: {
        stubs: {
          VContainer: true,
        },
      },
    })

    expect(mockState.replace).not.toHaveBeenCalled()
  })

  it('does not redirect when the CompanyLookup module was removed', () => {
    mockState.companyDomain = 'https://example.com'
    mockState.hasCompanyLookup = false

    mount(CompanyDescriptorViewer, {
      global: {
        stubs: {
          VContainer: true,
        },
      },
    })

    expect(mockState.replace).not.toHaveBeenCalled()
  })
})
