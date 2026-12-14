// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type * as EChartsModule from '@/composables/ECharts'
import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { resolveTimeRange } from '@/components/Plugins/Submodels/TimeSeries/timeRange'
import TemporalChart from '@/components/Widgets/TemporalChart.vue'

const { charts, createFakeChart, downloadChart } = vi.hoisted(() => {
  const charts: any[] = []
  function createFakeChart () {
    const handlers: Record<string, () => void> = {}
    const chart = {
      handlers,
      setOption: vi.fn(),
      dispatchAction: vi.fn((action: any) => {
        if (action.type === 'dataZoom') {
          handlers.datazoom?.()
        }
      }),
      getOption: vi.fn(() => ({ dataZoom: [{ start: 0, end: 100 }] })),
      on: vi.fn((event: string, handler: () => void) => {
        handlers[event] = handler
      }),
    }
    charts.push(chart)
    return chart
  }
  return { charts, createFakeChart, downloadChart: vi.fn() }
})

vi.mock('@/composables/ECharts', async importOriginal => {
  const { onMounted } = await import('vue')
  const { tooltipHtml } = await importOriginal<typeof EChartsModule>()
  return {
    tooltipHtml,
    useECharts: (_element: unknown, render: () => void) => {
      let chart: any = null
      onMounted(render)
      return { getChart: () => (chart ||= createFakeChart()), downloadChart }
    },
  }
})

vi.mock('@/composables/AAS/ConceptDescriptionHandling', () => ({
  useConceptDescriptionHandling: () => ({
    unitSuffix: (element: any) => element?.unit || '',
  }),
}))

vi.mock('@/composables/AAS/ReferableUtils', () => ({
  useReferableUtils: () => ({
    nameToDisplay: (element: any) => element?.idShort || 'Value',
  }),
}))

const absoluteRange = resolveTimeRange({
  mode: 'absolute',
  start: '2026-05-13T18:00:00.000Z',
  stop: '2026-05-13T19:00:00.000Z',
})

function mountChart (
  type: 'line' | 'area' | 'scatter',
  yVariables: any[] = [{ idShort: 'value', unit: 'bar' }],
  chartData: any[] = [[{ time: '2026-05-13T18:30:00.000Z', value: 1 }]],
) {
  return mount(TemporalChart, {
    props: {
      type,
      chartData,
      timeRange: absoluteRange,
      viewportResetKey: 'range-a',
      yVariables,
    },
    global: {
      stubs: {
        'v-container': { template: '<div><slot /></div>' },
        'v-list': true,
        'v-list-item': true,
        'v-row': true,
        'v-col': true,
        'v-select': true,
        'v-btn-group': { template: '<div><slot /></div>' },
        'v-btn-toggle': { template: '<div><slot /></div>' },
        'v-tooltip': { template: '<div><slot name="activator" :props="{}" /></div>' },
        'v-btn': { template: '<button @click="$emit(\'click\')" />' },
        'ChartToolbar': { template: '<div><slot /></div>' },
        'ChartDownloadMenu': { template: '<button aria-label="Download" @click="$emit(\'download\', \'csv\')" />' },
      },
    },
  })
}

function lastAxisRange (chart: any) {
  return chart.setOption.mock.calls.map((call: any[]) => call[0].xAxis).findLast(Boolean)
}

