<!--
SPDX-FileCopyrightText: 2024 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-container class="pa-0" fluid>
    <!-- In the TimeSeries plugin the tools sit in the card header; elsewhere they stay above the chart. -->
    <Teleport defer :disabled="!toolbarTarget" :to="toolbarTarget || 'body'">
      <div class="d-flex flex-wrap align-center ga-2" :class="{ 'justify-end mb-2': !toolbarTarget }">
        <v-text-field
          v-model="numberOfCategories"
          class="bins-field"
          density="compact"
          hide-details
          label="Bins"
          type="number"
          variant="outlined"
          @blur="updateChart()"
          @keydown.enter="updateChart()"
        />

        <v-btn-group border size="small">
          <v-tooltip location="top" text="Stacked">
            <template #activator="{ props: tooltipProps }">
              <v-btn
                v-bind="tooltipProps"
                :active="stacked"
                aria-label="Stacked"
                :aria-pressed="stacked"
                icon="mdi-chart-bar-stacked"
                @click="stacked = !stacked"
              />
            </template>
          </v-tooltip>

          <ChartDownloadMenu @download="download" />
        </v-btn-group>
      </div>
    </Teleport>

    <div :aria-label="ariaLabel" role="img">
      <div ref="chartElement" class="chart" />
    </div>
  </v-container>
</template>

<script lang="ts" setup>
  import { useChartHandling } from '@/composables/ChartHandling'
  import { CHART_COLORS, type ChartDownloadFormat, tooltipHtml, useECharts } from '@/composables/ECharts'

  const props = defineProps<{
    chartData: any
    // CSS selector of the element the tools are teleported into
    toolbarTarget?: string
  }>()

  const stacked = defineModel<boolean>('stacked', { default: false })

  const { prepareHistogramData } = useChartHandling()

  const chartElement = ref<HTMLElement | null>(null)
  const { getChart, downloadChart } = useECharts(chartElement, renderChart)

  const numberOfCategories = ref(20) // Default number of bins

  const ariaLabel = computed(() => `Histogram with ${numberOfCategories.value} bins`)

  watch([() => props.chartData, stacked], updateChart, { deep: true })

  function renderChart (): void {
    getChart()?.setOption({
      legend: { show: false },
      tooltip: {
        trigger: 'item',
        formatter: (params: any) => tooltipHtml(params.name, [{ marker: params.marker, label: `Value ${params.seriesIndex + 1}`, value: String(params.value) }]),
      },
      xAxis: { type: 'category', axisLabel: { rotate: 45 } },
      yAxis: { type: 'value' },
    })
    updateChart()
  }

  function updateChart (): void {
    const { histograms, categories } = prepareHistogramData(props.chartData, numberOfCategories.value)
    if (!histograms || !categories || histograms.length === 0 || categories.length === 0) {
      console.warn('No histogram data available to render.')
      return
    }

    getChart()?.setOption({
      xAxis: { data: categories },
      series: histograms.map((histogram: number[], index: number) => ({
        name: 'Number of values in bin',
        type: 'bar',
        stack: stacked.value ? 'total' : undefined,
        // All series share one name, so pick the color by index as ECharts would pick it by name.
        itemStyle: { borderRadius: [4, 4, 0, 0], color: CHART_COLORS[index % CHART_COLORS.length] },
        label: { show: true, position: 'top', formatter: (params: any) => (params.value ? String(params.value) : '') },
        data: histogram,
      })),
    }, { replaceMerge: ['series'] })
  }

  function download (fileFormat: ChartDownloadFormat): void {
    downloadChart(fileFormat, 'histogram', csvRows)
  }

  function csvRows (): unknown[][] {
    const { histograms = [], categories = [] } = prepareHistogramData(props.chartData, numberOfCategories.value)
    const header = ['Bin', ...histograms.map((_: number[], index: number) => `Value ${index + 1}`)]
    const rows = categories.map((category: string, bin: number) => [category, ...histograms.map((histogram: number[]) => histogram[bin])])
    return [header, ...rows]
  }
</script>

<style scoped>
  .chart {
    height: 350px;
  }

  .bins-field {
    width: 96px;
    flex: none;
  }
</style>
