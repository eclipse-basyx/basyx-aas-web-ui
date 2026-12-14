// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { Ref } from 'vue'
import { BarChart, GaugeChart, LineChart, PieChart, ScatterChart } from 'echarts/charts'
import {
  AriaComponent,
  DataZoomComponent,
  GridComponent,
  LegendComponent,
  ToolboxComponent,
  TooltipComponent,
} from 'echarts/components'
import { type ECharts, init, use } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { useTheme } from 'vuetify'

// Register only what the widgets use, so the bundle stays small.
// The toolbox stays hidden; it provides the box zoom that the Vuetify toolbar switches on.
use([
  BarChart,
  GaugeChart,
  LineChart,
  PieChart,
  ScatterChart,
  AriaComponent,
  DataZoomComponent,
  GridComponent,
  LegendComponent,
  ToolboxComponent,
  TooltipComponent,
  CanvasRenderer,
])

// The ApexCharts default palette, so the charts keep the colors users know.
export const CHART_COLORS = ['#008FFB', '#00E396', '#FEB019', '#FF4560', '#775DD0']

export type ChartHandle = {
  chart: ECharts
  dispose: () => void
}

export function createChart (element: HTMLElement, dark: boolean): ChartHandle {
  const chart = init(element, dark ? 'dark' : 'default')
  chart.setOption({
    backgroundColor: 'transparent',
    color: CHART_COLORS,
    aria: { enabled: true },
    // Axis labels stay inside these margins; the bottom leaves room for the legend.
    grid: { left: 8, right: 24, top: 16, bottom: 40, outerBoundsMode: 'same' },
  })

  // ECharts does not follow its container size by itself.
  const observer = new ResizeObserver(() => chart.resize())
  observer.observe(element)

  return {
    chart,
    dispose: () => {
      observer.disconnect()
      chart.dispose()
    },
  }
}

// `render` draws the whole chart. It runs again on a fresh chart when the theme changes,
// because ECharts' setTheme only keeps the options of the first setOption call.
export function useECharts (element: Ref<HTMLElement | null>, render: () => void) {
  const theme = useTheme()

  let handle: ChartHandle | null = null

  const isDark = computed(() => theme.global.current.value.dark)

  watch(isDark, () => {
    disposeChart()
    render()
  })

  onMounted(render)

  onBeforeUnmount(disposeChart)

  // Creates the chart on first use, once the element is in the DOM.
  function getChart (): ECharts | null {
    if (!handle && element.value) {
      handle = createChart(element.value, isDark.value)
    }
    return handle?.chart ?? null
  }

  function disposeChart (): void {
    handle?.dispose()
    handle = null
  }

  return { getChart, isDark }
}
