// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { Ref } from 'vue'
import type { ThemeInstance } from 'vuetify'
import { BarChart, GaugeChart, LineChart, PieChart, ScatterChart } from 'echarts/charts'
import {
  DataZoomComponent,
  GridComponent,
  LegendComponent,
  ToolboxComponent,
  TooltipComponent,
} from 'echarts/components'
import { type ECharts, format, init, registerTheme, use } from 'echarts/core'
import { CanvasRenderer, SVGRenderer } from 'echarts/renderers'
import { useTheme } from 'vuetify'
import { downloadFile } from '@/utils/generalUtils'

// Register only what the widgets use, so the bundle stays small.
// No ECharts aria: each widget labels its own wrapper, and a second label would be read twice.
// The toolbox stays hidden; it provides the box zoom that the Vuetify toolbar switches on.
// The SVG renderer is only used to export charts as SVG.
use([
  BarChart,
  GaugeChart,
  LineChart,
  PieChart,
  ScatterChart,
  DataZoomComponent,
  GridComponent,
  LegendComponent,
  ToolboxComponent,
  TooltipComponent,
  CanvasRenderer,
  SVGRenderer,
])

// The ApexCharts default palette, so the charts keep the colors users know.
export const CHART_COLORS = ['#008FFB', '#00E396', '#FEB019', '#FF4560', '#775DD0']

export type ChartDownloadFormat = 'csv' | 'png' | 'svg'

export type ChartHandle = {
  chart: ECharts
  themeName: string
  dispose: () => void
}

type VuetifyTheme = ThemeInstance['current']['value']

