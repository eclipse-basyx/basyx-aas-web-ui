// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { useAASListSelectionMove } from '@/composables/AAS/AASListSelectionMove'

const ids = ['a', 'b', 'c']
const rowHeight = 56

// The fixed row sits at the top, the list rows below it in their order
function top (element: HTMLElement): number {
  const id = element.dataset.aasId
  if (Object.hasOwn(element.dataset, 'aasPinned')) {
    return 0
  }
  return rowHeight * (1 + ids.indexOf(id!))
}

// jsdom lays nothing out, so each row reports its place itself
function placeRow (element: any): void {
  if (element) {
    element.getBoundingClientRect = () => ({ top: top(element), left: 0, width: 200, height: rowHeight })
  }
}

const allRowsVisible = { top: 0, bottom: 1000 }

// visibleList is the visible part of the list
function mountList (selected: ReturnType<typeof ref<string | undefined>>, visibleList = allRowsVisible) {
  let root: HTMLElement | null = null
  return mount(defineComponent({
    setup () {
      useAASListSelectionMove(() => root, selected)
      return () => h('div', { class: 'v-list', ref: (element: any) => (root = element) }, [
        selected.value ? h('div', { 'data-aas-id': selected.value, 'data-aas-pinned': '', 'ref': placeRow }) : null,
        h('div', { class: 'v-virtual-scroll', ref: (element: any) => element && (element.getBoundingClientRect = () => visibleList) }, ids
          .filter(id => id !== selected.value)
          .map(id => h('div', { 'data-aas-id': id, 'ref': placeRow }))),
      ])
    },
  }), { attachTo: document.body })
}

describe('useAASListSelectionMove', () => {
  const animate = vi.fn()

  beforeEach(() => {
    animate.mockReset().mockImplementation(() => Object.assign(new EventTarget(), { cancel: vi.fn() }))
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    Element.prototype.animate = animate
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    delete (Element.prototype as any).animate
    document.body.innerHTML = ''
  })

  it('moves the new selection up and the previous one down, with copies above the page', async () => {
    const selected = ref<string | undefined>('a')
    mountList(selected)

    selected.value = 'c'
    await flushPromises()

    // c moves from its row (3rd) to the fixed row, a from the fixed row to its row (1st)
    expect(animate.mock.calls.map(call => call[0][0].transform)).toEqual([
      `translateY(${rowHeight * 3}px)`,
      `translateY(-${rowHeight}px)`,
    ])
    const copies = [...document.body.children].filter(element => (element as HTMLElement).style.position === 'fixed')
    expect(copies.map(copy => (copy as HTMLElement).dataset.aasId)).toEqual(['c', 'a'])
    expect(copies.every(copy => (copy as HTMLElement).inert)).toBe(true)

    for (const result of animate.mock.results) {
      result.value.dispatchEvent(new Event('finish'))
    }
    expect([...document.body.querySelectorAll('[style*="fixed"]')]).toHaveLength(0)
    expect([...document.body.querySelectorAll('[style*="hidden"]')]).toHaveLength(0)
  })

  it('ends the moves of the last selection when the selection changes again', async () => {
    const selected = ref<string | undefined>('a')
    mountList(selected)

    selected.value = 'c'
    await flushPromises()
    const firstMoves = animate.mock.results.map(result => result.value)

    selected.value = 'b' // Before the moves of c and a have finished
    await flushPromises()

    for (const move of firstMoves) {
      expect(move.cancel).toHaveBeenCalled()
    }
    const copies = [...document.body.children].filter(element => (element as HTMLElement).style.position === 'fixed')
    expect(copies.map(copy => (copy as HTMLElement).dataset.aasId)).toEqual(['b', 'c'])
  })

  it('moves no row into the part of the list drawn outside its visible area', async () => {
    const selected = ref<string | undefined>('c')
    mountList(selected, { top: rowHeight, bottom: rowHeight * 2 }) // Only the 1st list row is visible

    selected.value = 'a'
    await flushPromises()

    // a moves up into the fixed row, c would land in its hidden 3rd row and does not move
    expect(animate.mock.calls.map(call => call[0][0].transform)).toEqual([`translateY(${rowHeight}px)`])
  })

  it('moves no row out of the part of the list drawn outside its visible area', async () => {
    const selected = ref<string | undefined>('a')
    mountList(selected, { top: rowHeight, bottom: rowHeight * 3 }) // Only the 1st and 2nd list rows are visible

    selected.value = 'c'
    await flushPromises()

    // c would start from its hidden 3rd row and does not move, a moves down into its row
    expect(animate.mock.calls.map(call => call[0][0].transform)).toEqual([`translateY(-${rowHeight}px)`])
  })

  it('moves nothing when the system asks for reduced motion', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    const selected = ref<string | undefined>('a')
    mountList(selected)

    selected.value = 'b'
    await flushPromises()

    expect(animate).not.toHaveBeenCalled()
  })
})
