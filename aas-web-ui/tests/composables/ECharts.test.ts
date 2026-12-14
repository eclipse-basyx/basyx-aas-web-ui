// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { toCsv, useECharts } from '@/composables/ECharts'

const { charts, themes, setTheme } = vi.hoisted(() => ({
  charts: [] as Array<{ theme: string, setOption: ReturnType<typeof vi.fn>, resize: ReturnType<typeof vi.fn>, dispose: ReturnType<typeof vi.fn> }>,
  themes: {} as Record<string, any>,
  setTheme: { value: (_dark: boolean) => {} },
}))

vi.mock('echarts/core', () => ({
  use: vi.fn(),
  registerTheme: (name: string, theme: any) => {
    themes[name] = theme
  },
  init: (_element: HTMLElement, theme: string) => {
    const chart = { theme, setOption: vi.fn(), resize: vi.fn(), dispose: vi.fn() }
    charts.push(chart)
    return chart
  },
}))

vi.mock('vuetify', async () => {
  const { reactive } = await import('vue')
  const variables = { 'border-color': '#000000', 'border-opacity': 0.12, 'high-emphasis-opacity': 0.87, 'medium-emphasis-opacity': 0.6 }
  const themeOf = (dark: boolean) => ({
    dark,
    colors: { 'surface': dark ? '#212121' : '#FFFFFF', 'on-surface': dark ? '#fff' : '#000000', 'primary': '#0cb2f0' },
    variables,
  })
  const global = reactive({ name: { value: 'light' }, current: { value: themeOf(false) } })
  setTheme.value = (dark: boolean) => {
    global.name.value = dark ? 'dark' : 'light'
    global.current.value = themeOf(dark)
  }
  return { useTheme: () => ({ global }) }
})

class ResizeObserverMock {
  observe = vi.fn()
  disconnect = vi.fn()
}

describe('useECharts', () => {
  beforeEach(() => {
    charts.length = 0
    setTheme.value(false)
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
    expect(charts[0]).toMatchObject({ theme: 'basyx-light' })
    expect(charts[0].setOption.mock.calls[0][0]).toMatchObject({ grid: { outerBoundsMode: 'same' } })
    expect(charts[0].setOption.mock.calls[0][0]).not.toHaveProperty('aria')

    setTheme.value(true)
    await nextTick()

    expect(charts[0].dispose).toHaveBeenCalledTimes(1)
    expect(render).toHaveBeenCalledTimes(2)
    expect(render).toHaveBeenLastCalledWith(charts[1])
    expect(charts[1]).toMatchObject({ theme: 'basyx-dark' })

    wrapper.unmount()
    expect(charts[1].dispose).toHaveBeenCalledTimes(1)
  })

  it('builds the chart theme from the Vuetify theme', async () => {
    mount(defineComponent({
      setup () {
        const element = ref<HTMLElement | null>(null)
        const { getChart } = useECharts(element, () => getChart())
        return () => h('div', { ref: element })
      },
    }))
    await nextTick()

    expect(themes['basyx-light']).toMatchObject({
      darkMode: false,
      backgroundColor: 'transparent',
      textStyle: { color: 'rgba(0, 0, 0, 0.87)' },
      valueAxis: { axisLabel: { color: 'rgba(0, 0, 0, 0.6)' }, splitLine: { lineStyle: { color: 'rgba(0, 0, 0, 0.12)' } } },
      tooltip: { backgroundColor: '#FFFFFF' },
      scatter: { itemStyle: { borderColor: '#FFFFFF' } },
      line: { itemStyle: { borderColor: '#FFFFFF' } },
      gauge: { progress: { itemStyle: { color: '#0cb2f0' } } },
    })

    setTheme.value(true)
    await nextTick()
    expect(themes['basyx-dark']).toMatchObject({ darkMode: true, textStyle: { color: 'rgba(255, 255, 255, 0.87)' } })
  })
})

describe('toCsv', () => {
  it('quotes separators and quotes, and keeps formulas from running', () => {
    expect(toCsv([
      ['Time', 'Temperature [°C]', 'a,b', 'say "hi"'],
      ['=HYPERLINK("x")', -1.5, '+cmd', null, Number.NaN],
    ])).toBe('﻿Time,Temperature [°C],"a,b","say ""hi"""\r\n"\'=HYPERLINK(""x"")",-1.5,\'+cmd,,')
  })
})
