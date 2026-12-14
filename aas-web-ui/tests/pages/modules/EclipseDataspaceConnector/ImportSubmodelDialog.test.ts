// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { types as aasTypes } from '@aas-core-works/aas-core3.1-typescript'
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ImportSubmodelDialog from '@/pages/modules/EclipseDataspaceConnector/components/Catalog/Dialogs/ImportSubmodelDialog.vue'

const repository = {
  id: 'repo',
  name: 'Repository',
  template: 'full',
  components: {
    AASDiscovery: { url: '' },
    AASRegistry: { url: '' },
    SubmodelRegistry: { url: '' },
    AASRepo: { url: '' },
    SubmodelRepo: { url: 'https://repo.test/submodels' },
    ConceptDescriptionRepo: { url: '' },
  },
}

const mocks = vi.hoisted(() => ({
  postSubmodelToInfrastructure: vi.fn(),
  dispatchSnackbar: vi.fn(),
}))

vi.mock('@/composables/Client/SMRepositoryClient', () => ({
  useSMRepositoryClient: () => ({ postSubmodelToInfrastructure: mocks.postSubmodelToInfrastructure }),
}))

vi.mock('@/store/InfrastructureStore', () => ({
  useInfrastructureStore: () => ({ getInfrastructures: [repository] }),
}))

vi.mock('@/store/NavigationStore', () => ({
  useNavigationStore: () => ({ getSnackbar: { status: false }, dispatchSnackbar: mocks.dispatchSnackbar }),
}))

const slotStub = { template: '<div><slot /></div>' }

function mountDialog () {
  return mount(ImportSubmodelDialog, {
    props: {
      modelValue: true,
      submodel: new aasTypes.Submodel('urn:sm:1', null, null, 'Nameplate'),
    },
    global: {
      stubs: {
        'v-dialog': slotStub,
        'v-sheet': slotStub,
        'v-card-title': slotStub,
        'v-card-text': slotStub,
        'v-card-actions': slotStub,
        'v-alert': slotStub,
        'v-divider': true,
        'v-spacer': true,
        // One button per infrastructure, to select it
        'v-select': {
          props: ['items'],
          emits: ['update:modelValue'],
          template: '<div><button v-for="item in items" :key="item.id" @click="$emit(\'update:modelValue\', item.id)">{{ item.name }}</button></div>',
        },
        'v-btn': { props: ['text', 'disabled'], emits: ['click'], template: '<button :disabled="disabled" @click="$emit(\'click\')">{{ text }}</button>' },
      },
    },
  })
}

let wrapper: ReturnType<typeof mountDialog>

async function clickButton (text: string): Promise<void> {
  await wrapper.findAll('button').find(button => button.text() === text)!.trigger('click')
  await flushPromises()
}

async function importIntoRepository (): Promise<void> {
  await clickButton('Repository')
  await clickButton('Import')
}

describe('ImportSubmodelDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('imports the Submodel into the selected infrastructure and closes', async () => {
    mocks.postSubmodelToInfrastructure.mockResolvedValue({ success: true, status: 201 })
    wrapper = mountDialog()

    await importIntoRepository()

    expect(mocks.postSubmodelToInfrastructure).toHaveBeenCalledWith(expect.objectContaining({ id: 'urn:sm:1' }), repository)
    expect(mocks.dispatchSnackbar).toHaveBeenCalledWith(expect.objectContaining({
      color: 'success',
      text: 'Successfully imported the Submodel into Repository.',
    }))
    expect(wrapper.emitted('update:modelValue')).toEqual([[false]])
  })

  it('shows that the Submodel already exists (409) and stays open', async () => {
    mocks.postSubmodelToInfrastructure.mockResolvedValue({ success: false, status: 409, details: 'Conflict' })
    wrapper = mountDialog()

    await importIntoRepository()

    expect(mocks.dispatchSnackbar).toHaveBeenCalledWith(expect.objectContaining({
      color: 'error',
      baseError: 'Failed to import the Submodel into Repository.',
      extendedError: 'A Submodel with this ID already exists in Repository.',
    }))
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  })

  it.each([
    [{ success: false, status: 401 }, 'Log in to Repository and try again.'],
    [{ success: false, status: 403 }, 'You have no permission to create Submodels in Repository.'],
    [{ success: false, failureKind: 'configuration' }, 'Repository has no Submodel Repository URL.'],
    [{ success: false, status: 500, details: 'Internal error' }, 'Internal error'],
    [{ success: false, status: 500 }, 'The Submodel Repository responded with HTTP 500.'],
    [{ success: false }, 'The Submodel Repository could not be reached.'],
    [{ success: false, details: 'Failed to fetch' }, 'The Submodel Repository could not be reached.'],
  ])('shows why the import failed: %o', async (result, extendedError) => {
    mocks.postSubmodelToInfrastructure.mockResolvedValue(result)
    wrapper = mountDialog()

    await importIntoRepository()

    expect(mocks.dispatchSnackbar).toHaveBeenCalledWith(expect.objectContaining({ extendedError }))
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  })

  it('shows no message for an aborted request', async () => {
    mocks.postSubmodelToInfrastructure.mockResolvedValue({ success: false, aborted: true })
    wrapper = mountDialog()

    await importIntoRepository()

    expect(mocks.dispatchSnackbar).not.toHaveBeenCalled()
  })
})