describe('TemporalChart', () => {
  beforeEach(() => {
    charts.length = 0
    downloadChart.mockClear()
  })

  it.each(['line', 'area', 'scatter'] as const)('renders a %s chart with the time range and zoom controls', async type => {
    const wrapper = mountChart(type)
    await nextTick()

    const option = charts[0].setOption.mock.calls[0][0]
    expect(option.xAxis).toMatchObject({ type: 'time', min: absoluteRange.startMs, max: absoluteRange.stopMs })
    expect(option.toolbox).toMatchObject({ show: true, itemSize: 0, feature: { dataZoom: { yAxisIndex: false } } })
    expect(option.dataZoom[0]).toMatchObject({ type: 'inside', filterMode: 'filter', zoomOnMouseWheel: false })
    expect(option.series[0]).toMatchObject({
      name: 'value',
      type: type === 'scatter' ? 'scatter' : 'line',
      data: [[Date.parse('2026-05-13T18:30:00.000Z'), '1.00']],
    })
    if (type !== 'scatter') {
      expect(option.series[0]).toMatchObject({ smooth: true, sampling: 'lttb', showSymbol: false })
    }
    expect(charts[0].dispatchAction).toHaveBeenCalledWith({
      type: 'takeGlobalCursor',
      key: 'dataZoomSelect',
      dataZoomSelectActive: true,
    })
    expect(wrapper.find('[role="application"]').attributes('aria-label')).toBe(`${type} chart with 1 data series: value`)
  })

  it('follows new time ranges until the user zooms, and resets when the selection changes', async () => {
    const wrapper = mountChart('line')
    await nextTick()
    const chart = charts[0]

    const relativeRange = resolveTimeRange(
      { mode: 'relative', value: 15, unit: 'minutes' },
      new Date('2026-05-13T19:00:00.000Z'),
    )
    await wrapper.setProps({ timeRange: relativeRange })
    expect(lastAxisRange(chart)).toEqual({ min: relativeRange.startMs, max: relativeRange.stopMs })
    expect(chart.dispatchAction).toHaveBeenLastCalledWith({ type: 'dataZoom', start: 0, end: 100 })

    chart.getOption.mockReturnValue({ dataZoom: [{ start: 25, end: 75 }] })
    chart.handlers.datazoom()
    const autoRefreshedRange = resolveTimeRange(
      { mode: 'relative', value: 15, unit: 'minutes' },
      new Date('2026-05-13T19:01:00.000Z'),
    )
    await wrapper.setProps({ timeRange: autoRefreshedRange })
    expect(lastAxisRange(chart)).toEqual({ min: relativeRange.startMs, max: relativeRange.stopMs })

    await wrapper.setProps({ viewportResetKey: 'range-b' })
    expect(lastAxisRange(chart)).toEqual({ min: autoRefreshedRange.startMs, max: autoRefreshedRange.stopMs })

    // Zooming back out to the full window lets the axis follow the time range again.
    chart.handlers.datazoom()
    chart.getOption.mockReturnValue({ dataZoom: [{ start: 0, end: 100 }] })
    chart.handlers.datazoom()
    await wrapper.setProps({ timeRange: relativeRange })
    expect(lastAxisRange(chart)).toEqual({ min: relativeRange.startMs, max: relativeRange.stopMs })
  })

  it('drives zoom and pan from the toolbar', async () => {
    const wrapper = mountChart('line')
    await nextTick()
    const chart = charts[0]
    const button = (label: string) => wrapper.find(`[aria-label="${label}"]`)

    await button('Zoom in').trigger('click')
    expect(chart.dispatchAction).toHaveBeenLastCalledWith({ type: 'dataZoom', start: 25, end: 75 })

    await button('Pan').trigger('click')
    expect(chart.dispatchAction).toHaveBeenLastCalledWith({
      type: 'takeGlobalCursor',
      key: 'dataZoomSelect',
      dataZoomSelectActive: false,
    })
    expect(chart.setOption).toHaveBeenLastCalledWith({ dataZoom: [{ moveOnMouseMove: true }] })
    expect(button('Pan').attributes('aria-pressed')).toBe('true')

    // Zooming out to the full window resets the axis to the selected time range.
    await button('Zoom out').trigger('click')
    expect(lastAxisRange(chart)).toEqual({ min: absoluteRange.startMs, max: absoluteRange.stopMs })
    expect(chart.dispatchAction).toHaveBeenLastCalledWith({ type: 'dataZoom', start: 0, end: 100 })

    await button('Reset zoom').trigger('click')
    expect(chart.dispatchAction).toHaveBeenLastCalledWith({ type: 'dataZoom', start: 0, end: 100 })
  })

  it('marks the selected interpolation for screen readers', async () => {
    const wrapper = mountChart('line')
    await nextTick()
    const pressed = () => ['Smooth', 'Straight', 'Step line'].map(label => wrapper.find(`[aria-label="${label}"]`).attributes('aria-pressed'))

    expect(pressed()).toEqual(['true', 'false', 'false'])
    await wrapper.setProps({ curve: 'stepline' })
    expect(pressed()).toEqual(['false', 'false', 'true'])
  })

  it('escapes series names in the tooltip', async () => {
    mountChart('line', [{ idShort: '<img src=x onerror=alert(1)>', unit: 'bar' }])
    await nextTick()

    const { formatter } = charts[0].setOption.mock.calls[0][0].tooltip
    const html = formatter([{
      marker: '',
      seriesIndex: 0,
      seriesName: '<img src=x onerror=alert(1)>',
      value: [Date.parse('2026-05-13T18:30:00.000Z'), '1.00'],
    }])

    expect(html).not.toContain('<img')
    expect(html).toContain('&lt;img')
    expect(html).toContain('1.00 bar')
  })

  it('downloads one CSV row per timestamp, with empty cells for missing values', async () => {
    const wrapper = mountChart('line', [{ idShort: 'a' }, { idShort: 'b' }], [
      [{ time: '2026-05-13T18:30:00.000Z', value: 1 }, { time: '2026-05-13T18:31:00.000Z', value: 2 }],
      [{ time: '2026-05-13T18:30:00.000Z', value: 3 }],
    ])
    await nextTick()

    await wrapper.find('[aria-label="Download"]').trigger('click')
    expect(downloadChart).toHaveBeenCalledWith('csv', 'line-chart', expect.any(Function))
    expect(downloadChart.mock.calls[0][2]()).toEqual([
      ['Time', 'a', 'b'],
      ['2026-05-13T18:30:00.000Z', '1.00', '3.00'],
      ['2026-05-13T18:31:00.000Z', '2.00', ''],
    ])
  })
})
