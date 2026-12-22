// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { mount, shallowMount } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'
import DeleteDescriptorDialog from '@/pages/modules/CatenaXplorer/components/DeleteDescriptorDialog.vue'

vi.mock('vuetify', () => ({
  useDisplay: () => ({ smAndDown: false }),
}))

// Closed during a deletion, it could be opened for another descriptor and would be closed by the finished one
it.each([true, false])('can be dismissed by an outside click only when no deletion is running (loading: %s)', loading => {
  const wrapper = shallowMount(DeleteDescriptorDialog, {
    props: { loading, modelValue: true },
    global: { stubs: { VDialog: { name: 'VDialog', props: { persistent: Boolean }, template: '<div />' } } },
  })

  expect(wrapper.findComponent({ name: 'VDialog' }).props('persistent')).toBe(loading)
})

it('shows the default title and text', () => {
  const wrapper = mountWithContent({ descriptor: { id: 'urn:aas:1' } })

  expect(wrapper.text()).toContain('Delete AAS Descriptor')
  expect(wrapper.text()).toContain('Delete descriptor urn:aas:1 from the Digital Twin Registry?')
})

it('shows a given title and text', () => {
  const wrapper = mountWithContent({ title: 'Delete DSP Endpoint' }, 'Delete DSP endpoint x?')

  expect(wrapper.text()).toContain('Delete DSP Endpoint')
  expect(wrapper.text()).toContain('Delete DSP endpoint x?')
  expect(wrapper.text()).not.toContain('Delete descriptor')
})

function mountWithContent (props: Record<string, unknown>, text?: string) {
  const slotStub = { template: '<div><slot /></div>' }
  return mount(DeleteDescriptorDialog, {
    props: { modelValue: true, ...props },
    slots: text ? { default: text } : {},
    global: {
      stubs: {
        'v-dialog': slotStub,
        'v-sheet': slotStub,
        'v-card-title': slotStub,
        'v-card-text': slotStub,
        'v-card-actions': slotStub,
        'v-divider': true,
        'v-spacer': true,
        'v-btn': true,
      },
    },
  })
}
