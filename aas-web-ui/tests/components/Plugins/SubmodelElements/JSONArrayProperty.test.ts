// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type * as EChartsModule from '@/composables/ECharts'
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import JSONArrayProperty from '@/components/Plugins/SubmodelElements/JSONArrayProperty.vue'

const { chart } = vi.hoisted(() => ({ chart: { setOption: vi.fn() } }))

vi.mock('@/composables/ECharts', async importOriginal => {
  const { onMounted } = await import('vue')
  const { tooltipHtml } = await importOriginal<typeof EChartsModule>()
  return {
    tooltipHtml,
    useECharts: (_element: unknown, render: () => void) => {
      onMounted(render)
      return { getChart: () => chart, downloadChart: vi.fn() }
    },
  }
})

describe('JSONArrayProperty', () => {
  it('plots only numbers, so data items cannot carry ECharts options such as HTML tooltips', async () => {
    mount(JSONArrayProperty, {
      props: {
        submodelElementData: {
          idShort: 'values',
          value: '[1, {"value": 2, "tooltip": {"formatter": "<img src=x onerror=alert(1)>"}}, "3.5", null, 1e999]',
        },
      },
      global: { stubs: { 'v-container': { template: '<div><slot /></div>' }, 'v-card': { template: '<div><slot /></div>' }, 'v-btn-group': true, 'ChartDownloadMenu': true, 'ChartToolbar': true } },
    })
    await nextTick()

    const { series } = chart.setOption.mock.calls.at(-1)![0]
    expect(series).toHaveLength(1)
    expect(series[0].data).toEqual([1, Number.NaN, 3.5, Number.NaN, Number.NaN])
  })

  it('shows a dash in the tooltip where a value is not a number', async () => {
    mount(JSONArrayProperty, {
      props: { submodelElementData: { idShort: 'values', value: '[1, "x"]' } },
      global: { stubs: { 'v-container': { template: '<div><slot /></div>' }, 'v-card': { template: '<div><slot /></div>' }, 'v-btn-group': true, 'ChartDownloadMenu': true, 'ChartToolbar': true } },
    })
    await nextTick()

    const { formatter } = chart.setOption.mock.calls.at(-1)![0].tooltip
    const html = formatter([{ axisValue: 1, marker: '', seriesName: 'values', value: Number.NaN }])
    expect(html).toContain('<b style="text-align: right">-</b>')
    expect(html).not.toContain('NaN')
  })
})
