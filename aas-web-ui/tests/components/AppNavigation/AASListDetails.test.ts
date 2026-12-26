// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import AASListDetails from '@/components/AppNavigation/AASListDetails.vue'

const state = vi.hoisted(() => ({
  selectedAAS: null as any,
  infrastructureId: null as any,
  aasListHeightOffset: 0,
  aasListDraggedHeightOffset: 0,
}))

const mocks = vi.hoisted(() => ({
  aasIsAvailableById: vi.fn(),
  fetchAas: vi.fn(),
  fetchAssetInformation: vi.fn(),
}))

vi.mock('vue-router', () => ({
  useRoute: () => ({ query: {} }),
  useRouter: () => ({ push: vi.fn() }),
}))

vi.mock('@/composables/AAS/AASHandling', () => ({
  useAASHandling: () => ({
    aasIsAvailableById: mocks.aasIsAvailableById,
    fetchAas: mocks.fetchAas,
  }),
}))

vi.mock('@/composables/Client/AASRepositoryClient', () => ({
  useAASRepositoryClient: () => ({
    fetchAssetInformation: mocks.fetchAssetInformation,
  }),
}))

vi.mock('@/store/AASDataStore', () => ({
  useAASStore: () => ({
    get getSelectedAAS () {
      return state.selectedAAS.value
    },
  }),
}))

vi.mock('@/store/EnvironmentStore', () => ({
  useEnvStore: () => ({
    getSingleAas: false,
  }),
}))

vi.mock('@/store/InfrastructureStore', () => ({
  useInfrastructureStore: () => ({
    getAASRegistryURL: 'https://infra-1.example/shell-descriptors',
    getAASRepoURL: 'https://infra-1.example/shells',
    get getSelectedInfrastructureId () {
      return state.infrastructureId.value
    },
  }),
}))

vi.mock('@/store/NavigationStore', () => ({
  useNavigationStore: () => ({
    getIsMobile: false,
    getAutoSync: { state: false, interval: 1000 },
    getStatusCheck: { state: false, interval: 1000 },
    get getAasListHeightOffset () {
      return state.aasListHeightOffset
    },
    dispatchAasListHeightOffset: (offset: number) => {
      state.aasListHeightOffset = offset
    },
    get getAasListDraggedHeightOffset () {
      return state.aasListDraggedHeightOffset
    },
    dispatchAasListDraggedHeightOffset: (offset: number) => {
      state.aasListDraggedHeightOffset = offset
    },
  }),
}))

