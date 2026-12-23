// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createVuetify } from 'vuetify'
import { TIMESPAN_SEMANTIC_ID } from '@/components/SubmodelElements/DateTimeRange/timespan'
import OperationResultValue from '@/components/SubmodelElements/OperationResultValue.vue'
import SubmodelElementView from '@/components/SubmodelElementView.vue'
import { useOperationResultStore } from '@/store/OperationResultStore'
import { decorateResolvedOperationNode } from '@/utils/AAS/OperationTreeUtils'

const mocks = vi.hoisted(() => ({
  dispatchSelectedNode: vi.fn(),
  fetchCds: vi.fn().mockResolvedValue([]),
  fetchSme: vi.fn(),
  mutateOperation: vi.fn(),
  reloadTree: vi.fn(),
  draftFor: vi.fn<(key: string) => { min: string | null, max: string | null, incomplete: boolean } | undefined>(() => undefined),
  selectedNode: null as any,
}))

vi.mock('vue-router', () => ({
  useRoute: () => ({ name: 'AASEditor', query: {} }),
}))

vi.mock('@/store/AASDataStore', () => ({
  useAASStore: () => ({
    getSelectedAAS: { id: 'aas' },
    getSelectedNode: mocks.selectedNode,
    dispatchSelectedNode: mocks.dispatchSelectedNode,
  }),
}))

vi.mock('@/store/InfrastructureStore', () => ({
  useInfrastructureStore: () => ({
    getAASRegistryURL: '',
    getSubmodelRegistryURL: '',
  }),
}))

vi.mock('@/store/NavigationStore', () => ({
  useNavigationStore: () => ({
    getAutoSync: { state: false, interval: 3000 },
    dispatchTriggerTreeviewReload: mocks.reloadTree,
  }),
}))

vi.mock('@/store/OperationInputStore', () => ({
  useOperationInputStore: () => ({ draftFor: mocks.draftFor, setDraft: vi.fn(), clearDraft: vi.fn() }),
}))

vi.mock('@/composables/AAS/OperationTreeMutation', () => ({
  useOperationTreeMutation: () => ({ mutateOperation: mocks.mutateOperation }),
}))

vi.mock('@/composables/AAS/SMEHandling', () => ({
  useSMEHandling: () => ({ fetchSme: mocks.fetchSme }),
}))

vi.mock('@/composables/AAS/ConceptDescriptionHandling', () => ({
  useConceptDescriptionHandling: () => ({ fetchCds: mocks.fetchCds }),
}))

vi.mock('@/composables/AAS/ReferableUtils', () => ({
  useReferableUtils: () => ({ nameToDisplay: vi.fn(() => '') }),
}))

