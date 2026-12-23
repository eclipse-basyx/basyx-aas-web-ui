// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, ref } from 'vue'
import DisplayNameElement from '@/components/UIComponents/DisplayNameElement.vue'
import IdentificationElement from '@/components/UIComponents/IdentificationElement.vue'
import CompaniesList from '@/pages/modules/CompanyLookup/components/CompaniesList.vue'
import CompanyLookupConfigurator from '@/pages/modules/CompanyLookup/components/CompanyLookupConfigurator.vue'
import CompanyLookupLayout from '@/pages/modules/CompanyLookup/components/CompanyLookupLayout.vue'
import CompanyDetail from '@/pages/modules/CompanyLookup/components/detail/CompanyDetail.vue'
import CompanyOptions from '@/pages/modules/CompanyLookup/components/options/CompanyOptions.vue'

const mockState = vi.hoisted(() => ({
  isMobile: false,
  query: {} as Record<string, string>,
  replace: vi.fn(),
}))

const PassthroughStub = defineComponent({
  template: '<div><slot /></div>',
})

vi.mock('vue-router', () => ({
  useRoute: () => ({
    query: mockState.query,
  }),
  useRouter: () => ({
    replace: mockState.replace,
  }),
}))

vi.mock('@/store/NavigationStore', () => ({
  useNavigationStore: () => ({
    get getIsMobile () {
      return mockState.isMobile
    },
  }),
}))

vi.mock('@/pages/modules/CompanyLookup/i18n/useCompanyLookupI18n', () => ({
  useCompanyLookupI18n: () => ({
    t: (key: string) => key,
    tm: vi.fn(),
    i18nData: vi.fn(),
  }),
}))

vi.mock('@/composables/Client/CompanyLookup/queries/useGetCompany', () => ({
  useGetCompany: () => ({
    data: ref({
      domain: 'example.com',
      idShort: 'Example',
      name: 'Example Company',
      displayName: [{ language: 'en', text: 'Example Company Group' }],
      description: [{ language: 'en', text: 'Example company description' }],
      nameOptions: ['Example'],
      administration: { version: '1', revision: '0' },
    }),
    isLoading: ref(false),
  }),
}))

vi.mock('@/store/EnvironmentStore', () => ({
  useEnvStore: () => ({
    getAllowEditing: true,
  }),
}))

vi.mock('@/composables/ClipboardUtil', () => ({
  useClipboardUtil: () => ({
    copyToClipboard: vi.fn(),
  }),
}))

describe('Company Lookup details-only mode', () => {
  beforeEach(() => {
    mockState.isMobile = false
    mockState.query = {}
    mockState.replace.mockReset()
  })

  it('suppresses company navigation and hides configuration preferences', () => {
    mockState.query = {
      id: 'example.com',
      view: 'detailsOnly',
    }

    const wrapper = mount(CompanyLookupLayout, {
      shallow: true,
    })

    expect(wrapper.findComponent(CompaniesList).exists()).toBe(false)
    expect(wrapper.findComponent(CompanyLookupConfigurator).exists()).toBe(false)
    expect(wrapper.findComponent(CompanyDetail).props('detailsOnly')).toBe(true)
    expect(wrapper.find('v-btn-stub').exists()).toBe(false)
  })

  it('hides company actions and the view toggle', () => {
    mockState.query = {
      id: 'example.com',
      view: 'detailsOnly',
    }

    const wrapper = mount(CompanyDetail, {
      props: {
        detailsOnly: true,
      },
      shallow: true,
      global: {
        stubs: {
          VCard: PassthroughStub,
          VCardTitle: PassthroughStub,
        },
      },
    })

    expect(wrapper.findComponent(CompanyOptions).exists()).toBe(false)
    expect(wrapper.find('v-btn-toggle-stub').exists()).toBe(false)
  })

  it('keeps the regular company list outside details-only mode', () => {
    mockState.query = {
      id: 'example.com',
      view: 'details',
    }

    const wrapper = mount(CompanyLookupLayout, {
      shallow: true,
    })

    expect(wrapper.findComponent(CompaniesList).exists()).toBe(true)
    expect(wrapper.findComponent(CompanyDetail).props('detailsOnly')).toBe(false)
  })

  it('shows only the drawer toggle on mobile', () => {
    mockState.isMobile = true
    mockState.query = {
      id: 'example.com',
      view: 'details',
    }

    const wrapper = mount(CompanyLookupLayout, {
      shallow: true,
    })
    const buttons = wrapper.findAll('v-btn-stub')

    expect(buttons).toHaveLength(1)
    expect(buttons[0].attributes('icon')).toBe('mdi-menu')
  })
})

describe('Company Lookup details', () => {
  function mountCompanyDetail () {
    mockState.query = {
      id: 'example.com',
      view: 'details',
    }

    return mount(CompanyDetail, {
      shallow: true,
      global: {
        stubs: {
          VCard: PassthroughStub,
          VCardTitle: PassthroughStub,
          VList: PassthroughStub,
          VListItem: PassthroughStub,
        },
      },
    })
  }

  it('shows the display name in the collapsible display name block', () => {
    const wrapper = mountCompanyDetail()

    expect(wrapper.findComponent(DisplayNameElement).props('displayNameArray')).toEqual([
      { language: 'en', text: 'Example Company Group' },
    ])
  })

  it('shows the company in the identification header', () => {
    const identification = mountCompanyDetail().findComponent(IdentificationElement)

    expect(identification.props('identificationObject')).toEqual({
      id: 'example.com',
      idShort: 'Example',
      displayName: [{ language: 'en', text: 'Example Company Group' }],
    })
    expect(identification.props('defaultName')).toBe('Example Company')
    expect(identification.props('identificationTitle')).toBe('detail.fields.domain')
    expect(identification.props('idShortTitle')).toBe('detail.fields.idShort')
    expect(identification.props('vChipContent')).toBe('detail.fallbackName')
  })

  it('shows the shared blocks in the order of the submodel element view', () => {
    const html = mountCompanyDetail().html()
    const order = [
      'identification-element-stub',
      'administrative-information-element-stub',
      'display-name-element-stub',
      'description-element-stub',
      'company-property-stub',
    ].map(tag => html.indexOf('<' + tag))

    expect(order.every(index => index >= 0)).toBe(true)
    expect(order).toEqual(order.toSorted((a, b) => a - b))
  })
})
