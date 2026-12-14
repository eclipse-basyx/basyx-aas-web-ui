// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type * as EChartsCore from 'echarts/core'
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { useECharts } from '@/composables/ECharts'
import { downloadFile } from '@/utils/generalUtils'

// Real ECharts. jsdom has no canvas, so the visible chart renders as SVG too.
vi.mock('echarts/core', async importOriginal => {
  const actual = await importOriginal<typeof EChartsCore>()
  return {
    ...actual,
    init: (element: HTMLElement | null, theme: string, options: any) =>
      actual.init(element, theme, element ? { renderer: 'svg', width: 600, height: 300 } : options),
  }
})

vi.mock('@/utils/generalUtils', () => ({ downloadFile: vi.fn() }))

vi.mock('vuetify', () => ({
  useTheme: () => ({
    global: {
      name: { value: 'light' },
      current: {
        value: {
          dark: false,
          colors: { 'surface': '#FFFFFF', 'on-surface': '#000', 'primary': '#0cb2f0' },
          variables: { 'border-color': '#000000', 'border-opacity': 0.12, 'high-emphasis-opacity': 0.87, 'medium-emphasis-opacity': 0.6 },
        },
      },
    },
  }),
}))

vi.stubGlobal('ResizeObserver', class {
  observe () {}
  disconnect () {}
})

describe('downloadChart', () => {
  it('exports a valid SVG with escaped names and a quoted font', async () => {
    // Browsers report font names with quotes, e.g. "Roboto", sans-serif; jsdom drops them.
    const getComputedStyle = window.getComputedStyle
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => element.classList.contains('chart')
      ? { fontFamily: '"Roboto", sans-serif' } as CSSStyleDeclaration
      : getComputedStyle(element, pseudo))

    let download: ReturnType<typeof useECharts>['downloadChart'] = () => {}
    mount(defineComponent({
      setup () {
        const element = ref<HTMLElement | null>(null)
        const { getChart, downloadChart } = useECharts(element, () => {
          getChart()?.setOption({
            legend: { bottom: 0 },
            toolbox: { show: true, itemSize: 0, feature: { dataZoom: { yAxisIndex: false } } },
            dataZoom: [{ type: 'inside', start: 25, end: 75 }],
            xAxis: { type: 'time', min: (extent: { min: number }) => extent.min },
            yAxis: { type: 'value' },
            series: [{ name: '<b>"Temp"</b>', type: 'line', data: [[0, 1], [60_000, 2], [120_000, 3]] }],
          })
        })
        download = downloadChart
        return () => h('div', { ref: element, class: 'chart' })
      },
    }), { attachTo: document.body })
    await nextTick()

    download('svg', 'chart', () => [])

    const [filename, blob] = vi.mocked(downloadFile).mock.calls[0]
    expect(filename).toBe('chart.svg')
    const svg = await blob.text()
    const parsed = new DOMParser().parseFromString(svg, 'image/svg+xml')
    expect(parsed.querySelector('parsererror')).toBeNull()
    expect(svg).toContain('Roboto')
    expect(svg).toContain('&lt;b&gt;')
    expect(svg).not.toContain('<b>')
  })
})
