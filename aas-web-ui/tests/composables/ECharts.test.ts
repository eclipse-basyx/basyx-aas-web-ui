// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { useECharts } from '@/composables/ECharts'

const { charts, dark } = vi.hoisted(() => ({
  charts: [] as Array<{ theme: string, setOption: ReturnType<typeof vi.fn>, resize: ReturnType<typeof vi.fn>, dispose: ReturnType<typeof vi.fn> }>,
  dark: { value: false },
}))

vi.mock('echarts/core', () => ({
  use: vi.fn(),
  init: (_element: HTMLElement, theme: string) => {
    const chart = { theme, setOption: vi.fn(), resize: vi.fn(), dispose: vi.fn() }
    charts.push(chart)
    return chart
  },
}))

vi.mock('vuetify', async () => {
  const { reactive } = await import('vue')
  const current = reactive({ value: { dark: false } })
  Object.defineProperty(dark, 'value', {
    get: () => current.value.dark,
    set: (value: boolean) => {
      current.value = { dark: value }
    },
  })
  return { useTheme: () => ({ global: { current } }) }
})

class ResizeObserverMock {
  observe = vi.fn()
  disconnect = vi.fn()
}

describe('useECharts', () => {
  beforeEach(() => {
    charts.length = 0
    dark.value = false
    vi.stubGlobal('ResizeObserver', ResizeObserverMock)
  })

  it('renders on mount, re-creates the chart on a theme change, and disposes it on unmount', async () => {
    const render = vi.fn()
    const wrapper = mount(defineComponent({
      setup () {
        const element = ref<HTMLElement | null>(null)
        const { getChart } = useECharts(element, () => {
          render(getChart())
        })
        return () => h('div', { ref: element })
      },
    }))
    await nextTick()

    expect(render).toHaveBeenCalledTimes(1)
    expect(charts).toHaveLength(1)
    expect(charts[0]).toMatchObject({ theme: 'default' })
    expect(charts[0].setOption.mock.calls[0][0]).toMatchObject({ backgroundColor: 'transparent', aria: { enabled: true } })

    dark.value = true
    await nextTick()

    expect(charts[0].dispose).toHaveBeenCalledTimes(1)
    expect(render).toHaveBeenCalledTimes(2)
    expect(render).toHaveBeenLastCalledWith(charts[1])
    expect(charts[1]).toMatchObject({ theme: 'dark' })

    wrapper.unmount()
    expect(charts[1].dispose).toHaveBeenCalledTimes(1)
  })
})