describe('SubmodelElementView Operation-owned inline updates', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.selectedNode = decorateResolvedOperationNode(
      { modelType: 'Property', idShort: 'numberA', valueType: 'xs:boolean', value: 'false' },
      '/operations/op',
      ['inputVariables', 0, 'value'],
    )
    const updatedNode = decorateResolvedOperationNode(
      { modelType: 'Property', idShort: 'numberA', valueType: 'xs:boolean', value: 'true' },
      '/operations/op',
      ['inputVariables', 0, 'value'],
    )
    mocks.mutateOperation.mockResolvedValue({ success: true })
    mocks.fetchSme.mockResolvedValue(updatedNode)
  })

  it('synchronizes the selected tree node without requesting a full tree reload', async () => {
    const slotStub = { template: '<div><slot /></div>' }
    const wrapper = mount(SubmodelElementView, {
      global: {
        plugins: [createPinia()],
        stubs: {
          'v-container': slotStub,
          'v-card': slotStub,
          'v-list': slotStub,
          'v-divider': true,
          'Property': {
            name: 'Property',
            template: '<button data-testid="toggle" @click="$emit(\'update-value\', true)" />',
          },
          'IdentificationElement': true,
          'LastSync': true,
        },
      },
    })
    await flushPromises()

    await wrapper.get('[data-testid="toggle"]').trigger('click')
    await flushPromises()

    expect(mocks.mutateOperation).toHaveBeenCalledOnce()
    expect(mocks.dispatchSelectedNode).toHaveBeenCalledWith(expect.objectContaining({ value: 'true' }))
    expect(mocks.reloadTree).not.toHaveBeenCalled()
  })

  it('shows the last invocation for an output tree node without enabling persistence', async () => {
    const pinia = createPinia()
    const records = { modelType: 'SubmodelElementCollection', idShort: 'Records', value: [] }
    mocks.selectedNode = decorateResolvedOperationNode(records, '/operations/readrecords', ['outputVariables', 0, 'value'])
    useOperationResultStore(pinia).remember('/operations/readrecords', {
      modelType: 'Operation', idShort: 'ReadRecords', outputVariables: [{ value: records }],
    }, { outputArguments: [{ value: { ...records, value: [{ modelType: 'Property', idShort: 'Temperature', value: '20.5', valueType: 'xs:double' }] } }] })
    const slotStub = { template: '<div><slot /></div>' }
    const wrapper = mount(SubmodelElementView, {
      global: {
        plugins: [pinia],
        stubs: {
          'v-container': slotStub, 'v-card': slotStub, 'v-list': slotStub, 'v-icon': true,
          'v-divider': true, 'IdentificationElement': true, 'LastSync': true,
          'OperationResultValue': true,
        },
      },
    })
    await flushPromises()
    expect(wrapper.text()).toContain('Last run')
    expect(wrapper.findComponent(OperationResultValue).props('element').value).toEqual([{ modelType: 'Property', idShort: 'Temperature', value: '20.5', valueType: 'xs:double' }])
    expect(mocks.selectedNode.value).toEqual([])
    expect(mocks.mutateOperation).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it.each([
    { idShort: 'Timespan', min: '2026-05-05T00:00:00.000Z', max: '2026-05-09T00:00:00.000Z', incomplete: false },
    { idShort: 'Window', min: '2026-05-09T00:00:00', max: '2026-05-05T00:00:00', incomplete: true },
    { idShort: 'Window', min: null, max: null, incomplete: true },
  ])('shows the session bounds for $idShort in the read-only Range view ($min, $max)', async ({ idShort, ...draft }) => {
    mocks.selectedNode = decorateResolvedOperationNode(
      { modelType: 'Range', idShort, valueType: 'xs:dateTime', min: '2026-01-01T00:00:00Z', max: '2026-01-02T00:00:00Z',
        semanticId: idShort === 'Timespan' ? { type: 'ExternalReference', keys: [{ type: 'GlobalReference', value: TIMESPAN_SEMANTIC_ID }] } : undefined },
      '/operations/op',
      ['inputVariables', 0, 'value'],
    )
    mocks.draftFor.mockReturnValue(draft)
    const slotStub = { template: '<div><slot /></div>' }
    const wrapper = mount(SubmodelElementView, {
      global: {
        plugins: [createPinia()],
        stubs: {
          'v-container': slotStub,
          'v-card': slotStub,
          'v-list': slotStub,
          'v-divider': true,
          'Range': {
            name: 'Range',
            props: ['rangeObject'],
            template: '<div data-testid="range">{{ rangeObject.min }}|{{ rangeObject.max }}</div>',
          },
          'IdentificationElement': true,
          'LastSync': true,
          'SemanticId': true,
        },
      },
    })
    await flushPromises()

    expect(mocks.draftFor).toHaveBeenCalledWith(
      '/operations/op#/inputVariables/0/value',
      mocks.selectedNode.persistence.expectedJson,
    )
    expect(wrapper.get('[data-testid="range"]').text()).toBe([draft.min, draft.max].join('|'))
    wrapper.unmount()
  })

  it('starts with the concept description panels collapsed', async () => {
    mocks.selectedNode = {
      modelType: 'Property',
      idShort: 'temperature',
      conceptDescriptions: [{ id: 'https://example.com/ids/cd/Temperature', modelType: 'ConceptDescription' }],
    }
    const wrapper = mount(SubmodelElementView, {
      global: {
        plugins: [createPinia(), createVuetify()],
        stubs: {
          ConceptDescription: true,
          IdentificationElement: true,
          LastSync: true,
          Property: true,
        },
      },
    })
    await flushPromises()

    expect(wrapper.findAll('.v-expansion-panel')).not.toHaveLength(0)
    expect(wrapper.find('.v-expansion-panel--active').exists()).toBe(false)
    wrapper.unmount()
  })
})
