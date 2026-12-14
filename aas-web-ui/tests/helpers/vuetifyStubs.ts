// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { defineComponent } from 'vue'

// Consume prefix rather than forwarding it to the read-only DOM property.
export const hotkeyStub = defineComponent({
  props: ['keys', 'prefix'],
  template: '<span>{{ keys }}</span>',
})

// Components reset their form through a template ref, as with a real VForm.
export const formStub = defineComponent({
  methods: { reset () {} },
  template: '<form><slot /></form>',
})
