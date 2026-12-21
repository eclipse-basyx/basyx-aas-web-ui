// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { shallowMount } from '@vue/test-utils'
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
