<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-container class="pa-0" fluid>
    <!-- In the TimeSeries plugin the tools sit in the card header; elsewhere they stay above the chart. -->
    <Teleport defer :disabled="!toolbarTarget" :to="toolbarTarget || 'body'">
      <div class="d-flex flex-wrap align-center ga-2" :class="{ 'justify-end mb-2': !toolbarTarget }">
        <v-btn-toggle
          v-if="type !== 'scatter'"
          v-model="curve"
          aria-label="Interpolation"
          border
          mandatory
          size="small"
        >
          <v-tooltip
            v-for="option in curveOptions"
            :key="option.value"
            location="top"
            :text="option.label"
          >
            <template #activator="{ props: tooltipProps }">
              <v-btn
                v-bind="tooltipProps"
                :aria-label="option.label"
                :icon="option.icon"
                :value="option.value"
              />
            </template>
          </v-tooltip>
        </v-btn-toggle>

        <v-btn-group border size="small">
          <v-tooltip
            v-for="tool in tools"
            :key="tool.label"
            location="top"
            :text="tool.label"
          >
            <template #activator="{ props: tooltipProps }">
              <v-btn
                v-bind="tooltipProps"
                :active="tool.pressed"
                :aria-label="tool.label"
                :aria-pressed="tool.pressed"
                :icon="tool.icon"
                @click="tool.action"
              />
            </template>
          </v-tooltip>
        </v-btn-group>

        <v-btn-group border size="small">
          <ChartDownloadMenu @download="download" />
        </v-btn-group>
      </div>
    </Teleport>

    <div :aria-label="ariaLabel" role="application">
      <div ref="chartElement" class="chart" />
    </div>
  </v-container>
</template>

