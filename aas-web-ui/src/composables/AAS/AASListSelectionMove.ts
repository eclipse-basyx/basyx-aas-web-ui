// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { MaybeRefOrGetter } from 'vue'

const duration = 300

/**
 * Moves the newly selected AAS from its row up into the fixed row above the list,
 * and the previously selected AAS from the fixed row down to its row in the list.
 * The rows carry `data-aas-id`, the fixed row also `data-aas-pinned`.
 * A copy of each row moves above the page, so the scroll containers do not cut it off.
 */
export function useAASListSelectionMove (getListRoot: () => HTMLElement | null | undefined, selectedId: MaybeRefOrGetter<string | undefined>) {
  let stopMoves: Array<() => void> = []

  watch(
    () => toValue(selectedId),
    async (id, previousId) => {
      // A new selection ends the moves of the last one, so their copies do not overlap the new ones
      for (const stop of stopMoves) {
        stop()
      }
      stopMoves = []

      const root = getListRoot()
      if (!root || matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return
      }

      // Before the update: the row of the new selection in the list and the fixed row of the previous one
      const from = new Map<string, DOMRect>()
      const newRow = id ? listRow(root, id) : null
      const previousPinnedRow = root.querySelector('[data-aas-pinned]')
      const newRowRect = newRow?.getBoundingClientRect()
      if (id && newRow && newRowRect && isShown(newRow, newRowRect)) {
        from.set(id, newRowRect)
      }
      if (previousId && previousPinnedRow) {
        from.set(previousId, previousPinnedRow.getBoundingClientRect())
      }
      if (from.size === 0) {
        return
      }

      await nextTick()
      const pinnedRow = root.querySelector<HTMLElement>('[data-aas-pinned]')
      const previousRow = previousId ? listRow(root, previousId) : null
      if (id && pinnedRow && from.has(id)) {
        stopMoves.push(moveRow(pinnedRow, from.get(id)!))
      }
      if (previousId && previousRow && from.has(previousId)) {
        stopMoves.push(moveRow(previousRow, from.get(previousId)!))
      }
    },
  )
}

function listRow (root: HTMLElement, id: string): HTMLElement | null {
  return root.querySelector<HTMLElement>(`.v-virtual-scroll [data-aas-id="${CSS.escape(id)}"]`)
}

// False when the row is not shown, or drawn in the buffer outside the visible list
function isShown (row: HTMLElement, rect: DOMRect): boolean {
  const list = row.closest('.v-virtual-scroll')?.getBoundingClientRect() // The fixed row has none
  return rect.height > 0 && !(list && (rect.bottom <= list.top || rect.top >= list.bottom))
}

// Shows a copy of the row moving from where it was to where it is now, and the row itself once the copy arrives.
// Returns a function that ends the move at once.
function moveRow (row: HTMLElement, from: DOMRect): () => void {
  const to = row.getBoundingClientRect()
  if (!isShown(row, to)) {
    return () => {}
  }

  const copy = row.cloneNode(true) as HTMLElement
  copy.inert = true // The copy takes no focus and is not read a second time
  Object.assign(copy.style, {
    position: 'fixed',
    left: `${to.left}px`,
    top: `${to.top}px`,
    width: `${to.width}px`,
    margin: '0',
    zIndex: '2000',
    pointerEvents: 'none',
  })
  ;(row.closest('.v-overlay') ?? document.body).append(copy) // In a dialog, above the dialog
  row.style.visibility = 'hidden'

  const animation = copy.animate(
    [{ transform: `translateY(${from.top - to.top}px)` }, { transform: 'none' }],
    { duration, easing: 'ease-in-out' },
  )
  // Runs once: the events of a move ended at once come later, and Vue may have reused the row by then
  const showRow = (): void => {
    animation.removeEventListener('finish', showRow)
    animation.removeEventListener('cancel', showRow)
    copy.remove()
    row.style.visibility = ''
  }
  animation.addEventListener('finish', showRow)
  animation.addEventListener('cancel', showRow)
  return () => {
    showRow()
    animation.cancel()
  }
}
