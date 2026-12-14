// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import DeleteAssetDialog from '@/pages/modules/EclipseDataspaceConnector/components/Assets/Dialogs/DeleteAssetDialog.vue'

const mocks = vi.hoisted(() => ({
  deleteAsset: vi.fn(),
  deleteContractDefinition: vi.fn(),
  dispatchSnackbar: vi.fn(),
  queryContractDefinitions: vi.fn(),
  updateContractDefinition: vi.fn(),
}))

vi.mock('@/composables/Client/CatenaXEdcClient', () => ({
  useCatenaXEdcClient: () => ({
    deleteAsset: mocks.deleteAsset,
    deleteContractDefinition: mocks.deleteContractDefinition,
    queryContractDefinitions: mocks.queryContractDefinitions,
    updateContractDefinition: mocks.updateContractDefinition,
  }),
}))

vi.mock('@/store/NavigationStore', () => ({
  useNavigationStore: () => ({
    getSnackbar: { status: false },
    dispatchSnackbar: mocks.dispatchSnackbar,
  }),
}))

const slotStub = { template: '<div><slot /></div>' }
const asset = { '@id': 'asset-1' }
const agreementConflict = 'The asset cannot be deleted, because it is referenced by a contract agreement'

function contractOf (id: string, assetId = asset['@id']): Record<string, unknown> {
  return {
    '@id': id,
    'assetsSelector': { operandLeft: 'https://w3id.org/edc/v0.0.1/ns/id', operator: '=', operandRight: assetId },
  }
}

async function openDialog ({ settle = true } = {}) {
  const wrapper = mount(DeleteAssetDialog, {
    props: { modelValue: false, asset },
    global: {
      stubs: {
        'v-dialog': slotStub,
        'v-sheet': slotStub,
        'v-card-title': slotStub,
        'v-card-text': slotStub,
        'v-card-actions': slotStub,
        'v-alert': slotStub,
        'v-list': slotStub,
        'v-list-item': slotStub,
        'v-divider': true,
        'v-spacer': true,
        'v-btn': { props: ['text', 'disabled'], template: '<button :disabled="disabled">{{ text }}</button>' },
      },
    },
  })
  // The referencing contracts are loaded when the dialog opens
  await wrapper.setProps({ modelValue: true })
  if (settle) {
    await flushPromises()
  }
  return wrapper
}

async function clickDelete (wrapper: Awaited<ReturnType<typeof openDialog>>): Promise<void> {
  await wrapper.findAll('button').find(button => button.text() === 'Delete')!.trigger('click')
  await flushPromises()
}

