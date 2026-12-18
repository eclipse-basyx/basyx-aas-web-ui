// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { shallowMount } from '@vue/test-utils'
import { afterEach, expect, it, vi } from 'vitest'
import IfcPreview from '@/components/Plugins/IfcPreview.vue'

vi.mock('@/composables/Client/SMRepositoryClient', () => ({ useSMRepositoryClient: () => ({}) }))
vi.mock('@/store/EnvironmentStore', () => ({ useEnvStore: () => ({}) }))
vi.mock('@thatopen/components', () => ({}))
vi.mock('@thatopen/components-front', () => ({}))
vi.mock('@thatopen/ui-obc', () => ({ Manager: { init: vi.fn() } }))

afterEach(() => vi.unstubAllGlobals())

it('initializes the IFC UI without remote fonts or icon requests', async () => {
  const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 404 }))
  vi.stubGlobal('fetch', fetch)

  const wrapper = shallowMount(IfcPreview)
  await vi.dynamicImportSettled()
  wrapper.unmount()

  expect(customElements.get('bim-table')).toBeDefined()
  expect(document.querySelector('#bim-ui-fonts')).toBeNull()

  const iconify = customElements.get('iconify-icon') as CustomElementConstructor & {
    iconLoaded: (name: string) => boolean
    loadIcon: (name: string) => Promise<unknown>
  }
  expect(iconify.iconLoaded('bxs:error-alt')).toBe(true)
  await expect(iconify.loadIcon('mdi:missing-icon')).rejects.toBeDefined()
  expect(fetch).not.toHaveBeenCalled()
})