<script lang="ts" setup>
  import type { ChartCurve, TemporalChartType } from '@/components/Widgets/chartSettings'
  import { time } from 'echarts/core'
  import { type ResolvedTimeRange, toTimeAxisRange } from '@/components/Plugins/Submodels/TimeSeries/timeRange'
  import { useChartHandling } from '@/composables/ChartHandling'
  import { type ChartDownloadFormat, tooltipHtml, useECharts } from '@/composables/ECharts'

  type CursorMode = 'zoom' | 'pan'

  const props = defineProps<{
    type: TemporalChartType
    chartData: any
    yVariables: any
    timeRange: ResolvedTimeRange | null
    viewportResetKey?: string
    // CSS selector of the element the tools are teleported into
    toolbarTarget?: string
  }>()

  const curve = defineModel<ChartCurve>('curve', { default: 'smooth' })

  const { prepareSeriesValues, prepareYValueTooltip, prepareLegend } = useChartHandling()

  const chartElement = ref<HTMLElement | null>(null)
  const { getChart, downloadChart } = useECharts(chartElement, renderChart)

  const cursorMode = ref<CursorMode>('zoom')
  const curveOptions: Array<{ value: ChartCurve, label: string, icon: string }> = [
    { value: 'smooth', label: 'Smooth', icon: 'mdi-chart-bell-curve' },
    { value: 'straight', label: 'Straight', icon: 'mdi-vector-polyline' },
    { value: 'stepline', label: 'Step line', icon: 'mdi-stairs' },
  ]
  let isViewportZoomed = false
  let lastViewportResetKey = props.viewportResetKey

  const series = computed(() => prepareSeriesValues(props.chartData, props.yVariables))

  const ariaLabel = computed(() => {
    const names = series.value.map((item: any) => item.name)
    return `${props.type} chart with ${names.length} data series: ${names.join(', ')}`
  })

  const tools = computed(() => [
    { label: 'Zoom to selection', icon: 'mdi-selection-drag', pressed: cursorMode.value === 'zoom', action: () => setCursorMode('zoom') },
    { label: 'Zoom in', icon: 'mdi-magnify-plus-outline', pressed: undefined, action: () => zoomBy(0.5) },
    { label: 'Zoom out', icon: 'mdi-magnify-minus-outline', pressed: undefined, action: () => zoomBy(2) },
    { label: 'Pan', icon: 'mdi-hand-back-left-outline', pressed: cursorMode.value === 'pan', action: () => setCursorMode('pan') },
    { label: 'Reset zoom', icon: 'mdi-restore', pressed: undefined, action: resetZoom },
  ])

  watch([() => props.chartData, curve], updateSeries, { deep: true })

  watch(
    [() => props.timeRange, () => props.viewportResetKey],
    () => {
      const shouldResetViewport = props.viewportResetKey !== lastViewportResetKey
      lastViewportResetKey = props.viewportResetKey
      if (shouldResetViewport || !isViewportZoomed) {
        resetZoom()
      }
    },
    { deep: true },
  )

  function renderChart (): void {
    const chart = getChart()
    if (!chart) {
      return
    }

    chart.setOption({
      legend: { bottom: 0, icon: 'circle', formatter: formatLegend },
      tooltip: { trigger: props.type === 'scatter' ? 'item' : 'axis', formatter: formatTooltip },
      // Drawn at zero size: it only provides the box zoom that the Vuetify toolbar switches on.
      // A toolbox with show: false never creates that feature.
      toolbox: { show: true, itemSize: 0, showTitle: false, feature: { dataZoom: { xAxisIndex: 0, yAxisIndex: false } } },
      // Filtering the zoomed-out data rescales the y-axis to the visible values.
      dataZoom: [{ type: 'inside', xAxisIndex: 0, filterMode: 'filter', zoomOnMouseWheel: false, moveOnMouseWheel: false, moveOnMouseMove: false }],
      xAxis: {
        type: 'time',
        ...toTimeAxisRange(props.timeRange),
        splitNumber: 10,
        splitLine: { show: false },
        axisLabel: {
          hideOverlap: true,
          formatter: {
            year: '{yyyy}',
            month: '{MMM} \'{yy}',
            day: '{dd} {MMM}',
            hour: '{HH}:{mm}',
            minute: '{HH}:{mm}',
            second: '{HH}:{mm}:{ss}',
            millisecond: '{HH}:{mm}:{ss}.{SSS}',
          },
        },
      },
      yAxis: {
        type: 'value',
        scale: true,
        axisLabel: { formatter: (value: number) => value.toFixed(2) },
      },
      series: buildSeries(),
    })
    isViewportZoomed = false
    // Zooming back out to the full window counts as not zoomed, so the axis follows the time range again.
    chart.on('datazoom', () => {
      const zoomWindow = (chart.getOption().dataZoom as Array<{ start: number, end: number }> | undefined)?.[0]
      isViewportZoomed = !!zoomWindow && (zoomWindow.start > 0 || zoomWindow.end < 100)
    })
    setCursorMode(cursorMode.value)
  }

  function updateSeries (): void {
    getChart()?.setOption({ series: buildSeries() }, { replaceMerge: ['series'] })
  }

  function buildSeries (): any[] {
    return series.value.map((item: any) => props.type === 'scatter'
      ? { name: item.name, type: 'scatter', symbolSize: 8, large: true, data: item.data }
      : {
        name: item.name,
        type: 'line',
        data: item.data,
        smooth: curve.value === 'smooth',
        step: curve.value === 'stepline' ? 'end' : false,
        lineStyle: { width: 3 },
        areaStyle: props.type === 'area' ? { opacity: 0.25 } : undefined,
        // Keeps large series fast and readable.
        showSymbol: false,
        sampling: 'lttb',
      })
  }

  function setCursorMode (mode: CursorMode): void {
    cursorMode.value = mode
    const chart = getChart()
    chart?.dispatchAction({ type: 'takeGlobalCursor', key: 'dataZoomSelect', dataZoomSelectActive: mode === 'zoom' })
    chart?.setOption({ dataZoom: [{ moveOnMouseMove: mode === 'pan' }] })
  }

  function zoomBy (factor: number): void {
    const chart = getChart()
    const zoomWindow = (chart?.getOption().dataZoom as Array<{ start: number, end: number }> | undefined)?.[0]
    if (!chart || !zoomWindow) {
      return
    }

    const center = (zoomWindow.start + zoomWindow.end) / 2
    const halfSpan = Math.min(50, ((zoomWindow.end - zoomWindow.start) * factor) / 2)
    const start = Math.min(Math.max(center - halfSpan, 0), 100 - 2 * halfSpan)
    // Back at the full window, also catch up with the time range that auto refresh moved meanwhile.
    if (start === 0 && halfSpan === 50) {
      resetZoom()
      return
    }
    chart.dispatchAction({ type: 'dataZoom', start, end: start + 2 * halfSpan })
  }

  function resetZoom (): void {
    const chart = getChart()
    chart?.setOption({ xAxis: toTimeAxisRange(props.timeRange) })
    chart?.dispatchAction({ type: 'dataZoom', start: 0, end: 100 })
    isViewportZoomed = false
  }

  function formatLegend (name: string): string {
    const index = series.value.findIndex((item: any) => item.name === name)
    return prepareLegend(props.yVariables).formatter(name, index)
  }

  function formatTooltip (params: any): string {
    const items = Array.isArray(params) ? params : [params]
    if (items.length === 0) {
      return ''
    }

    const tooltips = prepareYValueTooltip(props.chartData, props.yVariables)
    return tooltipHtml(time.format(items[0].value[0], '{dd} {MMM} {yyyy} {HH}:{mm}:{ss}', false), items.map(item => ({
      marker: item.marker,
      label: item.seriesName,
      value: tooltips[item.seriesIndex]?.formatter(item.value[1]) ?? String(item.value[1]),
    })))
  }

  function download (fileFormat: ChartDownloadFormat): void {
    downloadChart(fileFormat, `${props.type}-chart`, csvRows)
  }

  // One row per timestamp, with an empty cell where a series has no value at that time.
  function csvRows (): unknown[][] {
    const valuesByTime = new Map<number, unknown[]>()
    for (const [index, item] of series.value.entries()) {
      for (const [timestamp, value] of item.data) {
        const row = valuesByTime.get(timestamp) ?? Array.from({ length: series.value.length }, () => '')
        row[index] = value
        valuesByTime.set(timestamp, row)
      }
    }
    const rows = [...valuesByTime.entries()]
      .toSorted(([a], [b]) => a - b)
      .map(([timestamp, values]) => [new Date(timestamp).toISOString(), ...values])
    return [['Time', ...series.value.map((item: any) => item.name)], ...rows]
  }
</script>

<style scoped>
  .chart {
    height: 350px;
  }
</style>
