// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import EdcResourceListDrawer from '@/pages/modules/EclipseDataspaceConnector/components/Shared/EdcResourceListDrawer.vue'

const slotStub = { template: '<div><slot /></div>' }

function mountDrawer (items: any[], autoLoadPaused: boolean) {
  return mount(EdcResourceListDrawer, {
    props: {
      items,
      listLoading: false,
      pageLoading: false,
      isSelected: () => false,
      label: 'Asset',
      labelPlural: 'Assets',
      icon: 'mdi-code-json',
      reloadTooltip: 'Reload Asset List',
      autoLoadPaused,
      checkedCount: 15_000,
    },
    global: {
      stubs: {
        'v-navigation-drawer': slotStub,
        'v-card': slotStub,
        'v-card-title': slotStub,
        'v-card-text': slotStub,
        'v-list': slotStub,
        'v-virtual-scroll': { props: ['items'], template: '<div><div v-for="item in items" :key="item[\'@id\']">{{ item[\'@id\'] }}</div></div>' },
        'v-tooltip': true,
        'v-divider': true,
        'v-btn': { props: ['text'], emits: ['click'], template: '<button @click="$emit(\'click\')">{{ text }}</button>' },
      },
    },
  })
}

describe('EdcResourceListDrawer', () => {
  it('offers to load more when the list stopped loading by itself without an item', async () => {
    const wrapper = mountDrawer([], true)

    expect(wrapper.text()).toContain('No matches in the first 15,000 Assets')
    await wrapper.find('button').trigger('click')

    expect(wrapper.emitted('load-more')).toHaveLength(1)
  })

  it('offers to load more below the items when the list stopped loading by itself', async () => {
    const wrapper = mountDrawer([{ '@id': 'push-1' }], true)

    expect(wrapper.text()).toContain('push-1')
    expect(wrapper.text()).toContain('No further matches in the first 15,000 Assets')
    await wrapper.find('button').trigger('click')

    expect(wrapper.emitted('load-more')).toHaveLength(1)
  })

  it('shows the empty state of the list while it may load more by itself', () => {
    const wrapper = mountDrawer([], false)

    expect(wrapper.text()).not.toContain('Load more')
  })
})