describe('AASListDetails', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.clearAllMocks()
    mocks.aasIsAvailableById.mockResolvedValue(true)
    mocks.fetchAas.mockResolvedValue({})
    mocks.fetchAssetInformation.mockResolvedValue({})
    state.selectedAAS = ref({
      id: 'urn:example:old-aas',
      path: 'https://infra-1.example/shells/old-aas',
      assetInformation: { assetKind: 'Instance' },
    })
    state.infrastructureId = ref('infra-1')
    state.aasListHeightOffset = 0
    state.aasListDraggedHeightOffset = 0
  })

  afterEach(() => {
    vi.useRealTimers()
    window.innerHeight = 768
  })

  it('keeps 112px each for the AAS list below the selected AAS and for the AAS details while dragging and after the window shrinks', async () => {
    window.innerHeight = 1000 // List 50vh - 131px + offset, details 50vh - 121px - offset
    const wrapper = mount(AASListDetails, { shallow: true })
    const handle = document.createElement('div')
    handle.setPointerCapture = vi.fn()
    const drag = (deltaY: number, button = 0): void => {
      ;(wrapper.vm as any).startResize({ button, clientY: 500, pointerId: 1, currentTarget: handle, preventDefault: vi.fn() })
      handle.dispatchEvent(new MouseEvent('pointermove', { clientY: 500 + deltaY }))
      handle.dispatchEvent(new Event('lostpointercapture'))
    }

    drag(-1000, 2)
    expect(state.aasListHeightOffset).toBe(0) // No resize with the right mouse button
    drag(-1000)
    expect(state.aasListHeightOffset).toBe(-192) // List 112px below the 65px of the selected AAS
    drag(1000)
    expect(state.aasListHeightOffset).toBe(267) // Details 112px

    window.innerHeight = 700
    window.dispatchEvent(new Event('resize'))
    expect(state.aasListHeightOffset).toBe(117) // Details 112px again

    window.innerHeight = 1000
    window.dispatchEvent(new Event('resize'))
    expect(state.aasListHeightOffset).toBe(267) // The dragged height again

    ;(wrapper.vm as any).resizeByKey(new KeyboardEvent('keydown'), -56)
    expect(state.aasListHeightOffset).toBe(211) // One AAS row up
    ;(wrapper.vm as any).resizeByKey(new KeyboardEvent('keydown'), 56)
    expect(state.aasListHeightOffset).toBe(267) // Stops at the details limit
    wrapper.unmount()
  })

  it('moves the divider between both limits on a window too small to keep 112px for the AAS list and the AAS details', () => {
    window.innerHeight = 440 // The list needs an offset of at least 88px, the details one of at most -13px
    const wrapper = mount(AASListDetails, { shallow: true })
    expect(state.aasListHeightOffset).toBe(0) // The dragged height stays

    ;(wrapper.vm as any).resizeByKey(new KeyboardEvent('keydown'), 1000)
    expect(state.aasListHeightOffset).toBe(88) // List 112px below the 65px of the selected AAS
    ;(wrapper.vm as any).resizeByKey(new KeyboardEvent('keydown'), -1000)
    expect(state.aasListHeightOffset).toBe(-13) // Details 112px
    wrapper.unmount()
  })

  it('restores the dragged height on a larger window after the AAS details were closed in between', () => {
    window.innerHeight = 1000
    const wrapper = mount(AASListDetails, { shallow: true })
    ;(wrapper.vm as any).resizeByKey(new KeyboardEvent('keydown'), 1000)
    expect(state.aasListHeightOffset).toBe(267) // Details 112px

    window.innerHeight = 700
    window.dispatchEvent(new Event('resize'))
    expect(state.aasListHeightOffset).toBe(117)
    wrapper.unmount() // AAS deselected

    window.innerHeight = 1000
    const remounted = mount(AASListDetails, { shallow: true }) // AAS selected again
    expect(state.aasListHeightOffset).toBe(267) // The dragged height again
    remounted.unmount()
  })

  it('cancels a delayed AAS status lookup when the selected AAS view is removed', async () => {
    const wrapper = mount(AASListDetails, {
      shallow: true,
    })

    await flushPromises()
    wrapper.unmount()
    await vi.advanceTimersByTimeAsync(600)

    expect(mocks.aasIsAvailableById).not.toHaveBeenCalled()
  })

  it('does not replace current details with late data from the previously selected AAS', async () => {
    let resolveOld!: (value: any) => void
    let resolveNew!: (value: any) => void
    mocks.fetchAssetInformation
      .mockReturnValueOnce(new Promise(resolve => {
        resolveOld = resolve
      }))
      .mockReturnValueOnce(new Promise(resolve => {
        resolveNew = resolve
      }))

    const wrapper = mount(AASListDetails, { shallow: true })
    await flushPromises()

    state.selectedAAS.value = {
      id: 'urn:example:new-aas',
      path: 'https://infra-1.example/shells/new-aas',
      assetInformation: { assetKind: 'Instance' },
    }
    await nextTick()
    await flushPromises()

    resolveNew({ assetKind: 'Instance', globalAssetId: 'new-asset' })
    await flushPromises()
    resolveOld({ assetKind: 'Instance', globalAssetId: 'old-asset' })
    await flushPromises()

    expect((wrapper.vm as any).assetInformation.globalAssetId).toBe('new-asset')
  })
})
