<template>
  <v-container class="pa-0" fluid>
    <!-- Header -->
    <v-card class="mb-4">
      <v-card-title>
        <div class="text-body-large">
          {{ nameToDisplay(submodelElementData, 'en', 'Time Series Data') }}
        </div>
      </v-card-title>

      <v-card-text v-if="descriptionToDisplay(submodelElementData)" class="pt-0">
        {{ descriptionToDisplay(submodelElementData) }}
      </v-card-text>
    </v-card>
    <!-- Data Preview Config -->
    <v-card class="mb-4">
      <!-- Title -->
      <v-list class="py-0" nav>
        <v-list-item class="pb-0">
          <template #title>
            <div class="text-title-small">{{ 'Preview Configuration: ' }}</div>
          </template>
        </v-list-item>
      </v-list>
      <!-- Preview Config -->
      <v-card-text class="pt-1">
        <!-- Segment Selection -->
        <v-select
          v-model="selectedSegment"
          clearable
          density="compact"
          item-title="idShort"
          item-value="idShort"
          :items="segments"
          label="Segment"
          return-object
          variant="outlined"
          @update:model-value="emitSegment"
        />
        <!-- Record Selection -->
        <v-row>
          <v-col cols="12" md="6">
            <v-select
              v-model="timeVariable"
              clearable
              density="compact"
              item-title="idShort"
              item-value="idShort"
              :items="records"
              label="time-value"
              return-object
              variant="outlined"
              @update:model-value="emitTimeValue"
            />
          </v-col>

          <v-col cols="12" md="6">
            <v-select
              v-model="yVariables"
              clearable
              density="compact"
              item-title="idShort"
              item-value="idShort"
              :items="records"
              label="y-value(s)"
              multiple
              return-object
              variant="outlined"
              @update:model-value="emitYValue"
            />
          </v-col>
        </v-row>
        <!-- API Token -->
        <v-text-field
          v-if="segmentType == 'LinkedSegment' && showTokenInput"
          v-model="apiToken"
          clearable
          density="compact"
          hide-details
          label="API Token"
          variant="outlined"
        />

        <div class="d-flex justify-end mt-2">
          <v-btn-group border density="compact">
            <TimeRangeSelector v-model="timeRangeSelection" />
            <AutoRefreshSelector v-model="autoRefreshSelection" />
          </v-btn-group>
        </div>
      </v-card-text>

      <v-divider />

      <v-list class="pr-2 pt-0" nav>
        <v-list-item>
          <template #append>
            <v-btn
              v-if="segmentType == 'LinkedSegment'"
              class="text-buttonText"
              color="primary"
              :disabled="Boolean(timeRangeError)"
              :loading="isFetching"
              size="small"
              @click="fetchLinkedData()"
            >Fetch Data</v-btn>

            <v-btn
              v-if="segmentType == 'InternalSegment'"
              class="text-buttonText"
              color="primary"
              :disabled="Boolean(timeRangeError)"
              :loading="isFetching"
              size="small"
              @click="fetchInternalData()"
            >Fetch Data</v-btn>

            <v-btn
              v-if="segmentType == 'ExternalSegment'"
              class="text-buttonText"
              color="primary"
              :disabled="Boolean(timeRangeError)"
              :loading="isFetching"
              size="small"
              @click="fetchExternalData()"
            >Fetch Data</v-btn>
          </template>
        </v-list-item>
      </v-list>
    </v-card>
    <!-- Data Preview Chart -->
    <v-card>
      <!-- Title -->
      <v-list class="py-0" nav>
        <v-list-item>
          <template #title>
            <div class="text-title-small">{{ 'Preview Chart: ' }}</div>
          </template>
        </v-list-item>
      </v-list>

      <v-card-text class="pt-1">
        <!-- Chart Type Selection -->
        <v-select
          v-model="selectedChartType"
          clearable
          density="compact"
          item-title="name"
          item-value="name"
          :items="chartTypes"
          label="Chart Type"
          return-object
          variant="outlined"
          @update:model-value="clearChartOptions"
        />

        <v-empty-state
          v-if="hasFetched && !hasTimeSeriesValues"
          icon="mdi-chart-line-variant"
          text="Choose another time range or fetch the data again."
          title="No data in the selected time range"
        />
        <!-- Chart Preview -->
        <LineChart
          v-if="selectedChartType && selectedChartType.id == 1 && hasTimeSeriesValues"
          :chart-data="timeSeriesValues"
          :chart-options-external="chartOptions"
          :time-range="resolvedTimeRange"
          :time-variable="timeVariable"
          :viewport-reset-key="viewportResetKey"
          :y-variables="yVariables"
          @chart-options="getChartOptions"
        />

        <AreaChart
          v-if="selectedChartType && selectedChartType.id == 2 && hasTimeSeriesValues"
          :chart-data="timeSeriesValues"
          :chart-options-external="chartOptions"
          :time-range="resolvedTimeRange"
          :time-variable="timeVariable"
          :viewport-reset-key="viewportResetKey"
          :y-variables="yVariables"
          @chart-options="getChartOptions"
        />

        <ScatterChart
          v-if="selectedChartType && selectedChartType.id == 3 && hasTimeSeriesValues"
          :chart-data="timeSeriesValues"
          :chart-options-external="chartOptions"
          :time-range="resolvedTimeRange"
          :time-variable="timeVariable"
          :viewport-reset-key="viewportResetKey"
          :y-variables="yVariables"
          @chart-options="getChartOptions"
        />

        <Histogram
          v-if="selectedChartType && selectedChartType.id == 4 && hasTimeSeriesValues"
          :chart-data="timeSeriesValues"
          :chart-options-external="chartOptions"
          :time-variable="timeVariable"
          :y-variables="yVariables"
          @chart-options="getChartOptions"
        />

        <Gauge
          v-if="selectedChartType && selectedChartType.id == 5 && hasTimeSeriesValues"
          :chart-data="timeSeriesValues"
          :chart-options-external="chartOptions"
          :time-variable="timeVariable"
          :y-variables="yVariables"
          @chart-options="getChartOptions"
        />

        <DisplayField
          v-if="selectedChartType && selectedChartType.id == 6 && hasTimeSeriesValues"
          :chart-data="timeSeriesValues"
          :y-variables="yVariables"
        />
      </v-card-text>
    </v-card>
  </v-container>
