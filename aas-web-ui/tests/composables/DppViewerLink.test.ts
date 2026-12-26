// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { flushPromises } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, ref } from 'vue'
import { DPP_METADATA_SEMANTIC_ID, useDppViewerLink } from '@/composables/DppViewerLink'

const mocks = vi.hoisted(() => ({
  getModuleRouteLocation: vi.fn(),
  getSmIdOfAasIdBySemanticId: vi.fn(),
  hasDpp: vi.fn(),
  selectedAAS: null as any,
}))

vi.mock('@/store/AASDataStore', () => ({
  useAASStore: () => ({
    get getSelectedAAS () {
      return mocks.selectedAAS.value
    },
  }),
}))

vi.mock('@/composables/ModuleHandling', () => ({
  useModuleHandling: () => ({ getModuleRouteLocation: mocks.getModuleRouteLocation }),
}))

vi.mock('@/composables/AAS/AASHandling', () => ({
  useAASHandling: () => ({ getSmIdOfAasIdBySemanticId: mocks.getSmIdOfAasIdBySemanticId }),
}))

vi.mock('@/composables/Client/DppApiClient', () => ({
  useDppApiClient: () => ({ hasDpp: mocks.hasDpp }),
}))

vi.mock('@/store/InfrastructureStore', () => ({
  useInfrastructureStore: () => ({ getSelectedInfrastructureId: 'infra', getDppApiURL: 'https://dpp.example' }),
}))

const location = { path: '/modules/dppviewer' }
const aas = { id: 'urn:aas/1', assetInformation: { globalAssetId: 'urn:asset/1' } }

function linkFor (selected: any) {
  mocks.selectedAAS = ref(selected)
  return useDppViewerLink()
}

describe('useDppViewerLink', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.getModuleRouteLocation.mockReturnValue(location)
    mocks.getSmIdOfAasIdBySemanticId.mockResolvedValue('urn:sm/dpp')
    mocks.hasDpp.mockResolvedValue(true)
  })

  it('links to the DPP Viewer when the AAS has DPP metadata and the DPP API holds its DPP', async () => {
    const link = linkFor(aas)
    await flushPromises()

    expect(link.value).toEqual(location)
    expect(mocks.getModuleRouteLocation).toHaveBeenCalledWith('DPPViewer')
    expect(mocks.getSmIdOfAasIdBySemanticId).toHaveBeenCalledWith('urn:aas/1', DPP_METADATA_SEMANTIC_ID)
    expect(mocks.hasDpp).toHaveBeenCalledWith('urn:aas/1', 'urn:asset/1')
  })

  it('does not link without the module, the DPP metadata submodel or a DPP', async () => {
    mocks.getModuleRouteLocation.mockReturnValueOnce(undefined)
    const withoutModule = linkFor(aas)
    await flushPromises()
    expect(withoutModule.value).toBeUndefined()
    expect(mocks.getSmIdOfAasIdBySemanticId).not.toHaveBeenCalled()

    mocks.getSmIdOfAasIdBySemanticId.mockResolvedValueOnce('')
    const withoutSubmodel = linkFor(aas)
    await flushPromises()
    expect(withoutSubmodel.value).toBeUndefined()
    expect(mocks.hasDpp).not.toHaveBeenCalled()

    mocks.hasDpp.mockResolvedValueOnce(false)
    const withoutDpp = linkFor(aas)
    await flushPromises()
    expect(withoutDpp.value).toBeUndefined()
  })

  it('ignores a late answer for a previously selected AAS', async () => {
    let resolveOld!: (value: boolean) => void
    mocks.hasDpp
      .mockReturnValueOnce(new Promise(resolve => {
        resolveOld = resolve
      }))
      .mockResolvedValueOnce(false)
    const link = linkFor(aas)
    await flushPromises()

    mocks.selectedAAS.value = { id: 'urn:aas/2' }
    await flushPromises()
    resolveOld(true)
    await flushPromises()

    expect(link.value).toBeUndefined()
  })

  it('checks each selected AAS once for all components that show the link', async () => {
    mocks.selectedAAS = ref(aas)
    const scope = effectScope()
    const [details, menu] = scope.run(() => [useDppViewerLink(), useDppViewerLink()])!
    await flushPromises()

    expect(details).toBe(menu)
    expect(mocks.hasDpp).toHaveBeenCalledTimes(1)
    scope.stop()
  })
})
