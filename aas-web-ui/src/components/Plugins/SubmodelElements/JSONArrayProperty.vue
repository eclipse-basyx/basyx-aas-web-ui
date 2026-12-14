<!--
SPDX-FileCopyrightText: 2024 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-container class="pa-0" fluid>
    <v-card class="pa-3">
      <ChartToolbar>
        <v-btn-group border size="small">
          <ChartDownloadMenu @download="download" />
        </v-btn-group>
      </ChartToolbar>

      <div :aria-label="ariaLabel" role="img">
        <div ref="chartElement" class="chart" />
      </div>
    </v-card>
  </v-container>
</template>

<script lang="ts" setup>
  import { type ChartDownloadFormat, tooltipHtml, useECharts } from '@/composables/ECharts'

  interface ChartSeries {
    name: string
    data: number[]
  }

  // Options
  defineOptions({
    name: 'JSONArrayProperty',
    // eslint-disable-next-line unicorn/prefer-https -- Semantic IDs are exact identifiers, not fetch URLs.
    semanticId: 'http://iese.fraunhofer.de/prop_jsonarray',
  })

  const props = defineProps<{
    submodelElementData: any
  }>()

  const chartElement = ref<HTMLElement | null>(null)
  const { getChart, downloadChart } = useECharts(chartElement, renderChart)

  const series = computed(() => prepareSeries())

  const ariaLabel = computed(() => {
    const names = series.value.map(item => item.name)
    return `line chart with ${names.length} data series: ${names.join(', ')}`
  })

  watch(series, renderChart)

  function renderChart (): void {
    if (Object.keys(props.submodelElementData).length === 0) {
      return
    }

    const length = Math.max(0, ...series.value.map(item => item.data.length))
    getChart()?.setOption({
      legend: { show: series.value.length > 1, bottom: 0, icon: 'circle' },
      tooltip: {
        trigger: 'axis',
        formatter: (params: any[]) => tooltipHtml(`Index ${params[0]?.axisValue ?? ''}`, params.map(item => ({ marker: item.marker, label: item.seriesName, value: Number.isFinite(item.value) ? String(item.value) : '-' }))),
      },
      xAxis: { type: 'category', boundaryGap: false, data: Array.from({ length }, (_, index) => index + 1) },
      yAxis: { type: 'value', scale: true },
      series: series.value.map(item => ({
        name: item.name,
        type: 'line',
        smooth: true,
        lineStyle: { width: 3 },
        data: item.data,
      })),
    }, { replaceMerge: ['series'] })
  }

  function download (fileFormat: ChartDownloadFormat): void {
    downloadChart(fileFormat, props.submodelElementData.idShort || 'chart', csvRows)
  }

  function csvRows (): unknown[][] {
    const length = Math.max(0, ...series.value.map(item => item.data.length))
    const rows = Array.from({ length }, (_, index) => [index + 1, ...series.value.map(item => item.data[index])])
    return [['Index', ...series.value.map(item => item.name)], ...rows]
  }

  function prepareSeries (): ChartSeries[] {
    if (!props.submodelElementData || !props.submodelElementData.value) {
      return []
    }

    let chartData
    try {
      chartData = JSON.parse(props.submodelElementData.value) // parse the value of the SubmodelElement
    } catch (error) {
      console.error('Failed to parse JSON data:', error)
      return []
    }

    const seriesName = props.submodelElementData.idShort
    let series: ChartSeries[] = []

    try {
      // check if the value is an array or an object
      if (Array.isArray(chartData)) {
        // array in form of [y1, y2, y3, ..., yn ]
        series = [
          {
            name: seriesName,
            data: toNumbers(chartData),
          },
        ]
      } else if (typeof chartData === 'object' && chartData !== null) {
        // object in form of { title1: [y11, y12, y13, ..., y1n], title2: [y21, y22, y23, ..., y2n] }
        series = Object.keys(chartData).map(key => {
          if (!Array.isArray(chartData[key])) {
            throw new TypeError(`Expected array data for key "${key}"`)
          }
          return {
            name: key,
            data: toNumbers(chartData[key]),
          }
        })
      } else {
        throw new Error('Invalid data format: expected array or object with array values')
      }
    } catch (error) {
      console.error('Failed to process chart data:', error)
      return [
        {
          name: seriesName || 'Error',
          data: [],
        },
      ]
    }

    return series
  }

  // ECharts reads objects in series data as options, e.g. a tooltip formatter with HTML.
  // The value comes from the AAS, so only numbers reach the chart; anything else becomes a gap.
  function toNumbers (values: unknown[]): number[] {
    return values.map(value => {
      const number = Number.parseFloat(String(value))
      return Number.isFinite(number) ? number : Number.NaN
    })
  }
</script>

<style scoped>
  .chart {
    height: 320px;
  }
</style>
