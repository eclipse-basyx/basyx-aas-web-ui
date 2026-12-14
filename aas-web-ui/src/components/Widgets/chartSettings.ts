// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

export type ChartCurve = 'smooth' | 'straight' | 'stepline'

export type TemporalChartType = 'line' | 'area' | 'scatter'

// Settings the user can change in a chart preview, independent of the chart library.
export type ChartSettings = {
  curve?: ChartCurve
  stacked?: boolean
}