describe('DeleteAssetDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.queryContractDefinitions.mockResolvedValue({ success: true, data: [contractOf('contract-1'), contractOf('contract-2', 'other-asset')] })
    mocks.deleteContractDefinition.mockResolvedValue({ success: true })
    mocks.updateContractDefinition.mockResolvedValue({ success: true })
    mocks.deleteAsset.mockResolvedValue({ success: true })
  })

  it('deletes the referencing contracts after the asset', async () => {
    const wrapper = await openDialog()

    await clickDelete(wrapper)

    expect(mocks.deleteContractDefinition).toHaveBeenCalledTimes(1)
    expect(mocks.deleteContractDefinition).toHaveBeenCalledWith('default', 'contract-1')
    expect(mocks.deleteAsset).toHaveBeenCalledWith('default', 'asset-1')
    expect(mocks.deleteAsset.mock.invocationCallOrder[0]).toBeLessThan(mocks.deleteContractDefinition.mock.invocationCallOrder[0]!)
    expect(wrapper.emitted('deleted')).toHaveLength(1)
    expect(mocks.dispatchSnackbar).not.toHaveBeenCalled()
  })

  it('finds the referencing contracts on all pages, also in "in" and combined criteria', async () => {
    const otherContracts = Array.from({ length: 500 }, (_, index) => contractOf(`other-${index}`, 'other-asset'))
    // The same pages when the dialog opens and after the asset is deleted
    mocks.queryContractDefinitions.mockImplementation(async (_, { querySpec }) => querySpec.offset === 0
      ? { success: true, data: otherContracts }
      : {
          success: true,
          data: [
            { '@id': 'contract-in', 'assetsSelector': { operandLeft: 'id', operator: 'in', operandRight: ['asset-1'] } },
            { '@id': 'contract-combined', 'assetsSelector': [
              { operandLeft: 'https://w3id.org/edc/v0.0.1/ns/id', operator: '=', operandRight: 'asset-1' },
              { operandLeft: 'type', operator: '=', operandRight: 'data' },
            ] },
            { '@id': 'contract-all-assets', 'assetsSelector': [] },
          ],
        })
    const wrapper = await openDialog()

    await clickDelete(wrapper)

    expect(mocks.queryContractDefinitions).toHaveBeenNthCalledWith(2, 'default', {
      querySpec: expect.objectContaining({ offset: 500, limit: 500 }),
    })
    // A contract with an empty selector selects all assets and is kept
    expect(mocks.deleteContractDefinition.mock.calls.map(([, contractId]) => contractId)).toEqual(['contract-in', 'contract-combined'])
    expect(mocks.updateContractDefinition).not.toHaveBeenCalled()
    expect(mocks.deleteAsset).toHaveBeenCalledWith('default', 'asset-1')
  })

  it('removes the asset from contracts naming other assets too, and lists those assets', async () => {
    const contractIn = {
      '@context': { '@vocab': 'https://w3id.org/edc/v0.0.1/ns/' },
      '@id': 'contract-in',
      'accessPolicyId': 'access',
      'contractPolicyId': 'usage',
      'assetsSelector': [
        { operandLeft: 'https://w3id.org/edc/v0.0.1/ns/id', operator: 'in', operandRight: ['asset-0', 'asset-1', 'asset-2'] },
        { operandLeft: 'type', operator: '=', operandRight: 'data' },
      ],
    }
    mocks.queryContractDefinitions.mockResolvedValue({ success: true, data: [contractIn, contractOf('contract-1')] })
    const wrapper = await openDialog()

    expect(wrapper.text()).toContain('contract-in keeps asset-0, asset-2')

    await clickDelete(wrapper)

    expect(mocks.deleteContractDefinition).toHaveBeenCalledTimes(1)
    expect(mocks.deleteContractDefinition).toHaveBeenCalledWith('default', 'contract-1')
    // The other criteria are kept, dropping them would widen the selector
    expect(mocks.updateContractDefinition).toHaveBeenCalledWith('default', 'contract-in', {
      ...contractIn,
      assetsSelector: [
        { operandLeft: 'https://w3id.org/edc/v0.0.1/ns/id', operator: 'in', operandRight: ['asset-0', 'asset-2'] },
        { operandLeft: 'type', operator: '=', operandRight: 'data' },
      ],
    })
    expect(wrapper.emitted('deleted')).toHaveLength(1)
  })

  it('waits for the referencing contracts before deleting', async () => {
    let resolveContracts: (result: unknown) => void = () => {}
    mocks.queryContractDefinitions.mockReturnValueOnce(new Promise(resolve => (resolveContracts = resolve)))
    const wrapper = await openDialog({ settle: false })

    expect(wrapper.findAll('button').find(button => button.text() === 'Delete')!.attributes('disabled')).toBeDefined()

    resolveContracts({ success: true, data: [contractOf('contract-1')] })
    await flushPromises()
    await clickDelete(wrapper)

    expect(mocks.deleteContractDefinition).toHaveBeenCalledWith('default', 'contract-1')
  })

  it('checks the contracts again when they could not be checked before', async () => {
    mocks.queryContractDefinitions.mockResolvedValueOnce({ success: false, status: 502 })
    const wrapper = await openDialog()

    expect(wrapper.text()).toContain('The contracts referencing this asset could not be checked. They are checked again when the asset is deleted.')

    await clickDelete(wrapper)

    expect(mocks.deleteAsset).toHaveBeenCalledWith('default', 'asset-1')
    expect(mocks.deleteContractDefinition).toHaveBeenCalledWith('default', 'contract-1')
  })

  it('warns if the contracts cannot be checked after the asset was deleted', async () => {
    const wrapper = await openDialog()
    mocks.queryContractDefinitions.mockResolvedValue({ success: false, status: 502 })

    await clickDelete(wrapper)

    expect(mocks.deleteAsset).toHaveBeenCalledWith('default', 'asset-1')
    expect(mocks.deleteContractDefinition).not.toHaveBeenCalled()
    expect(mocks.dispatchSnackbar).toHaveBeenCalledWith(expect.objectContaining({
      color: 'warning',
      baseError: 'The Asset was deleted, but the Contracts referencing it could not be checked.',
    }))
    expect(wrapper.emitted('deleted')).toHaveLength(1)
  })

  it('changes the contracts as they are after the asset was deleted, not as when the dialog opened', async () => {
    const contractIn = (assetIds: string[]) => ({
      '@id': 'contract-in',
      'assetsSelector': { operandLeft: 'id', operator: 'in', operandRight: assetIds },
    })
    mocks.queryContractDefinitions.mockResolvedValueOnce({ success: true, data: [contractOf('contract-1'), contractIn(['asset-0', 'asset-1'])] })
    const wrapper = await openDialog()

    expect(wrapper.text()).toContain('The contracts are checked again when the asset is deleted')

    // Meanwhile contract-in names another asset, and contract-new was created
    mocks.queryContractDefinitions.mockResolvedValueOnce({
      success: true,
      data: [contractOf('contract-1'), contractIn(['asset-0', 'asset-1', 'asset-2']), contractOf('contract-new')],
    })
    await clickDelete(wrapper)

    expect(mocks.deleteContractDefinition.mock.calls.map(([, contractId]) => contractId)).toEqual(['contract-1', 'contract-new'])
    expect(mocks.updateContractDefinition).toHaveBeenCalledWith('default', 'contract-in', contractIn(['asset-0', 'asset-2']))
  })

  it('keeps all contracts if an agreement keeps the asset', async () => {
    mocks.deleteAsset.mockResolvedValue({ success: false, status: 409, details: agreementConflict })
    const wrapper = await openDialog()

    await clickDelete(wrapper)

    expect(mocks.deleteContractDefinition).not.toHaveBeenCalled()
    expect(mocks.updateContractDefinition).not.toHaveBeenCalled()
    expect(mocks.dispatchSnackbar).toHaveBeenCalledWith(expect.objectContaining({
      color: 'error',
      baseError: 'Failed to delete Asset.',
      extendedError: agreementConflict,
    }))
    expect(wrapper.emitted('deleted')).toBeUndefined()
  })

  it('warns about the contracts left over after the asset was deleted', async () => {
    mocks.queryContractDefinitions.mockResolvedValue({ success: true, data: [contractOf('contract-1'), contractOf('contract-3'), contractOf('contract-4')] })
    mocks.deleteContractDefinition
      .mockResolvedValueOnce({ success: true })
      .mockResolvedValueOnce({ success: false, status: 502 })
      // Deleted meanwhile, so not left over
      .mockResolvedValueOnce({ success: false, status: 404 })
    const wrapper = await openDialog()

    await clickDelete(wrapper)

    expect(mocks.deleteContractDefinition).toHaveBeenCalledTimes(3)
    expect(mocks.dispatchSnackbar).toHaveBeenCalledWith(expect.objectContaining({
      color: 'warning',
      baseError: 'The Asset was deleted, but the following Contracts still reference it.',
      extendedError: 'contract-3: The EDC responded with HTTP 502.',
    }))
    expect(wrapper.emitted('deleted')).toHaveLength(1)
  })
})
