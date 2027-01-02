// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { shallowRef } from 'vue'
import AssetInformation from '@/components/UIComponents/AssetInformation.vue'

const getBlobUrlMock = vi.fn(async () => '')
const getProductImageUrlByAasIdMock = vi.fn(async () => ({ url: '', isExternal: false }))

vi.mock('@/composables/UrlUtils', () => ({
  useUrlUtils: () => ({
    getBlobUrl: getBlobUrlMock,
  }),
}))

vi.mock('@/composables/AAS/SubmodelTemplates/TechnicalData_v1_2Utils', () => ({
  useTechnicalData_v1_2Utils: () => ({
    getProductImageUrlByAasId: getProductImageUrlByAasIdMock,
  }),
}))

const dppViewerLocation = shallowRef<{ path: string } | undefined>(undefined)

vi.mock('@/composables/DppViewerLink', () => ({
  useDppViewerLink: () => dppViewerLocation,
}))

vi.mock('@/store/AASDataStore', () => ({
  useAASStore: () => ({
    getSelectedAAS: {
      id: 'aas-1',
    },
  }),
}))

describe('AssetInformation.vue QR visibility', () => {
  beforeEach(() => {
    dppViewerLocation.value = undefined
  })

  function mountAssetInformation (globalAssetId: string) {
    return mount(AssetInformation, {
      props: {
        assetObject: {
          assetKind: 'Instance',
          globalAssetId,
          specificAssetIds: [],
        },
      },
      global: {
        renderStubDefaultSlot: true,
        stubs: {
          'IdentificationElement': true,
          'SpecificAssetIds': true,
          'GlobalAssetQrCode': true,
          'v-container': true,
          'v-list': true,
          'v-divider': true,
          'InfoExpansionPanel': true,
          'v-icon': true,
          'v-img': true,
          'v-alert': true,
          'v-btn': true,
        },
      },
    })
  }

  it.each([
    ['url', 'https://example.com/asset/123'],
    ['urn', 'urn:uuid:550e8400-e29b-41d4-a716-446655440000'],
    ['iri', 'https://example.com/ids/aas/1000_2000_3000_4000'],
    ['irdi', '0173-1#02-BAF016#008'],
    ['generic', 'asset-id-plain-string'],
  ])('shows QR panel for %s global asset ID', (_label, globalAssetId) => {
    const wrapper = mountAssetInformation(globalAssetId)

    expect(wrapper.find('info-expansion-panel-stub').exists()).toBe(true)
  })

  it('hides QR panel for empty global asset ID', () => {
    const wrapper = mountAssetInformation(' '.repeat(3))

    expect(wrapper.find('info-expansion-panel-stub').exists()).toBe(false)
  })

  it('links to the DPP Viewer only when it has a DPP for the selected AAS', () => {
    expect(mountAssetInformation('urn:asset:1').find('v-alert-stub').exists()).toBe(false)

    dppViewerLocation.value = { path: '/modules/dppviewer' }
    const wrapper = mountAssetInformation('urn:asset:1')

    expect(wrapper.find('v-btn-stub').attributes('to')).toBeDefined()
    expect(wrapper.find('v-btn-stub').attributes('text')).toBe('Open')
    expect(wrapper.find('v-alert-stub').text()).toContain('Digital Product Passport')
  })
})
