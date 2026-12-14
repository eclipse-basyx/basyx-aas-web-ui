// SPDX-FileCopyrightText: 2024 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

export function prepareSeriesValues (chartData: any, yVariables: any) {
  const newSeries = chartData.map((series: any, index: number) => {
    const chartValues = series.map((element: any) => ({
      x: new Date(element.time),
      y: Number(element.value).toFixed(2),
    }))
    let name = 'Value ' + Number(index + 1)
    // check if the yVariable exists
    if (yVariables.length > index // check if the yVariable has an idShort
      && yVariables[index] && yVariables[index].idShort) {
      name = yVariables[index].idShort
    }
    return {
      name,
      data: chartValues,
    }
  })
  return newSeries
}

export function prepareHistogramData (chartData: any, numberOfCategories: any) {
  const bins = Number(numberOfCategories)
  // Flatten the array and sort values
  const allValues = chartData.flat().map((item: any) => Number(item.value))
  allValues.sort((a: any, b: any) => a - b)

  // Determine range and interval
  const minValue = allValues[0]
  const maxValue = allValues.at(-1)
  const range = maxValue - minValue
  const interval = range / bins

  // Create bins for histogram for each series
  const histograms = chartData.map((series: any) => {
    const histogram: number[] = Array.from({ length: bins }, () => 0)
    for (const item of series) {
      const value = Number(item.value)
      const index = Math.min(Math.floor((value - minValue) / interval), bins - 1)
      histogram[index]++
    }
    return histogram
  })

  // Prepare categories array
  const categories: string[] = Array.from({ length: bins }, () => '')
  for (let i = 0; i < bins; i++) {
    const rangeStart = minValue + i * interval
    const rangeEnd = rangeStart + interval
    categories[i] = `${rangeStart.toFixed(2)} - ${rangeEnd.toFixed(2)}`
  }

  return { histograms, categories }
}
