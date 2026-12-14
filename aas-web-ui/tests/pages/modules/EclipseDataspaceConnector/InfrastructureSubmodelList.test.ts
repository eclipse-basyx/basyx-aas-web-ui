// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { flushPromises, shallowMount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import InfrastructureSubmodelList from '@/pages/modules/EclipseDataspaceConnector/components/Shared/InfrastructureSubmodelList.vue'
import { SUBMODEL_NOT_AUTHORIZED_ID_SHORT } from '@/utils/AAS/SubmodelUtils'

const mocks = vi.hoisted(() => ({
  fetchSmById: vi.fn(),
}))

vi.mock('@/composables/Client/SMRepositoryClient', () => ({
  useSMRepositoryClient: () => ({ fetchSmById: mocks.fetchSmById }),
}))

const infrastructure = {
  id: 'repo',
  name: 'Repository',
  template: 'full',
  components: {
    AASDiscovery: { url: '' },
    AASRegistry: { url: '' },
    SubmodelRegistry: { url: '' },
    AASRepo: { url: 'https://repo.test/shells' },
    SubmodelRepo: { url: 'https://repo.test/submodels' },
    ConceptDescriptionRepo: { url: '' },
  },
}

const aas = {
  id: 'urn:aas:1',
  modelType: 'AssetAdministrationShell',
  submodels: ['urn:sm:1', 'urn:sm:2'].map(value => ({
    type: 'ModelReference',
    keys: [{ type: 'Submodel', value }],
  })),
}

function submodel (id: string): any {
  return { id, idShort: id.split(':').at(-1), modelType: 'Submodel' }
}

// What `fetchSmById` returns for a Submodel the repository refused (401 or 403)
function unauthorizedPlaceholder (id: string): any {
  return { id, idShort: SUBMODEL_NOT_AUTHORIZED_ID_SHORT, modelType: 'Submodel' }
}

/** Answers `fetchSmById` per Submodel ID */
function respondWith (responses: Record<string, any>): void {
  mocks.fetchSmById.mockImplementation(async (id: string) => responses[id])
}

async function mountList () {
  const wrapper = shallowMount(InfrastructureSubmodelList, {
    props: { infrastructure: infrastructure as any, aas },
    global: {
      renderStubDefaultSlot: true,
      stubs: {
        'v-text-field': { template: '<div />' },
        'v-virtual-scroll': { props: ['items'], template: '<div><slot v-for="item in items" :item="item" /></div>' },
      },
    },
  })
  await flushPromises()
  return wrapper
}

function emptyStateTitle (wrapper: Awaited<ReturnType<typeof mountList>>): string | undefined {
  return wrapper.find('v-empty-state-stub').attributes('title')
}

function lastFailed (wrapper: Awaited<ReturnType<typeof mountList>>): unknown {
  return wrapper.emitted('update:failed')?.at(-1)?.[0]
}

describe('InfrastructureSubmodelList', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    setActivePinia(createPinia())
  })

  it('reports access denied when every Submodel was refused', async () => {
    respondWith({ 'urn:sm:1': unauthorizedPlaceholder('urn:sm:1'), 'urn:sm:2': unauthorizedPlaceholder('urn:sm:2') })

    const wrapper = await mountList()

    expect(mocks.fetchSmById).toHaveBeenCalledWith('urn:sm:1', 'urn:aas:1', infrastructure)
    expect(emptyStateTitle(wrapper)).toBe('Access Denied')
    expect(lastFailed(wrapper)).toBe(true)
  })

  it('reports the Submodels as not available when not every failure was a refusal', async () => {
    // An empty object stands for any other failed request, e.g. a 404 or a network error
    respondWith({ 'urn:sm:1': unauthorizedPlaceholder('urn:sm:1'), 'urn:sm:2': {} })

    const wrapper = await mountList()

    expect(emptyStateTitle(wrapper)).toBe('Submodels Not Available')
    expect(lastFailed(wrapper)).toBe(true)
  })

  it('lists the loaded Submodels and counts the refused ones', async () => {
    respondWith({ 'urn:sm:1': submodel('urn:sm:1'), 'urn:sm:2': unauthorizedPlaceholder('urn:sm:2') })

    const wrapper = await mountList()

    expect(wrapper.find('v-empty-state-stub').exists()).toBe(false)
    expect(wrapper.text()).toContain('1 of 2 Submodels could not be loaded')
    expect(lastFailed(wrapper) ?? false).toBe(false)
  })
})