export function createChart (element: HTMLElement, theme: VuetifyTheme): ChartHandle {
  // zrender writes the font into SVG attributes without escaping, so double quotes would break SVG exports.
  const themeName = registerVuetifyTheme(theme, getComputedStyle(element).fontFamily.replaceAll('"', '\''))
  const chart = init(element, themeName)
  chart.setOption({
    // Axis labels stay inside these margins; the bottom leaves room for the legend.
    grid: { left: 4, right: 8, top: 16, bottom: 40, outerBoundsMode: 'same' },
  })

  // ECharts does not follow its container size by itself.
  const observer = new ResizeObserver(() => chart.resize())
  observer.observe(element)

  return {
    chart,
    themeName,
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

  watch(() => theme.global.name.value, () => {
    disposeChart()
    render()
  })

  onMounted(render)

  onBeforeUnmount(disposeChart)

  // Creates the chart on first use, once the element is in the DOM.
  function getChart (): ECharts | null {
    if (!handle && element.value) {
      handle = createChart(element.value, theme.global.current.value)
    }
    return handle?.chart ?? null
  }

  function disposeChart (): void {
    handle?.dispose()
    handle = null
  }

  // `csvRows` returns the header row first, then one row per data point.
  function downloadChart (format: ChartDownloadFormat, filename: string, csvRows: () => unknown[][]): void {
    if (format === 'csv') {
      downloadFile(`${filename}.csv`, new Blob([toCsv(csvRows())], { type: 'text/csv;charset=utf-8' }))
      return
    }

    getChart()
    if (handle) {
      downloadFile(`${filename}.${format}`, renderImage(handle, format, String(theme.global.current.value.colors.surface)))
    }
  }

  return { getChart, downloadChart, isDark }
}

export type TooltipRow = {
  // ECharts' colored dot for the series, already HTML.
  marker: string
  label: string
  value: string
}

// Tooltip content in the style of the app's dialogs: a header strip, then label and value per row.
// Escapes the title, labels and values, because they come from the AAS.
export function tooltipHtml (title: string, rows: TooltipRow[]): string {
  const header = `<div style="padding: 6px 12px; font-weight: 500; background: rgb(var(--v-theme-cardHeader)); border-bottom: 1px solid rgba(var(--v-border-color), var(--v-border-opacity))">${format.encodeHTML(title)}</div>`
  const cells = rows.map(row => `<span>${row.marker}${format.encodeHTML(row.label)}</span><b style="text-align: right">${format.encodeHTML(row.value)}</b>`)
  return `${header}<div style="display: grid; grid-template-columns: auto auto; column-gap: 16px; row-gap: 2px; padding: 6px 12px 8px">${cells.join('')}</div>`
}

// RFC 4180 CSV with a byte order mark, so spreadsheet tools read units like °C correctly.
export function toCsv (rows: unknown[][]): string {
  return '﻿' + rows.map(row => row.map(value => toCsvCell(value)).join(',')).join('\r\n')
}

function toCsvCell (value: unknown): string {
  // Gaps in the chart (null, NaN) become empty cells.
  let text = value === null || value === undefined || Number.isNaN(value) ? '' : String(value)
  // Text from the AAS must not run as a spreadsheet formula. Numbers like -1.5 stay as they are.
  if (/^[=+\-@\t\r]/.test(text) && !Number.isFinite(Number(text))) {
    text = `'${text}`
  }
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

// Builds an ECharts theme from the Vuetify theme, so charts use the app's font, text and border colors.
function registerVuetifyTheme (theme: VuetifyTheme, fontFamily: string): string {
  const { variables } = theme
  // Vuetify resolves theme colors to hex strings at runtime.
  const colors = theme.colors as Record<string, string>
  const text = withOpacity(colors['on-surface'], variables['high-emphasis-opacity'])
  const mutedText = withOpacity(colors['on-surface'], variables['medium-emphasis-opacity'])
  const border = withOpacity(String(variables['border-color']), variables['border-opacity'])
  // Dots get a border in the surface color, so they stay visible where they overlap.
  const dotStyle = { borderColor: colors.surface, borderWidth: 1.5 }
  const axis = {
    axisLine: { lineStyle: { color: mutedText } },
    axisTick: { lineStyle: { color: mutedText } },
    axisLabel: { color: mutedText },
    splitLine: { lineStyle: { color: border } },
  }

  const name = `basyx-${theme.dark ? 'dark' : 'light'}`
  registerTheme(name, {
    darkMode: theme.dark,
    color: CHART_COLORS,
    backgroundColor: 'transparent',
    textStyle: { fontFamily, color: text },
    legend: { textStyle: { color: text }, itemWidth: 12, itemHeight: 12, itemGap: 16 },
    // Bordered and rounded like the app's dialogs; tooltipHtml draws the header strip and rows.
    tooltip: {
      backgroundColor: colors.surface,
      borderColor: border,
      borderWidth: 1,
      padding: 0,
      textStyle: { color: text, fontFamily, fontSize: 13 },
      extraCssText: 'border-radius: 8px; overflow: hidden; box-shadow: 0 4px 8px rgba(0,0,0,.2);',
      axisPointer: { lineStyle: { color: mutedText }, crossStyle: { color: mutedText } },
    },
    categoryAxis: axis,
    valueAxis: axis,
    timeAxis: axis,
    line: { symbol: 'circle', symbolSize: 8, itemStyle: dotStyle },
    scatter: { symbol: 'circle', itemStyle: dotStyle },
    bar: { label: { color: mutedText } },
    pie: { itemStyle: { borderColor: colors.surface, borderWidth: 2 } },
    gauge: {
      progress: { itemStyle: { color: colors.primary } },
      axisLine: { lineStyle: { color: [[1, border]] } },
    },
  })
  return name
}

// Accepts #rgb and #rrggbb; Vuetify writes generated on-colors as #fff or #000.
function withOpacity (hex: string, opacity: unknown): string {
  const digits = hex.slice(1)
  const value = Number.parseInt(digits.length < 6 ? digits.slice(0, 3).replaceAll(/./g, '$&$&') : digits.slice(0, 6), 16)
  return `rgba(${value >> 16}, ${(value >> 8) & 255}, ${value & 255}, ${Number(opacity)})`
}

// Images get the surface color as background, so the text stays readable outside the app.
function renderImage (handle: ChartHandle, format: 'png' | 'svg', backgroundColor: string): Blob {
  const { chart } = handle
  if (format === 'png') {
    const dataUrl = chart.getDataURL({ type: 'png', pixelRatio: 2, backgroundColor, excludeComponents: ['toolbox'] })
    const bytes = Uint8Array.from(atob(dataUrl.split(',', 2)[1] ?? ''), char => char.codePointAt(0) ?? 0)
    return new Blob([bytes], { type: 'image/png' })
  }

  // The visible chart draws on a canvas, so a second chart renders the same options as SVG.
  const svgChart = init(null, handle.themeName, { renderer: 'svg', ssr: true, width: chart.getWidth(), height: chart.getHeight() })
  try {
    svgChart.setOption({ ...chart.getOption(), backgroundColor, animation: false, toolbox: { show: false } })
    return new Blob([svgChart.renderToSVGString()], { type: 'image/svg+xml' })
  } finally {
    svgChart.dispose()
  }
}
