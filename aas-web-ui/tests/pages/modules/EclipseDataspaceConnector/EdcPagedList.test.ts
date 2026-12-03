import type { CatenaXEdcFailure } from '@/composables/Client/CatenaXEdcClient'
import type { EdcPageResult } from '@/pages/modules/EclipseDataspaceConnector/composables/EdcPaging'
import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, ref } from 'vue'
import { useEdcPagedList } from '@/pages/modules/EclipseDataspaceConnector/composables/EdcPagedList'

type Deferred = {
  promise: Promise<EdcPageResult<string>>
  resolve: (result: EdcPageResult<string>) => void
}

function deferred (): Deferred {
  let resolve!: (result: EdcPageResult<string>) => void
  const promise = new Promise<EdcPageResult<string>>(r => {
    resolve = r
  })
  return { promise, resolve }
}

const timeout: CatenaXEdcFailure = { success: false, status: 504, details: 'Gateway Timeout' }

function mountPagedList () {
  const requests: Deferred[] = []
  const queryPage = vi.fn(() => {
    const request = deferred()
    requests.push(request)
    return request.promise
  })
  const onFailure = vi.fn()

  let list!: ReturnType<typeof useEdcPagedList<string>>
  mount(defineComponent({
    setup () {
      list = useEdcPagedList<string>({ virtualScrollRef: ref(null), queryPage, onFailure })
      return () => null
    },
  }))

  return { list, requests, onFailure }
}

describe('useEdcPagedList', () => {
  it('ignores the failure of a reload that a newer one replaced after it finished', async () => {
    const { list, requests, onFailure } = mountPagedList()

    const outdatedReload = list.reload()
    const currentReload = list.reload()
    requests[1]!.resolve({ success: true, data: ['new'], hasMore: false })
    expect(await currentReload).toBe(true)

    requests[0]!.resolve(timeout)
    expect(await outdatedReload).toBe(false)
    await flushPromises()

    expect(onFailure).not.toHaveBeenCalled()
    expect(list.requestFailed.value).toBe(false)
    expect(list.items.value).toEqual(['new'])
  })

  it('ignores the failure of a replaced reload while the newer one is still loading', async () => {
    const { list, requests, onFailure } = mountPagedList()

    const outdatedReload = list.reload()
    const currentReload = list.reload()
    requests[0]!.resolve(timeout)
    expect(await outdatedReload).toBe(false)

    requests[1]!.resolve({ success: true, data: ['new'], hasMore: false })
    expect(await currentReload).toBe(true)

    expect(onFailure).not.toHaveBeenCalled()
    expect(list.requestFailed.value).toBe(false)
    expect(list.items.value).toEqual(['new'])
  })

  it('ignores the failure of a reload that `clear` replaced', async () => {
    const { list, requests, onFailure } = mountPagedList()

    const outdatedReload = list.reload()
    list.clear()
    requests[0]!.resolve(timeout)
    expect(await outdatedReload).toBe(false)

    expect(onFailure).not.toHaveBeenCalled()
    expect(list.requestFailed.value).toBe(false)
    expect(list.items.value).toEqual([])
  })

  it('reports the failure of the current reload', async () => {
    const { list, requests, onFailure } = mountPagedList()

    const reload = list.reload()
    requests[0]!.resolve(timeout)
    expect(await reload).toBe(true)

    expect(onFailure).toHaveBeenCalledWith(timeout)
    expect(list.requestFailed.value).toBe(true)
  })
})
