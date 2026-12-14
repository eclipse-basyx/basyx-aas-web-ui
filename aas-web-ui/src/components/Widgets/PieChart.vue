<!--
SPDX-FileCopyrightText: 2025 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-container class="pa-0" fluid>
    <div :aria-label="ariaLabel" role="img">
      <div ref="chartElement" class="chart" />
    </div>
  </v-container>
</template>

<script lang="ts" setup>
  import { format } from 'echarts/core'
  import { useECharts } from '@/composables/ECharts'

  const props = defineProps<{
    chartData: Array<{ label: string, value: number }>
    chartTitle?: string
  }>()

  const chartElement = ref<HTMLElement | null>(null)
  const { getChart, isDark } = useECharts(chartElement, renderChart)

  const ariaLabel = computed(() => {
    const slices = (props.chartData || []).map(item => `${item.label}: ${item.value.toFixed(2)} CO₂eq`)
    return `${props.chartTitle || 'Pie chart'}: ${slices.join(', ')}`
  })

  watch(() => props.chartData, renderChart, { deep: true })

  function renderChart (): void {
    if (!props.chartData || props.chartData.length === 0) {
      console.warn('No chart data available to render.')
      return
    }

    getChart()?.setOption({
      // Slices are named by index, because the legend merges entries with the same name.
      legend: { bottom: 0, left: 'center', icon: 'circle', formatter: (name: string) => props.chartData[Number(name)]?.label ?? name },
      tooltip: {
        trigger: 'item',
        formatter: (params: any) => `<b>${format.encodeHTML(props.chartData[params.dataIndex]?.label ?? '')}</b><br>${params.value.toFixed(2)} CO₂eq`,
      },
      series: [{
        type: 'pie',
        radius: '80%',
        center: ['50%', '45%'],
        label: {
          position: 'inside',
          color: isDark.value ? '#000000' : '#ffffff',
          fontWeight: 'bold',
          formatter: (params: any) => `${params.percent.toFixed(1)}%`,
        },
        data: props.chartData.map((item, index) => ({ name: String(index), value: item.value })),
      }],
    })
  }
</script>

<style scoped>
  .chart {
    height: 400px;
  }
</style>
