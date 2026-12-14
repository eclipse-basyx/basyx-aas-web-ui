<!--
SPDX-FileCopyrightText: 2024 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-container class="pa-0" fluid>
    <!-- Options -->
    <v-list class="pa-0" nav style="margin-left: -8px; margin-top: -14px">
      <v-list-item class="pb-0">
        <template #title>
          <div class="text-title-small">{{ 'Options: ' }}</div>
        </template>
      </v-list-item>
    </v-list>

    <v-row align="center">
      <v-col cols="auto">
        <v-text-field
          v-model="numberOfCategories"
          density="compact"
          hide-details
          label="Bins"
          type="number"
          variant="outlined"
          @blur="updateChart()"
          @keydown.enter="updateChart()"
        />
      </v-col>

      <v-col cols="auto">
        <v-switch
          v-model="stacked"
          density="compact"
          hide-details
          label="stacked"
        />
      </v-col>
    </v-row>

    <div :aria-label="ariaLabel" role="img">
      <div ref="chartElement" class="chart" />
    </div>
  </v-container>
</template>

<script lang="ts" setup>
  import { useChartHandling } from '@/composables/ChartHandling'
  import { CHART_COLORS, useECharts } from '@/composables/ECharts'

  const props = defineProps<{
    chartData: any
  }>()

  const stacked = defineModel<boolean>('stacked', { default: false })

  const { prepareHistogramData } = useChartHandling()

  const chartElement = ref<HTMLElement | null>(null)
  const { getChart } = useECharts(chartElement, renderChart)

  const numberOfCategories = ref(20) // Default number of bins

  const ariaLabel = computed(() => `Histogram with ${numberOfCategories.value} bins`)

  watch([() => props.chartData, stacked], updateChart, { deep: true })

  function renderChart (): void {
    getChart()?.setOption({
      legend: { show: false },
      tooltip: { trigger: 'item' },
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
</script>

<style scoped>
  .chart {
    height: 350px;
  }
</style>
