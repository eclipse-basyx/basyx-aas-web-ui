// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import DownloadAAS from '@/components/AppNavigation/DownloadAAS.vue'

const { getSubmodelRefsById, fetchSmById } = vi.hoisted(() => ({
  getSubmodelRefsById: vi.fn(),
  fetchSmById: vi.fn(),
}))

vi.mock('@/composables/AAS/AASHandling', () => ({
  useAASHandling: () => ({ getSubmodelRefsById }),
}))

vi.mock('@/composables/AAS/AASXPackaging', () => ({
  useAASXPackaging: () => ({
    createClientSerialization: vi.fn(),
    downloadViaBackendSerialization: vi.fn(),
  }),
}))

vi.mock('@/composables/AAS/SMHandling', () => ({
  useSMHandling: () => ({ fetchSmById }),
}))

vi.mock('@/composables/IDUtils', () => ({
  useIDUtils: () => ({ generateUUIDFromString: vi.fn() }),
}))

vi.mock('@/store/NavigationStore', () => ({
  useNavigationStore: () => ({ dispatchSnackbar: vi.fn() }),
}))

const SlotStub = defineComponent({ template: '<div><slot /></div>' })

const VRadioGroupStub = defineComponent({
  name: 'VRadioGroup',
  props: { modelValue: String },
  emits: ['update:modelValue'],
  template: '<div><slot /></div>',
})

const VBtnStub = defineComponent({
  name: 'VBtn',
  props: { text: String, disabled: Boolean },
  template: '<button :disabled="disabled">{{ text }}</button>',
})

async function mountOpenDialog (aas: { id: string } | null = null) {
  const wrapper = mount(DownloadAAS, {
    props: { modelValue: false, aas },
    global: {
      stubs: {
        VDialog: SlotStub,
        VSheet: SlotStub,
        VCardText: SlotStub,
        VAlert: SlotStub,
        VRadioGroup: VRadioGroupStub,
        VRadio: true,
        VCardTitle: true,
        VCardActions: SlotStub,
        VBtn: VBtnStub,
        VSpacer: true,
        VCheckbox: true,
        VDivider: true,
        VLabel: true,
        SubmodelSelection: true,
      },
    },
  })
  await wrapper.setProps({ modelValue: true })
  return wrapper
}

async function select (wrapper: Awaited<ReturnType<typeof mountOpenDialog>>, mode: string, format: string) {
  const [modeGroup, formatGroup] = wrapper.findAllComponents(VRadioGroupStub)
  modeGroup!.vm.$emit('update:modelValue', mode)
  formatGroup!.vm.$emit('update:modelValue', format)
  await wrapper.vm.$nextTick()
}

function submodelRef (id: string) {
  return { type: 'ModelReference', keys: [{ type: 'Submodel', value: id }] }
}

describe('DownloadAAS dialog', () => {
  beforeEach(() => {
    getSubmodelRefsById.mockReset().mockResolvedValue([])
    fetchSmById.mockReset()
  })

  it('keeps the download button disabled until all submodels are loaded', async () => {
    let resolveLastSubmodel: (value: unknown) => void = () => {}
    getSubmodelRefsById.mockResolvedValue([submodelRef('sm-1'), submodelRef('sm-2')])
    fetchSmById
      .mockResolvedValueOnce({ id: 'sm-1', idShort: 'First' })
      .mockReturnValueOnce(new Promise(resolve => {
        resolveLastSubmodel = resolve
      }))

    const wrapper = await mountOpenDialog({ id: 'aas-1' })
    await flushPromises()
    const downloadButton = () => wrapper.findAll('button').find(button => button.text() === 'Download')!

    expect(downloadButton().attributes('disabled')).toBeDefined()

    resolveLastSubmodel({ id: 'sm-2', idShort: 'Second' })
    await flushPromises()

    expect(downloadButton().attributes('disabled')).toBeUndefined()
  })

  it('warns that AASX with JSON content may be unsupported by the backend', async () => {
    const wrapper = await mountOpenDialog()
    await select(wrapper, 'backend', 'aasx-json')

    expect(wrapper.text()).toContain('application/aasx+json')
  })

  it.each([
    ['client', 'aasx-json'],
    ['backend', 'aasx-xml'],
  ])('shows no backend compatibility hint for %s mode with %s', async (mode, format) => {
    const wrapper = await mountOpenDialog()
    await select(wrapper, mode, format)

    expect(wrapper.text()).not.toContain('application/aasx+json')
  })
})
