// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import Assets from '@/pages/modules/EclipseDataspaceConnector/components/Assets/Assets.vue'

vi.mock('@/composables/Client/CatenaXEdcClient', () => ({
  useCatenaXEdcClient: () => ({ updateAsset: vi.fn() }),
}))

vi.mock('@/pages/modules/EclipseDataspaceConnector/composables/EdcAssetTypeQuery', () => ({
  useEdcAssetTypeQuery: () => ({ queryAssetsOfTypePage: vi.fn() }),
}))

vi.mock('@/pages/modules/EclipseDataspaceConnector/composables/EdcDialogRoute', () => ({
  useEdcDialogRoute: () => ({ dialogOpen: () => ref(false) }),
}))

const assets = [
  { '@id': 'asset-1', 'properties': { name: 'Nameplate Submodel' } },
  { '@id': 'asset-2', 'properties': {} },
]

function mountAssets () {
  return mount(Assets, {
    global: {
      stubs: {
        // The list of the tab: one item per asset, with its title and subtitle
        EdcResourceTab: {
          setup: () => ({ assets }),
          template: `<div>
            <div v-for="item in assets" :key="item['@id']" class="asset">
              <div class="title"><slot name="item-title" :item="item" /></div>
              <div class="subtitle"><slot name="item-subtitle" :item="item" /></div>
            </div>
          </div>`,
        },
      },
    },
  })
}

describe('Assets', () => {
  it('titles an asset by its name and shows its ID below, or by its ID alone without a name', () => {
    const wrapper = mountAssets()

    const titles = wrapper.findAll('.asset').map(asset => [asset.find('.title').text(), asset.find('.subtitle').text()])
    expect(titles).toEqual([['Nameplate SM', 'asset-1'], ['asset-2', '']])
  })
})
