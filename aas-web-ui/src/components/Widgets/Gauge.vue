<!--
SPDX-FileCopyrightText: 2024 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-container class="pa-0" fluid>
    <v-row justify="center">
      <v-col
        v-for="(item, index) in gaugeItems"
        :key="item.key"
        cols="12"
        md="6"
        xl="4"
      >
        <div
          :aria-label="gaugeAccessibleLabel(item)"
          class="text-center"
          role="group"
        >
          <div :ref="element => setGaugeChartRef(element, index)" class="gauge" />
          <div class="text-title-medium">{{ item.label }}</div>

          <div class="text-headline-small text-primary">
            {{ formatGaugeValue(item.value) }}<span v-if="item.unit"> {{ item.unit }}</span>
          </div>
        </div>
      </v-col>
    </v-row>
  </v-container>
</template>

<script lang="ts" setup>
  import type { ComponentPublicInstance } from 'vue'
  import { useTheme } from 'vuetify'
  import { useConceptDescriptionHandling } from '@/composables/AAS/ConceptDescriptionHandling'
  import { useReferableUtils } from '@/composables/AAS/ReferableUtils'
  import { type ChartHandle, chartThemeName, createChart } from '@/composables/ECharts'

  type GaugeItem = {
    key: string
    value: number
    label: string
    unit: string
  }

  const props = defineProps<{
    chartData: any
    yVariables: any
  }>()

  const theme = useTheme()

  // Composables
  const { unitSuffix } = useConceptDescriptionHandling()
  const { nameToDisplay } = useReferableUtils()

  const gaugeChartElements = ref<Array<HTMLElement | null>>([])
  const chartHandles: ChartHandle[] = []

  // Computed properties
  const currentTheme = computed(() => {
    return theme.global.current.value.dark
  })

  const gaugeItems = computed<GaugeItem[]>(() => {
    if (!Array.isArray(props.chartData)) {
      return []
    }

    return props.chartData.flatMap((series: any, index: number) => {
      const lastDataPoint = Array.isArray(series) ? series.at(-1) : undefined
      if (
        !lastDataPoint
        || lastDataPoint.value === null
        || lastDataPoint.value === undefined
        || lastDataPoint.value === ''
      ) {
        return []
      }

      const value = Number(lastDataPoint.value)
      if (!Number.isFinite(value)) {
        return []
      }

      const yVariable = props.yVariables?.[index]
      return [{
        key: yVariable?.idShort || `gauge-${index}`,
        value,
        label: yVariable ? nameToDisplay(yVariable) : `Value ${index + 1}`,
        unit: yVariable ? unitSuffix(yVariable) : '',
      }]
    })
  })

  onMounted(async () => {
    await nextTick()
    renderCharts()
  })

  onUnmounted(() => {
    destroyCharts()
  })

  watch(
    [() => props.chartData, () => props.yVariables],
    async () => {
      await nextTick()
      renderCharts()
    },
    { deep: true },
  )

  watch(currentTheme, dark => {
    for (const { chart } of chartHandles) {
      chart.setTheme(chartThemeName(dark))
    }
  })

  function setGaugeChartRef (element: Element | ComponentPublicInstance | null, index: number): void {
    gaugeChartElements.value[index] = element instanceof HTMLElement ? element : null
  }

  function renderCharts (): void {
    destroyCharts()

    for (const [index, item] of gaugeItems.value.entries()) {
      const chartElement = gaugeChartElements.value[index]
      if (!chartElement) {
        continue
      }

      const handle = createChart(chartElement, currentTheme.value)
      handle.chart.setOption({
        series: [{
          type: 'gauge',
          // ECharts counts angles counterclockwise from three o'clock: -140° to 140° from twelve o'clock.
          startAngle: 230,
          endAngle: -50,
          min: 0,
          max: 100,
          radius: '70%',
          progress: { show: true, width: 32 },
          axisLine: { lineStyle: { width: 32 } },
          pointer: { show: false },
          axisTick: { show: false },
          splitLine: { show: false },
          axisLabel: { show: false },
          title: { show: false },
          detail: { show: false },
          data: [{ value: item.value, name: item.label }],
        }],
      })
      chartHandles.push(handle)
    }
  }

  function destroyCharts (): void {
    for (const handle of chartHandles.splice(0)) {
      handle.dispose()
    }
  }

  function formatGaugeValue (value: number): string {
    return value.toFixed(2)
  }

  function gaugeAccessibleLabel (item: GaugeItem): string {
    const unit = item.unit ? ` ${item.unit}` : ''
    return `${item.label}: ${formatGaugeValue(item.value)}${unit}`
  }
</script>

<style scoped>
  .gauge {
    height: 280px;
  }
</style>