</template>

<script lang="ts" setup>
  import {
    autoRefreshIntervalMs,
    type AutoRefreshSelection,
    cloneAutoRefreshSelection,
    DEFAULT_AUTO_REFRESH,
    validateAutoRefreshSelection,
  } from '@/components/Plugins/Submodels/TimeSeries/autoRefresh'
  import { findExternalSegmentData } from '@/components/Plugins/Submodels/TimeSeries/externalSegment'
  import { readRecordsOperationPath } from '@/components/Plugins/Submodels/TimeSeries/readRecords'
  import {
    cloneTimeRangeSelection,
    DEFAULT_TIME_RANGE,
    filterTimeSeriesData,
    findLatestTimestamp,
    interpolateFluxTimeRange,
    type ResolvedTimeRange,
    resolveTimeRange,
    type TimeRangeSelection,
    validateTimeRangeSelection,
  } from '@/components/Plugins/Submodels/TimeSeries/timeRange'
  import { useConceptDescriptionHandling } from '@/composables/AAS/ConceptDescriptionHandling'
  import { useReferableUtils } from '@/composables/AAS/ReferableUtils'
  import { useSMEFile } from '@/composables/AAS/SubmodelElements/File'
  import { useReadRecordsClient } from '@/composables/Client/ReadRecordsClient'
  import { useRequestHandling } from '@/composables/RequestHandling'
  import { useEnvStore } from '@/store/EnvironmentStore'
  import { useNavigationStore } from '@/store/NavigationStore'

  defineOptions({
    name: 'TimeSeriesData',
    semanticId: 'https://admin-shell.io/idta/TimeSeries/1/1',
  })

  const props = withDefaults(
    defineProps<{
      submodelElementData: any // TODO: Convert SubmodelElementData to SubmodelElement Type of AAS Core Works
      configData?: any
      loadTrigger?: any
    }>(),
    {
      configData: null,
      loadTrigger: null,
    },
  )

  const emit = defineEmits<{
    'timeVal': [value: any]
    'YVal': [value: any]
    'segment': [value: any]
    'chartOptions': [value: any]
    'new-options': [value: any]
  }>()

  // Stores
  const envStore = useEnvStore()
  const navigationStore = useNavigationStore()

  // Composables
  const { fetchCds } = useConceptDescriptionHandling()
  const { valueUrl } = useSMEFile()
  const { checkIdShort, descriptionToDisplay, nameToDisplay } = useReferableUtils()
  const { getRequest, postRequest } = useRequestHandling()
  const { fetchRecords } = useReadRecordsClient()

  const timeSeriesData = ref({} as any) // Object to store the data of the time series smt
  const segments = ref([] as Array<any>) // Array to store the segments of the time series smt
  const selectedSegment = ref(null as any) // Object to store the selected segment of the time series smt
  const records = ref([] as Array<any>) // Array to store the records of the time series smt
  const timeVariable = ref(null as any) // Object to store the selected time variable of the time series smt
  const yVariables = ref([] as Array<any>) // Array to store the selected y variables of the time series smt
  const yVariableTemplate = ref('{{y-value}}') // String that is used to inject y-variable in linkedSeg Query
  const apiToken = ref('') // API Token for the Time Series Database
  const showTokenInput = ref(true) // Boolean to show the API Token Input
  const timeSeriesValues = ref([] as Array<any>) // Array to store the values of the time series smt
  const chartTypes = ref<Array<{ id: number, name: string }>>([
    { id: 1, name: 'Line Chart' },
    { id: 2, name: 'Area Chart' },
    { id: 3, name: 'Scatter Chart' },
    { id: 4, name: 'Histogram' },
    { id: 5, name: 'Gauge' },
    { id: 6, name: 'Display Field' },
  ]) // Array to store the chart types
  const selectedChartType = ref(null as any) // Object to store the selected chart type
  const chartOptions = ref({} as any) // Object to store the chart options
  const timeRangeSelection = ref<TimeRangeSelection>(cloneTimeRangeSelection(DEFAULT_TIME_RANGE))
  const autoRefreshSelection = ref<AutoRefreshSelection>(cloneAutoRefreshSelection(DEFAULT_AUTO_REFRESH))
  const committedTimeRangeSelection = ref<TimeRangeSelection>(cloneTimeRangeSelection(DEFAULT_TIME_RANGE))
  const resolvedTimeRange = ref<ResolvedTimeRange | null>(null)
  const hasFetched = ref(false)
  const isFetching = ref(false)
  let autoRefreshTimer: ReturnType<typeof setInterval> | null = null
  let activeRequestId = 0

  // Computed properties
  const segmentType = computed(() => {
    if (!selectedSegment.value) {
      return null
    }

    // create an array of semanticIds from the selected Segment (selectedSegment.value.semanticId.keys)
    const semanticIds = new Set(selectedSegment.value.semanticId.keys.map((semanticId: any) => semanticId.value))

    // check if the semanticIds contain the semanticId for InternalSegment
    if (semanticIds.has('https://admin-shell.io/idta/TimeSeries/Segments/InternalSegment/1/1')) {
      return 'InternalSegment'
    }

    // check if the semanticIds contain the semanticId for LinkedSegment
    if (semanticIds.has('https://admin-shell.io/idta/TimeSeries/Segments/LinkedSegment/1/1')) {
      return 'LinkedSegment'
    }

    // check if the semanticIds contain the semanticId for ExternalSegment
    if (semanticIds.has('https://admin-shell.io/idta/TimeSeries/Segments/ExternalSegment/1/1')) {
      return 'ExternalSegment'
    }

    // return null if no Segment Type was found
    return null
  })

  const timeRangeError = computed(() => validateTimeRangeSelection(timeRangeSelection.value))
  const autoRefreshError = computed(() => validateAutoRefreshSelection(autoRefreshSelection.value))
  const hasTimeSeriesValues = computed(() => timeSeriesValues.value.some(dataset => dataset.length > 0))
  const viewportResetKey = computed(() => JSON.stringify(committedTimeRangeSelection.value))
  const canFetch = computed(() => [
    selectedSegment.value,
    timeVariable.value,
    yVariables.value.length > 0,
    !timeRangeError.value,
  ].every(Boolean))

  watch(
    () => props.loadTrigger,
    () => {
      initComponent()
    },
    { immediate: true },
  )

  watch(
    autoRefreshSelection,
    value => {
      configureAutoRefresh()
      emit('new-options', { autoRefresh: cloneAutoRefreshSelection(value) })
    },
    { deep: true },
  )

  watch(canFetch, configureAutoRefresh)

  watch([selectedSegment, timeVariable, yVariables], () => {
    invalidatePendingRequest()
  }, { flush: 'sync' })

  watch(timeRangeSelection, invalidatePendingRequest, { deep: true, flush: 'sync' })

  onMounted(() => {
    initComponent()
  })

  onUnmounted(() => {
    clearAutoRefreshTimer()
    invalidatePendingRequest()
  })

  function initComponent (): void {
    initializeTimeSeriesData()
    initializeTimeRange()
    initializeAutoRefresh()
    const influxDBToken = envStore.getEnvInfluxdbToken
    if (influxDBToken && influxDBToken !== '') {
      apiToken.value = influxDBToken
      showTokenInput.value = false
    }
  }

  function initializeAutoRefresh (): void {
    const configuredAutoRefresh = props.configData?.configObject?.autoRefresh
    if (!validateAutoRefreshSelection(configuredAutoRefresh)) {
      autoRefreshSelection.value = cloneAutoRefreshSelection(configuredAutoRefresh)
      return
    }

    autoRefreshSelection.value = cloneAutoRefreshSelection(DEFAULT_AUTO_REFRESH)
  }

  function initializeTimeRange (): void {
    const configuredTimeRange = props.configData?.configObject?.timeRange
    if (configuredTimeRange && !validateTimeRangeSelection(configuredTimeRange)) {
      timeRangeSelection.value = cloneTimeRangeSelection(configuredTimeRange)
      return
    }

    const legacyRange = Number(props.configData?.configObject?.chartOptions?.xaxis?.range)
    if (Number.isFinite(legacyRange) && legacyRange > 0) {
      timeRangeSelection.value = {
        mode: 'relative',
        value: legacyRange,
        unit: 'milliseconds',
      }
    }
  }

  function initializeTimeSeriesData (): void {
    if (Object.keys(props.submodelElementData).length === 0) {
      timeSeriesData.value = {}
      return
    }

    timeSeriesData.value = { ...props.submodelElementData } // create local copy of the TimeSeriesData
    // get the collection for segments
    const segmentsSMC = timeSeriesData.value.submodelElements.find((smc: any) => checkIdShort(smc, 'Segments'))
    // create an array of segments
    segments.value = segmentsSMC.value
    // console.log('Segments: ', segments.value);
    // get the collection for metadata
    const metadataSMC = timeSeriesData.value.submodelElements.find((smc: any) => checkIdShort(smc, 'Metadata'))
    // get the collection for records
    const recordsSMC = metadataSMC.value.find((smc: any) => checkIdShort(smc, 'Record'))
    // create an array of records
    const recordsArray = recordsSMC.value
    // request the concept descriptions for the records (if they have semanticIds)
    // Create a list of promises
    const promises = recordsArray.map((record: any) => {
      return fetchCds(record).then((response: any) => {
        // add ConceptDescription to the record
        if (response) {
          record.conceptDescriptions = response
        }
        return record
      })
    })

    // Wait for all promises to resolve and then update the reactive records
    Promise.all(promises).then(updatedRecords => {
      // console.log('Updated Records: ', updatedRecords);
      records.value = updatedRecords
    })
  }

  function fetchInternalData (): void {
    if (!selectedSegment.value || !timeVariable.value || yVariables.value.length === 0) {
      return
    }

    getRecordValues(cloneTimeRangeSelection(timeRangeSelection.value))
  }

  function getRecordValues (selection: TimeRangeSelection): void {
    // console.log('Selected Segment: ', selectedSegment.value);
    // get the records submodel element collection
    const recordsSMC = selectedSegment.value.value.find((smc: any) => checkIdShort(smc, 'Records'))
    // save the records in an array
    const records = recordsSMC.value
    // console.log('Records: ', records, ' Time Variable: ', timeVariable.value, ' Y Variables: ', yVariables.value);
    const transformedArray = yVariables.value.map(yVar => {
      const isAvailable = records.every((item: any) => item.value.some((entry: any) => checkIdShort(entry, yVar.idShort)))
      if (!isAvailable) {
        navigationStore.dispatchSnackbar({
          status: true,
          timeout: 4000,
          color: 'warning',
          btnColor: 'buttonText',
          text: 'y-value ' + yVar.idShort + ' not available in InternalSegment Records!',
        })
        return []
      }

      // For each yVariable, go through each item in the original array
      return records.map((item: any) => {
        // Extract the time value
        const timeEntry = item.value.find((entry: any) => checkIdShort(entry, timeVariable.value.idShort))
        // display an alert if the timeVariable is not available the Records
        if (!timeEntry) {
          navigationStore.dispatchSnackbar({
            status: true,
            timeout: 4000,
            color: 'warning',
            btnColor: 'buttonText',
            text:
              'time-value '
              + timeVariable.value.idShort
              + ' not available in InternalSegment Records!',
          })
        }
        const time = timeEntry ? timeEntry.value : null

        // Extract the yVariable value
        const yVarEntry = item.value.find((entry: any) => checkIdShort(entry, yVar.idShort))
        const yVarValue = yVarEntry ? yVarEntry.value : null

        // Return an object with time and the yVariable value
        return { time, value: yVarValue }
      })
    })

    applyTimeRange(transformedArray, selection)
  }

  function fetchExternalData (): void {
    if (!selectedSegment.value || !timeVariable.value || yVariables.value.length === 0) {
      return
    }

    const selection = cloneTimeRangeSelection(timeRangeSelection.value)
    if (validateTimeRangeSelection(selection)) {
      return
    }

    const requestId = beginAsyncRequest()
    void getFileData(requestId, selection, timeVariable.value.idShort, [...yVariables.value])
  }

  async function getFileData (
    requestId: number,
    selection: TimeRangeSelection,
    timeVariableId: string,
    selectedYVariables: any[],
  ): Promise<void> {
    const dataFile = findExternalSegmentData(selectedSegment.value)
    // determine the path to the file
    let path = ''
    if (dataFile?.modelType === 'File') {
      path = valueUrl(dataFile).url
    }

    if (!path || path.trim() === '') {
      path = dataFile?.value || ''
      if (path.startsWith('/')) {
        path
          = props.submodelElementData.path
            + '/submodel-elements/Segments.'
            + selectedSegment.value.idShort
            + '.'
            + dataFile.idShort
            + '/attachment'
      }
    }

    if (!path || path.trim() === '') {
      navigationStore.dispatchSnackbar({
        status: true,
        timeout: 6000,
        color: 'warning',
        btnColor: 'buttonText',
        text: 'No File or Blob with a valid path available in the ExternalSegment.',
      })
      finishAsyncRequest(requestId)
      return
    }
    // console.log('Path: ', path);
    // get the file contents
    const context = 'retrieving File Contents'
    const disableMessage = false
    try {
      const response = await getRequest(path, context, disableMessage)
      if (!isCurrentRequest(requestId)) {
        return
      }

      if (response.success) {
        const contentType = response?.raw?.headers?.get('Content-Type') || ''
        const contentLength = response?.raw?.headers?.get('Content-Length')
        const isRedirected = Boolean(response?.raw?.redirected)

        if (contentType.includes('text/html')) {
          navigationStore.dispatchSnackbar({
            status: true,
            timeout: 6000,
            color: 'warning',
            btnColor: 'buttonText',
            text: 'Received HTML instead of CSV. Check whether this request is redirected to a login page.',
          })
          return
        }

        if (isRedirected && !contentType.includes('text/csv') && !contentType.includes('text/plain')) {
          navigationStore.dispatchSnackbar({
            status: true,
            timeout: 6000,
            color: 'warning',
            btnColor: 'buttonText',
            text: 'Request was redirected and did not return CSV/Text payload. Check auth for the final URL.',
          })
          return
        }

        if (contentLength === '0') {
          navigationStore.dispatchSnackbar({
            status: true,
            timeout: 6000,
            color: 'warning',
            btnColor: 'buttonText',
            text: 'Attachment endpoint returned empty response body (Content-Length: 0).',
          })
          applyTimeRange(selectedYVariables.map(() => []), selection)
          return
        }

        // console.log('File Contents: ', response.data);
        await convertPlainCSVtoArray(
          response.data,
          selection,
          timeVariableId,
          selectedYVariables,
          requestId,
        )
      }
    } finally {
      finishAsyncRequest(requestId)
    }
  }

  async function convertPlainCSVtoArray (
    csvData: any,
    selection: TimeRangeSelection = cloneTimeRangeSelection(timeRangeSelection.value),
    timeVariableId: string = timeVariable.value?.idShort,
    selectedYVariables: any[] = [...yVariables.value],
    requestId?: number,
  ): Promise<void> {
    let csvString = ''
    if (typeof csvData === 'string') {
      csvString = csvData
    } else if (csvData instanceof Blob) {
      csvString = await csvData.text()
    } else if (csvData !== null && csvData !== undefined) {
      csvString = String(csvData)
    }

    if (requestId !== undefined && !isCurrentRequest(requestId)) {
      return
    }

    if (!csvString || csvString.trim() === '') {
      navigationStore.dispatchSnackbar({
        status: true,
        timeout: 4000,
        color: 'warning',
        btnColor: 'buttonText',
        text: 'No CSV data available in ExternalSegment response!',
      })
      applyTimeRange(selectedYVariables.map(() => []), selection)
      return
    }

    const normalizedCsv = csvString.trim()

    if (/^<!doctype html|^<html/i.test(normalizedCsv)) {
      navigationStore.dispatchSnackbar({
        status: true,
        timeout: 6000,
        color: 'warning',
        btnColor: 'buttonText',
        text: 'Received HTML response instead of CSV. This usually indicates auth redirect or missing permissions.',
      })
      return
    }

    const { headers, data } = parseCSV(normalizedCsv)
    const timeIndex = headers.indexOf(timeVariableId)
    // handle the case where timeIndex is -1
    if (timeIndex === -1) {
      navigationStore.dispatchSnackbar({
        status: true,
        timeout: 4000,
        color: 'warning',
        btnColor: 'buttonText',
        text: 'time-value ' + timeVariableId + ' not available in ExternalSegment Data!',
      })
      return
    }
    const yIndexes = selectedYVariables.map(yVar => headers.indexOf(yVar.idShort))
    // display an alert if the yVariable is not available in the records (specify the yVariable name)
    for (const [index, yIndex] of yIndexes.entries()) {
      if (yIndex === -1) {
        navigationStore.dispatchSnackbar({
          status: true,
          timeout: 4000,
          color: 'warning',
          btnColor: 'buttonText',
          text: 'y-value ' + selectedYVariables[index].idShort + ' not available in ExternalSegment Data!',
        })
      }
    }
    const datasets = yIndexes.map(yIndex => yIndex === -1
      ? []
      : data.map((row: any) => ({
        time: row[timeIndex],
        value: Number(row[yIndex]),
      })))
    // console.log('Datasets: ', datasets);
    applyTimeRange(datasets, selection)
  }

  function parseCSV (csvString: string): { headers: Array<string>, data: Array<Array<string>> } {
    // Splitting by a regular expression to handle both \n and \r\n
    const lines = csvString.split(/\r?\n/)
    const headers = lines[0].split(',').map(header => header.trim()) // Trimming to remove any trailing \r
    // Filter out empty lines and then split each line into columns
    const data = lines
      .slice(1)
      .filter(Boolean)
      .map(line => line.split(','))
    // console.log('Headers: ', headers, ' Data: ', data);
    return { headers, data }
  }

  function fetchLinkedData (): void {
    // check if a segment is selected
    if (!selectedSegment.value || Object.keys(selectedSegment.value).length === 0) {
      console.warn('No Segment selected')
      return
    }
    const selection = cloneTimeRangeSelection(timeRangeSelection.value)
    const range = resolveSelectedTimeRange(new Date(), selection)
    if (!range) {
      return
    }

    const operationPath = readRecordsOperationPath(props.submodelElementData, selectedSegment.value)
    if (operationPath) {
      void fetchOperationRecords(operationPath, range, selection)
      return
    }

    // get the Endpoint from the selected Segment
    const endpoint = selectedSegment.value.value.find((smc: any) => checkIdShort(smc, 'Endpoint'))?.value
    // get the query from the selected Segment
    let query = selectedSegment.value.value.find((smc: any) => checkIdShort(smc, 'Query'))?.value
    if (!endpoint || !query) {
      navigationStore.dispatchSnackbar({
        status: true,
        timeout: 6000,
        color: 'warning',
        btnColor: 'buttonText',
        text: 'LinkedSegment requires both Endpoint and Query values.',
      })
      return
    }
    const selectedYVariables = [...yVariables.value]
    if (selectedYVariables.length > 0) query = query.replace(yVariableTemplate.value, selectedYVariables[0].idShort)
    query = interpolateFluxTimeRange(query, range)

    // console.log('Endpoint: ', endpoint, ' Query: ', query);
    // construct the headers for the request
    const requestHeaders = new Headers()
    requestHeaders.append('Authorization', 'Token ' + apiToken.value)
    requestHeaders.append('Accept', 'application/csv')
    requestHeaders.append('Content-Type', 'application/vnd.flux')
    // construct the request
    const path = endpoint
    const content = query
    const headers = requestHeaders
    const context = 'fetching data from Time Series Database'
    const disableMessage = false
    // send the request
    const requestId = beginAsyncRequest()
    void postRequest(path, content, headers, context, disableMessage, true)
      .then((response: any) => {
        if (isCurrentRequest(requestId) && response.success) {
          convertInfluxCSVtoArray(response.data, range, selection, selectedYVariables)
        }
      })
      .finally(() => finishAsyncRequest(requestId))
  }

  async function fetchOperationRecords (path: string, range: ResolvedTimeRange, selection: TimeRangeSelection): Promise<void> {
    const fields = yVariables.value.map((variable: any) => variable.idShort)
    if (fields.length === 0) {
      return
    }
    const requestId = beginAsyncRequest()
    try {
      const datasets = await fetchRecords(path, range, fields)
      if (isCurrentRequest(requestId) && datasets) {
        applyTimeRange(datasets, selection, { ...range, stopExclusive: true })
      }
    } catch (error) {
      if (isCurrentRequest(requestId)) {
        navigationStore.dispatchSnackbar({
          status: true, timeout: 6000, color: 'error', btnColor: 'buttonText',
          text: error instanceof Error ? error.message : 'Reading time-series records failed.',
        })
      }
    } finally {
      finishAsyncRequest(requestId)
    }
  }

  function convertInfluxCSVtoArray (
    csvData: any,
    range?: ResolvedTimeRange,
    selection: TimeRangeSelection = cloneTimeRangeSelection(timeRangeSelection.value),
    selectedYVariables: any[] = [...yVariables.value],
  ): void {
    const csvString = typeof csvData === 'string' ? csvData : String(csvData)
    const lines = csvString.trim().split('\n')
    const datasets: Record<string, Array<{ time: string, value: number }>> = {}
    let currentDataset: string[] = []
    let currentTable: string | null = null
    let headerLine = ''

    for (const line of lines) {
      const columns = line.split(',')

      if (columns[1] === 'result') {
        headerLine = line
        continue
      }

      if (!headerLine || columns.length < 3) {
        continue
      }

      const table = columns[2]
      if (currentTable === null) {
        currentTable = table
        currentDataset.push(line)
      } else if (table === currentTable) {
        currentDataset.push(line)
      } else {
        // finalize previous table
        const { key, series } = finalizeDataset(headerLine, currentDataset)
        if (key) {
          // merge if multiple series share the same key (e.g., same _field across tags)
          datasets[key] = (datasets[key] || []).concat(series)
        }
        // start next
        currentDataset = [line]
        currentTable = table
      }
    }

    if (currentDataset.length > 0) {
      const { key, series } = finalizeDataset(headerLine, currentDataset)
      if (key) datasets[key] = (datasets[key] || []).concat(series)
    }

    // Build the array of datasets in the order of selected yVariables
    const allKeys = Object.keys(datasets)

    // Find missing y-vars by exact match
    const missingYVars = selectedYVariables
      .filter((yVar: any) => !allKeys.includes(yVar.idShort))
      .map((yVar: any) => yVar.idShort)

    if (missingYVars.length > 0) {
      navigationStore.dispatchSnackbar({
        status: true,
        timeout: 4000,
        color: 'warning',
        btnColor: 'buttonText',
        text: `y-values "${missingYVars.join(', ')}" not available in LinkedSegment Data! Available keys: ${allKeys.join(', ')}`,
      })
    }

    // Order datasets by yVariables and drop the missing ones
    const newDatasets = selectedYVariables.map((yVar: any) => datasets[yVar.idShort] || [])

    applyTimeRange(newDatasets, selection, range)
  }

  function applyTimeRange (
    datasets: Array<Array<{ time: string, value: unknown }>>,
    selection: TimeRangeSelection = cloneTimeRangeSelection(timeRangeSelection.value),
    range?: ResolvedTimeRange,
  ): void {
    const relativeAnchor = findLatestTimestamp(datasets) || new Date()
    const resolvedRange = range || resolveSelectedTimeRange(relativeAnchor, selection)
    if (!resolvedRange) {
      return
    }

    committedTimeRangeSelection.value = cloneTimeRangeSelection(selection)
    resolvedTimeRange.value = resolvedRange
    timeSeriesValues.value = filterTimeSeriesData(datasets, resolvedRange)
    hasFetched.value = true
    emit('new-options', {
      timeRange: cloneTimeRangeSelection(selection),
    })
  }

  function resolveSelectedTimeRange (
    relativeStop: Date,
    selection: TimeRangeSelection = timeRangeSelection.value,
  ): ResolvedTimeRange | null {
    try {
      return resolveTimeRange(selection, relativeStop)
    } catch (error) {
      navigationStore.dispatchSnackbar({
        status: true,
        timeout: 6000,
        color: 'warning',
        btnColor: 'buttonText',
        text: error instanceof Error ? error.message : 'Invalid time range.',
      })
      return null
    }
  }

  function configureAutoRefresh (): void {
    clearAutoRefreshTimer()
    if (
      !autoRefreshSelection.value.enabled
      || autoRefreshError.value
      || !canFetch.value
    ) {
      return
    }

    autoRefreshTimer = setInterval(() => {
      if (!isFetching.value) {
        fetchSelectedData()
      }
    }, autoRefreshIntervalMs(autoRefreshSelection.value))
  }

  function clearAutoRefreshTimer (): void {
    if (autoRefreshTimer) {
      clearInterval(autoRefreshTimer)
      autoRefreshTimer = null
    }
  }

  function fetchSelectedData (): void {
    switch (segmentType.value) {
      case 'ExternalSegment': {
        fetchExternalData()
        break
      }
      case 'InternalSegment': {
        fetchInternalData()
        break
      }
      case 'LinkedSegment': {
        fetchLinkedData()
        break
      }
    }
  }

  function beginAsyncRequest (): number {
    activeRequestId += 1
    isFetching.value = true
    return activeRequestId
  }

  function finishAsyncRequest (requestId: number): void {
    if (isCurrentRequest(requestId)) {
      isFetching.value = false
    }
  }

  function invalidatePendingRequest (): void {
    activeRequestId += 1
    isFetching.value = false
  }

  function isCurrentRequest (requestId: number): boolean {
    return requestId === activeRequestId
  }

  function finalizeDataset (
    headerLine: string,
    datasetLines: string[],
  ): { key: string | null, series: Array<{ time: string, value: number }> } {
    // Parse header indices - trim headers to handle \r\n line endings
    const headers = headerLine.split(',').map(h => h.trim())
    const idxTime = headers.indexOf('_time')
    const idxValue = headers.indexOf('_value')
    const idxField = headers.indexOf('_field')
    const idxTopic = headers.indexOf('topic')

    if (idxTime === -1 || idxValue === -1) {
      return { key: null, series: [] }
    }

    // Explicitly check for empty datasetLines
    if (!datasetLines || datasetLines.length === 0) {
      return { key: null, series: [] }
    }
    // First data row to discover labels for this table
    const first = datasetLines[0]?.split(',').map(col => col.trim()) ?? []
    const rawField = idxField === -1 ? '' : (first[idxField] ?? '').trim()
    const topic = idxTopic === -1 ? '' : (first[idxTopic] ?? '').trim()
    // - If _field = "value": use topic (extract last part after '/')
    // - Otherwise: use _field name directly
    let key: string | null = null
    if (rawField === 'value' && topic && topic.trim() !== '') {
      const topicParts = topic.split('/')
      key = topicParts.at(-1) ?? null // Get last part (e.g., "AirQuality", "Temperature")
    } else if (rawField && rawField.trim() !== '') {
      key = rawField
    } else {
      key = null
    }

    // Build series
    const series = datasetLines.map((line: string) => {
      const cols = line.split(',')
      return { time: cols[idxTime], value: Number.parseFloat(cols[idxValue]) }
    })

    return { key, series }
  }

  function getChartOptions (options: any): void {
    // console.log('Chart Options: ', options);
    chartOptions.value = options
    const chartOptionsObject = {
      chartOptions: options,
    }
    // Emit the new chart options to the Edit Element Dialog
    emit('new-options', chartOptionsObject)
  }

  function clearChartOptions (event: any): void {
    chartOptions.value = {}
    const chartType = {
      chartType: event,
    }
    // Emit the new chart type to the Edit Element Dialog
    emit('new-options', chartType)
  }

  function emitSegment (event: any): void {
    const segmentObject = {
      segment: event,
    }
    // Emit the new segment to the Edit Element Dialog
    emit('new-options', segmentObject)
  }

  function emitTimeValue (event: any): void {
    const timeValObject = {
      timeVal: event,
    }
    // Emit the new time value to the Edit Element Dialog
    emit('new-options', timeValObject)
  }

  function emitYValue (event: any): void {
    const yValObject = {
      yvals: event,
    }
    // Emit the new y values to the Edit Element Dialog
    emit('new-options', yValObject)
  }
</script>
