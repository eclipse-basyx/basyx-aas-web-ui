// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import UpdateEdcResourceDialog from '@/pages/modules/EclipseDataspaceConnector/components/Shared/UpdateEdcResourceDialog.vue'

vi.mock('@/store/NavigationStore', () => ({
  useNavigationStore: () => ({
    getSnackbar: { status: false },
    dispatchSnackbar: vi.fn(),
  }),
}))

const slotStub = { template: '<div><slot /></div>' }
// Monaco doesn't load in jsdom; like CodeViewer, the stub emits only edits by hand, not changes of text
const codeViewerStub = {
  props: ['text', 'invalid', 'readOnly'],
  emits: ['update:text'],
  template: '<textarea class="code-editor" :value="text" @input="$emit(\'update:text\', $event.target.value)" />',
}

const asset = { '@id': 'asset-1', 'properties': { name: 'Asset 1' }, 'dataAddress': { type: 'HttpData' } }

async function openDialog (update = vi.fn()) {
  const wrapper = mount(UpdateEdcResourceDialog, {
    props: { 'modelValue': false, 'onUpdate:modelValue': (value: boolean) => wrapper.setProps({ modelValue: value }), 'resource': asset, 'label': 'Asset', update },
    global: {
      stubs: {
        'v-dialog': { props: ['persistent'], template: '<div class="dialog" :data-persistent="persistent"><slot /></div>' },
        'v-sheet': slotStub,
        'v-card-title': slotStub,
        'v-card-text': slotStub,
        'v-card-actions': slotStub,
        'v-alert': { props: ['text'], template: '<div class="alert">{{ text }}</div>' },
        'v-tooltip': true,
        'v-divider': true,
        'v-spacer': true,
        'v-btn': {
          props: ['text', 'disabled', 'loading'],
          template: '<button :data-loading="loading" :disabled="disabled">{{ text }}</button>',
        },
        'CodeViewer': codeViewerStub,
      },
    },
  })
  // The editor is filled with the resource when the dialog opens
  await wrapper.setProps({ modelValue: true })
  await flushPromises()

  const editor = wrapper.find('textarea.code-editor')
  expect(wrapper.findComponent(codeViewerStub).props('readOnly')).toBe(false)
  return {
    wrapper,
    updateButton: () => wrapper.findAll('button').find(button => button.text() === 'Update')!,
    cancelButton: () => wrapper.findAll('button').find(button => button.text() === 'Cancel')!,
    editJson: async (text: string) => {
      await editor.setValue(text)
    },
  }
}

describe('UpdateEdcResourceDialog', () => {
  it('enables Update only after the content of the JSON changed', async () => {
    const { updateButton, editJson } = await openDialog()

    expect(updateButton().attributes('disabled')).toBeDefined()

    // Formatting alone is no change
    await editJson(JSON.stringify(asset))
    expect(updateButton().attributes('disabled')).toBeDefined()

    await editJson(JSON.stringify({ ...asset, changed: true }, null, 2))
    expect(updateButton().attributes('disabled')).toBeUndefined()

    await editJson(JSON.stringify(asset, null, 2))
    expect(updateButton().attributes('disabled')).toBeDefined()
  })

  it('blocks a change of the @id', async () => {
    const { wrapper, updateButton, editJson } = await openDialog()

    await editJson(JSON.stringify({ ...asset, '@id': 'asset-2' }))

    expect(updateButton().attributes('disabled')).toBeDefined()
    expect(wrapper.find('.alert').text()).toContain('cannot change the ID of the Asset')
  })

  it('updates the resource with the edited JSON and closes', async () => {
    const update = vi.fn().mockResolvedValue({ success: true })
    const { wrapper, updateButton, editJson } = await openDialog(update)
    const editedAsset = { ...asset, properties: { name: 'Asset 2' } }

    await editJson(JSON.stringify(editedAsset))
    await updateButton().trigger('click')
    await flushPromises()

    expect(update).toHaveBeenCalledWith('default', 'asset-1', editedAsset)
    expect(wrapper.emitted('updated')).toHaveLength(1)
    expect(wrapper.props('modelValue')).toBe(false)
  })

  it('shows the error of the EDC if the update fails', async () => {
    const update = vi.fn().mockResolvedValue({ success: false, status: 404 })
    const { wrapper, updateButton, editJson } = await openDialog(update)

    await editJson(JSON.stringify({ ...asset, changed: true }))
    await updateButton().trigger('click')
    await flushPromises()

    expect(wrapper.emitted('updated')).toBeUndefined()
    expect(wrapper.find('.alert').text()).toBe('The Asset does not exist (anymore).')
  })

  it('updates only once if Update is clicked again while the update is running', async () => {
    let resolveUpdate: (result: { success: boolean }) => void = () => {}
    const update = vi.fn(() => new Promise(resolve => {
      resolveUpdate = resolve
    }))
    const { wrapper, updateButton, cancelButton, editJson } = await openDialog(update)

    await editJson(JSON.stringify({ ...asset, changed: true }))
    // Both clicks land before the button is rendered as disabled
    void updateButton().trigger('click')
    await updateButton().trigger('click')

    expect(update).toHaveBeenCalledTimes(1)
    expect(updateButton().attributes('disabled')).toBeDefined()
    expect(updateButton().attributes('data-loading')).toBe('true')
    expect(cancelButton().attributes('disabled')).toBeDefined()
    expect(wrapper.find('.dialog').attributes('data-persistent')).toBe('true')

    resolveUpdate({ success: true })
    await flushPromises()

    expect(wrapper.emitted('updated')).toHaveLength(1)
    expect(wrapper.props('modelValue')).toBe(false)
  })
})
