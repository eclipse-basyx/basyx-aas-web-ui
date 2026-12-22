// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { flushPromises, shallowMount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { nextTick, reactive } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import EclipseDataspaceConnector from '@/pages/modules/EclipseDataspaceConnector/index.vue'
import { buildModuleRouteMeta, type ModuleRouteMeta } from '@/utils/ModuleRouteUtils'

const infrastructureStore = reactive({
  getSelectedInfrastructure: { template: 'catena-x', catenaX: { accessMode: 'edc' } },
})

vi.mock('@/store/InfrastructureStore', () => ({ useInfrastructureStore: () => infrastructureStore }))

describe('EclipseDataspaceConnector/index.vue', () => {
  it('leaves the open module when the infrastructure changes to direct access', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/aasviewer', name: 'AASViewer', component: { template: '<div />' } },
        {
          path: '/modules/eclipsedataspaceconnector/assets',
          component: { template: '<div />' },
          meta: buildModuleRouteMeta('EclipseDataspaceConnector', EclipseDataspaceConnector as ModuleRouteMeta),
        },
      ],
    })
    await router.push('/modules/eclipsedataspaceconnector/assets')
    const wrapper = shallowMount(EclipseDataspaceConnector, {
      global: { plugins: [router], renderStubDefaultSlot: true },
    })
    expect(wrapper.find('router-view-stub').exists()).toBe(true)

    infrastructureStore.getSelectedInfrastructure = { template: 'catena-x', catenaX: { accessMode: 'direct' } }
    await nextTick()
    // The tabs unmount before the redirect, so they send no request to the default EDC proxy
    expect(wrapper.find('router-view-stub').exists()).toBe(false)
    await flushPromises()

    expect(router.currentRoute.value.name).toBe('AASViewer')
  })
})
