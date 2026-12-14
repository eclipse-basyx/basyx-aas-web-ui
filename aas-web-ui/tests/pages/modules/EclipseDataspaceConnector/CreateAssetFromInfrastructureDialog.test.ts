// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { flushPromises, shallowMount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import CreateAssetFromInfrastructureDialog from '@/pages/modules/EclipseDataspaceConnector/components/Assets/Dialogs/CreateAssetFromInfrastructureDialog.vue'
import InfrastructureSelectionDrawers from '@/pages/modules/EclipseDataspaceConnector/components/Shared/InfrastructureSelectionDrawers.vue'

const mocks = vi.hoisted(() => ({
  createAsset: vi.fn(),
  dispatchSnackbar: vi.fn(),
  showFailureMessage: vi.fn(),
}))

vi.mock('@/composables/Client/CatenaXEdcClient', () => ({
  useCatenaXEdcClient: () => ({ createAsset: mocks.createAsset }),
}))

vi.mock('@/store/NavigationStore', () => ({
  useNavigationStore: () => ({ dispatchSnackbar: mocks.dispatchSnackbar }),
}))

vi.mock('@/store/InfrastructureStore', () => ({
  useInfrastructureStore: () => ({ getInfrastructures: [] }),
}))

vi.mock('@/composables/AAS/SubmodelDisplay', () => ({
  useSubmodelDisplay: () => ({ smTitleToDisplay: (submodel: any) => submodel.idShort }),
}))

// The asset ID of a Submodel is `assetId`, so two Submodels can share one
vi.mock('@/pages/modules/EclipseDataspaceConnector/composables/EdcAssetFromAas', () => ({
  useEdcAssetFromAas: () => ({
    createAasEdcAsset: (aas: any) => ({ '@id': `asset-${aas?.aas?.id}` }),
    createSmEdcAsset: (_aas: any, submodel: any) => ({ '@id': submodel.assetId }),
  }),
}))

vi.mock('@/pages/modules/EclipseDataspaceConnector/composables/EdcRequestFailure', () => ({
  edcRequestFailureText: (result: any) => `status ${result.status}`,
  useEdcRequestFailureMessage: () => ({ showFailureMessage: mocks.showFailureMessage }),
}))

vi.mock('@/pages/modules/EclipseDataspaceConnector/composables/EdcDialogRoute', async () => {
  const { ref } = await import('vue')
  return { useEdcDialogRoute: () => ({ dialogState: () => ref(null) }) }
})

const aas = { aas: { id: 'aas1' } }

function submodel (idShort: string, assetId = `asset-${idShort}`): any {
  return { id: `urn:sm:${idShort}`, idShort, assetId }
}

const created = { success: true, status: 200, data: {} }
const conflict = { success: false, status: 409 }
const failed = { success: false, status: 500 }

/** Answers `createAsset` per asset ID */
function respondWith (results: Record<string, unknown>): void {
  mocks.createAsset.mockImplementation(async (_proxyId: string, asset: any) => results[asset['@id']])
}

async function mountDialog (submodels: any[]) {
  const wrapper = shallowMount(CreateAssetFromInfrastructureDialog, {
    props: { modelValue: true, proxyId: 'proxy-a' },
    global: {
      stubs: {
        'InfrastructureDialog': { template: '<div><slot name="drawers" /><slot /><slot name="status" /><slot name="actions" /></div>' },
        'v-btn': { props: ['text', 'disabled'], emits: ['click'], template: '<button :disabled="disabled" @click="$emit(\'click\')">{{ text }}</button>' },
      },
    },
  })
  const drawers = wrapper.findComponent(InfrastructureSelectionDrawers)
  drawers.vm.$emit('update:aas', aas)
  drawers.vm.$emit('update:submodels', submodels)
  await flushPromises()
  return wrapper
}

function button (wrapper: Awaited<ReturnType<typeof mountDialog>>, text: string) {
  return wrapper.findAll('button').find(button => button.text() === text)!
}

async function create (wrapper: Awaited<ReturnType<typeof mountDialog>>, text = 'Create AAS and Submodel Assets'): Promise<void> {
  await button(wrapper, text).trigger('click')
  await flushPromises()
}

function createdAssetIds (): string[] {
  return mocks.createAsset.mock.calls.map(([, asset]) => asset['@id'])
}

describe('CreateAssetFromInfrastructureDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('creates each asset ID once and closes', async () => {
    respondWith({ 'asset-aas1': created, 'asset-shared': created })
    // Both Submodels map to the same asset
    const wrapper = await mountDialog([submodel('Nameplate', 'asset-shared'), submodel('Nameplate2', 'asset-shared')])

    await create(wrapper)

    expect(createdAssetIds()).toEqual(['asset-aas1', 'asset-shared'])
    expect(mocks.createAsset).toHaveBeenCalledWith('proxy-a', expect.any(Object))
    expect(mocks.dispatchSnackbar).toHaveBeenCalledWith(expect.objectContaining({
      color: 'success',
      text: 'Successfully created 2 Assets.',
    }))
    expect(wrapper.emitted('assets-created')).toEqual([['asset-aas1']])
    expect(wrapper.emitted('update:modelValue')).toEqual([[false]])
  })

  it('creates only the asset of the AAS', async () => {
    respondWith({ 'asset-aas1': created })
    const wrapper = await mountDialog([submodel('Nameplate')])

    await create(wrapper, 'Create AAS Asset')

    expect(createdAssetIds()).toEqual(['asset-aas1'])
    expect(mocks.dispatchSnackbar).toHaveBeenCalledWith(expect.objectContaining({
      color: 'success',
      text: 'Successfully created 1 Asset.',
    }))
    expect(wrapper.emitted('assets-created')).toEqual([['asset-aas1']])
    expect(wrapper.emitted('update:modelValue')).toEqual([[false]])
  })

  it('creates only the assets of the selected Submodels and selects the first one', async () => {
    respondWith({ 'asset-Nameplate': created, 'asset-TechnicalData': created })
    const wrapper = await mountDialog([submodel('Nameplate'), submodel('TechnicalData')])

    await create(wrapper, 'Create Submodel Assets')

    expect(createdAssetIds()).toEqual(['asset-Nameplate', 'asset-TechnicalData'])
    expect(mocks.dispatchSnackbar).toHaveBeenCalledWith(expect.objectContaining({
      color: 'success',
      text: 'Successfully created 2 Assets.',
    }))
    expect(wrapper.emitted('assets-created')).toEqual([['asset-Nameplate']])
    expect(wrapper.emitted('update:modelValue')).toEqual([[false]])
  })

  it('disables creating Submodel assets without a selected Submodel', async () => {
    const wrapper = await mountDialog([])

    expect(button(wrapper, 'Create Submodel Assets').attributes('disabled')).toBeDefined()
    expect(button(wrapper, 'Create AAS Asset').attributes('disabled')).toBeUndefined()
    expect(button(wrapper, 'Create AAS and Submodel Assets').attributes('disabled')).toBeUndefined()
  })

  it('names the Submodel asset in the singular for one selected Submodel', async () => {
    respondWith({ 'asset-Nameplate': created })
    const wrapper = await mountDialog([submodel('Nameplate')])

    await create(wrapper, 'Create Submodel Asset')

    expect(createdAssetIds()).toEqual(['asset-Nameplate'])
  })

  it('counts an existing asset (409) as no failure', async () => {
    respondWith({ 'asset-aas1': created, 'asset-Nameplate': conflict })
    const wrapper = await mountDialog([submodel('Nameplate')])

    await create(wrapper)

    expect(mocks.showFailureMessage).not.toHaveBeenCalled()
    expect(mocks.dispatchSnackbar).toHaveBeenCalledWith(expect.objectContaining({
      color: 'success',
      text: 'Created 1 Asset, 1 already existed.',
    }))
    expect(wrapper.emitted('assets-created')).toEqual([['asset-aas1']])
    expect(wrapper.emitted('update:modelValue')).toEqual([[false]])
  })

  it('informs when all assets existed already', async () => {
    respondWith({ 'asset-aas1': conflict, 'asset-Nameplate': conflict })
    const wrapper = await mountDialog([submodel('Nameplate')])

    await create(wrapper)

    expect(mocks.dispatchSnackbar).toHaveBeenCalledWith(expect.objectContaining({
      color: 'info',
      text: '2 Assets already existed.',
    }))
    // The existing Asset of the AAS is selected
    expect(wrapper.emitted('assets-created')).toEqual([['asset-aas1']])
  })

  it('names the failed assets and stays open after a partial failure', async () => {
    respondWith({ 'asset-aas1': created, 'asset-Nameplate': conflict, 'asset-TechnicalData': failed })
    const wrapper = await mountDialog([submodel('Nameplate'), submodel('TechnicalData')])

    await create(wrapper)

    expect(mocks.dispatchSnackbar).not.toHaveBeenCalled()
    expect(mocks.showFailureMessage).toHaveBeenCalledWith(
      'Created 1 Asset, 1 already existed, 1 failed.',
      'Submodel TechnicalData:\nstatus 500',
      'warning',
    )
    // The list is reloaded for the created asset, nothing is selected
    expect(wrapper.emitted('assets-created')).toEqual([[]])
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  })

  it('reports an error when no asset could be created', async () => {
    respondWith({ 'asset-aas1': failed, 'asset-Nameplate': failed })
    const wrapper = await mountDialog([submodel('Nameplate')])

    await create(wrapper)

    expect(mocks.showFailureMessage).toHaveBeenCalledWith(
      'Failed to create 2 Assets.',
      'AAS:\nstatus 500\n\nSubmodel Nameplate:\nstatus 500',
      'error',
    )
    expect(wrapper.emitted('assets-created')).toBeUndefined()
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  })
})
