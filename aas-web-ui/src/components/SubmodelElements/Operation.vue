<!--
SPDX-FileCopyrightText: 2024 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-container class="pa-0" :class="{ 'read-records-operation': hasTimespanInput }" fluid>
    <v-card v-if="localOperationObject" class="mt-4" color="elevatedCard">
      <!-- Operation with Variable(s) -->
      <v-list
        v-if="
          localOperationObject.inputVariables?.length > 0 ||
            localOperationObject.inoutputVariables?.length > 0 ||
            localOperationObject.outputVariables?.length > 0
        "
        class="bg-elevatedCard py-0"
        nav
      >
        <!-- List with the Variable Types -->
        <v-container v-for="variableType in variableTypes" :key="variableType.id" class="ma-0 pa-0" fluid>
          <template
            v-if="
              localOperationObject[variableType.type] &&
                localOperationObject[variableType.type].length > 0
            "
          >
            <!-- Title of the Variable Type -->
            <v-list-item class="px-1 pb-1 pt-0">
              <v-list-item-title class="text-title-small mt-2">{{
                variableType.name + ':'
              }}</v-list-item-title>
            </v-list-item>

            <!-- List with the Fields belonging to the Variable Type -->
            <v-card v-for="(variable, i) in localOperationObject[variableType.type]" :key="i" class="mb-3">
              <!-- Variable Description -->
              <DescriptionElement
                v-if="variable.value && variable.value.description"
                :description-array="variable.value.description"
                :description-title="'Description'"
                :small="true"
              />

              <v-divider v-if="variable.value && variable.value.description" class="mt-1" />
              <!-- Variable Value -->
              <!-- Value Representation depending on the ModelType -->
              <ReadRecordsRangePicker
                v-if="variableType.type === 'inputVariables' && isTimespanRange(variable.value) && variablesEditable"
                :disabled="!variablesEditable || loading"
                :end-value="timespanPickerTimestamp(variable.value.max)"
                :label="nameToDisplay(variable.value) || 'Timespan'"
                :start-value="timespanPickerTimestamp(variable.value.min)"
                @editing="updateTimespanDraftState(Number(i), variable.value, $event)"
                @update-range="updateOperationRange({ min: $event.start, max: $event.end }, variable.value, i)"
              />

              <div v-else-if="variableType.type === 'inputVariables' && isTimespanRange(variable.value)" class="pa-3" role="status">
                <div class="text-title-small mb-2">{{ nameToDisplay(variable.value) || 'Timespan' }}</div>

                <div v-if="timespanHasBounds(variable.value)">{{ variable.value.min }} → {{ variable.value.max }}</div>
                <div v-else class="text-medium-emphasis">No timespan selected.</div>
              </div>

              <Property
                v-else-if="variable.value.modelType === 'Property'"
                :is-editable="variablesEditable"
                :is-operation-variable="true"
                :property-object="variable.value"
                :variable-type="variableType.type"
                @update-value="updateOperationVariable($event, variable.value)"
              />

              <ReferenceElement
                v-else-if="variable.value.modelType === 'ReferenceElement'"
                :is-editable="variablesEditable"
                :is-operation-variable="true"
                :reference-element-object="variable.value"
                :variable-type="variableType.type"
                @update-value="
                  updateOperationVariable($event, variable.value)
                "
              />

              <SubmodelElementSummary v-else :element="variable.value" />
            </v-card>
          </template>
        </v-container>
      </v-list>
      <!-- Warning when Operation has no variable(s) -->
      <v-list v-else class="bg-elevatedCard pt-0" nav>
        <v-list-item>
          <v-list-item-title class="pt-2">
            <v-alert
              density="compact"
              text="Operation doesn't contain a Variable!"
              type="warning"
              variant="outlined"
            />
          </v-list-item-title>
        </v-list-item>
      </v-list>

      <v-divider />
      <!-- Action Buttons for the Operation -->
      <v-list v-if="invocationAvailable" class="bg-elevatedCard pa-0" nav>
        <v-list-item>
          <template #append>
            <v-switch
              v-model="invokeAsynchronously"
              class="mr-3"
              color="primary"
              density="compact"
              :disabled="loading"
              hide-details
              label="Run asynchronously"
              title="Run in the background and poll for the result"
            />
            <!-- Clear-Button -->
            <v-btn
              v-if="isEditable"
              class="mr-3 operation-clear"
              color="primary"
              :elevation="hasTimespanInput ? 0 : undefined"
              size="small"
              variant="outlined"
              @click="clearFields()"
            >clear</v-btn>
            <!-- Execute-Button -->
            <v-btn
              :class="hasTimespanInput ? 'operation-execute' : 'text-buttonText'"
              color="primary"
              :disabled="rangeIncomplete"
              :elevation="hasTimespanInput ? 0 : undefined"
              :loading="loading"
              size="small"
              :variant="hasTimespanInput ? 'flat' : 'elevated'"
              @click="executeOperation()"
            >execute</v-btn>
          </template>
        </v-list-item>
      </v-list>

      <v-alert
        v-else
        class="ma-3"
        density="compact"
        type="info"
        variant="tonal"
      >
        This nested Operation is owned by another Operation. Invoke the repository-backed owning
        Operation instead.
      </v-alert>
    </v-card>
  </v-container>
</template>

<script lang="ts" setup>
  import { isTimespanRange, timespanHasBounds } from '@/components/Plugins/Submodels/TimeSeries/timespan'
  import { useReferableUtils } from '@/composables/AAS/ReferableUtils'
  import { useRequestHandling } from '@/composables/RequestHandling'
  import { useNavigationStore } from '@/store/NavigationStore'
  import { type TimespanDraft, useOperationInputStore } from '@/store/OperationInputStore'
  import { serializeOperationLocator } from '@/utils/AAS/OperationTreeUtils'

  // Stores
  const navigationStore = useNavigationStore()
  const operationInputStore = useOperationInputStore()

  // Composables
  const { postRequest, getRequest, errorHandler } = useRequestHandling()
  const { nameToDisplay } = useReferableUtils()

  const props = defineProps({
    operationObject: {
      type: Object,
      default: () => ({}),
    },
    isEditable: {
      type: Boolean,
      default: true,
    },
    invocationAvailable: {
      type: Boolean,
      default: true,
    },
  })

  const localOperationObject = ref({} as any)
  const variableTypes = ref([
    { type: 'inputVariables', name: 'Input Variables', id: 0 },
    { type: 'inoutputVariables', name: 'In-/Output Variables', id: 1 },
    { type: 'outputVariables', name: 'Output Variables', id: 2 },
  ])
  const loading = ref(false)
  const invokeAsynchronously = ref(true)
  // Drafts of Operations without a repository path stay local to this view.
  const localTimespanDrafts = ref<Record<string, TimespanDraft>>({})
  const hasTimespanInput = computed(() => localOperationObject.value.inputVariables?.some((variable: any) => isTimespanRange(variable.value)))
  // Every Timespan argument needs complete, real bounds; one incomplete picker blocks execution.
  const rangeIncomplete = computed(() => (localOperationObject.value.inputVariables ?? []).some((variable: any, index: number) =>
    isTimespanRange(variable.value) && (timespanDraft(index)?.incomplete === true || !timespanHasBounds(variable.value))))
  const variablesEditable = computed(() => props.isEditable && props.invocationAvailable)
  let invocationController: AbortController | undefined
  let invocationGeneration = 0

  // Watchers
  watch(
    () => props.operationObject,
    () => {
      cancelInvocation()
      initOperation()
    },
    { deep: true },
  )

  onMounted(() => {
    initOperation()
  })

  onBeforeUnmount(() => {
    cancelInvocation()
  })

  // Function to initialize the Operation
  function initOperation (): void {
    // Create an independent local copy without the circular tree parent links.
    localOperationObject.value = JSON.parse(
      JSON.stringify(props.operationObject, (key, value) => key === 'parent' ? undefined : value),
    )

    // check if inputVariables, inoutputVariables or outputVariables exist (if not, create them as empty arrays)
    if (!localOperationObject.value.inputVariables) {
      localOperationObject.value.inputVariables = []
    }
    if (!localOperationObject.value.inoutputVariables) {
      localOperationObject.value.inoutputVariables = []
    }
    if (!localOperationObject.value.outputVariables) {
      localOperationObject.value.outputVariables = []
    }

    // Restore transient Timespan drafts made earlier this session (not persisted). The bounds and
    // their validity are restored together, so a refresh cannot re-enable an old executable range.
    for (const [i, variable] of localOperationObject.value.inputVariables.entries()) {
      if (!isTimespanRange(variable.value)) continue
      const draft = timespanDraft(i)
      if (draft) {
        variable.value.min = draft.min
        variable.value.max = draft.max
      }
    }
  }

  function timespanInputKey (index: number): string | undefined {
    const operationPath = props.operationObject?.path
    if (typeof operationPath !== 'string' || operationPath === '') return undefined
    return `${operationPath}#${serializeOperationLocator(['inputVariables', index, 'value'])}`
  }

  function timespanDraft (index: number): TimespanDraft | undefined {
    const key = timespanInputKey(index)
    return key ? operationInputStore.draftFor(key) : localTimespanDrafts.value[String(index)]
  }

  function saveTimespanDraft (index: number, draft: TimespanDraft): void {
    const key = timespanInputKey(index)
    if (key) operationInputStore.setDraft(key, draft)
    else localTimespanDrafts.value = { ...localTimespanDrafts.value, [String(index)]: draft }
  }

  function clearTimespanDraft (index: number): void {
    const key = timespanInputKey(index)
    if (key) operationInputStore.clearDraft(key)
    else {
      const { [String(index)]: _removed, ...rest } = localTimespanDrafts.value
      localTimespanDrafts.value = rest
    }
  }

  function updateTimespanDraftState (index: number, variable: any, incomplete: boolean): void {
    // An incomplete draft has no executable bounds; keep it with null bounds across refreshes.
    if (incomplete) saveTimespanDraft(index, { min: null, max: null, incomplete: true })
    else if (timespanDraft(index)?.incomplete) saveTimespanDraft(index, { min: variable.min ?? null, max: variable.max ?? null, incomplete: false })
  }

  function timespanPickerTimestamp (value: unknown): string {
    if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) return ''
    return new Date(value).toISOString()
  }

  function clearFields (): void {
    if (localOperationObject.value.inputVariables) {
      for (const [i, variable] of localOperationObject.value.inputVariables.entries()) {
        if (variable.value.modelType === 'Range') {
          variable.value.min = null
          variable.value.max = null
          if (isTimespanRange(variable.value)) clearTimespanDraft(i)
        } else {
          variable.value.value = null
        }
      }
    }

    if (localOperationObject.value.inoutputVariables) {
      for (const variable of localOperationObject.value.inoutputVariables) {
        variable.value.value = null
      }
    }

    if (localOperationObject.value.outputVariables) {
      for (const variable of localOperationObject.value.outputVariables) {
        variable.value.value = null
      }
    }
  }

  // Function to execute the Operation
  async function executeOperation (): Promise<void> {
    if (rangeIncomplete.value) {
      return
    }
    cancelInvocation()

    const generation = ++invocationGeneration
    const controller = new AbortController()
    invocationController = controller
    const operation = {
      path: localOperationObject.value.path,
      modelType: localOperationObject.value.modelType,
      idShort: localOperationObject.value.idShort,
      inputArguments: localOperationObject.value.inputVariables,
      inoutputArguments: localOperationObject.value.inoutputVariables,
      invokeAsynchronously: invokeAsynchronously.value,
    }
    const timeoutSeconds = 60
    const timeoutMilliseconds = timeoutSeconds * 1000
    const deadline = performance.now() + timeoutMilliseconds
    let timedOut = false
    const markTimedOut = () => {
      if (timedOut || !isCurrentInvocation(generation, controller)) {
        return
      }
      timedOut = true
      controller.abort()
    }
    const timeoutId = window.setTimeout(markTimedOut, timeoutMilliseconds)
    const content = {
      inputArguments: operation.inputArguments,
      inoutputArguments: operation.inoutputArguments,
      clientTimeoutDuration: `PT${timeoutSeconds}S`,
    }
    const body = JSON.stringify(content)
    const headers = new Headers()
    headers.set('Accept', 'application/json')
    headers.set('Content-Type', 'application/json')
    const context = `invoking ${operation.modelType} "${operation.idShort}"`

    loading.value = true

    try {
      if (!operation.invokeAsynchronously) {
        await invokeSynchronously(
          operation.path,
          body,
          headers,
          context,
          generation,
          controller,
          deadline,
          markTimedOut,
        )
        return
      }

      const invokeResponse = await postRequest(
        `${operation.path}/invoke-async`,
        body,
        headers,
        context,
        false,
        false,
        {
          signal: controller.signal,
          suppressStatuses: [404, 405, 501],
        },
      )

      if (
        expireInvocationIfDeadlineReached(deadline, controller, markTimedOut)
        || !isCurrentInvocation(generation, controller)
      ) {
        return
      }

      if (!invokeResponse.success) {
        if ([404, 405, 501].includes(invokeResponse.status)) {
          await invokeSynchronously(
            operation.path,
            body,
            headers,
            context,
            generation,
            controller,
            deadline,
            markTimedOut,
          )
        }
        return
      }

      if (invokeResponse.status !== 202) {
        errorHandler(`Expected HTTP 202 from the asynchronous invocation, received ${invokeResponse.status}.`, context)
        return
      }

      const location = invokeResponse.raw?.headers.get('Location')
      if (!location) {
        errorHandler('The asynchronous invocation response did not include a Location header.', context)
        return
      }

      let statusUrl: string
      try {
        statusUrl = resolveTrustedLocation(
          location,
          invokeResponse.raw?.url,
          `${operation.path}/invoke-async`,
        )
      } catch (error) {
        errorHandler(
          error instanceof Error ? error.message : 'The asynchronous invocation returned an invalid Location header.',
          context,
        )
        return
      }
      await pollOperationStatus(
        statusUrl,
        createRequestHeaders(),
        context,
        `${operation.modelType} "${operation.idShort}"`,
        generation,
        controller,
        deadline,
        markTimedOut,
      )
    } finally {
      window.clearTimeout(timeoutId)
      if (generation === invocationGeneration) {
        invocationController = undefined
        loading.value = false
        if (timedOut) {
          errorHandler(`Timeout exceeded (${timeoutSeconds}s)`, context)
        }
      }
    }
  }

  async function invokeSynchronously (
    operationPath: string,
    body: string,
    headers: Headers,
    context: string,
    generation: number,
    controller: AbortController,
    deadline: number,
    markTimedOut: () => void,
  ): Promise<void> {
    const response = await postRequest(
      `${operationPath}/invoke`,
      body,
      headers,
      context,
      false,
      false,
      { signal: controller.signal },
    )

    if (
      !expireInvocationIfDeadlineReached(deadline, controller, markTimedOut)
      && isCurrentInvocation(generation, controller)
      && response.success
    ) {
      handleOperationResult(response.data, context)
    }
  }

  async function pollOperationStatus (
    statusUrl: string,
    headers: Headers,
    context: string,
    operationLabel: string,
    generation: number,
    controller: AbortController,
    deadline: number,
    markTimedOut: () => void,
  ): Promise<void> {
    let pollingDelay = 0

    while (isCurrentInvocation(generation, controller)) {
      const remainingTime = deadline - performance.now()
      if (expireInvocationIfDeadlineReached(deadline, controller, markTimedOut)) {
        return
      }

      if (pollingDelay > 0) {
        await waitForNextPoll(Math.min(pollingDelay, remainingTime), controller.signal)
        if (
          expireInvocationIfDeadlineReached(deadline, controller, markTimedOut)
          || !isCurrentInvocation(generation, controller)
        ) {
          return
        }
      }

      const response = await getRequest(
        statusUrl,
        `requesting operation status for ${operationLabel}`,
        false,
        headers,
        { signal: controller.signal, acceptRedirect: true },
      )

      if (
        expireInvocationIfDeadlineReached(deadline, controller, markTimedOut)
        || !isCurrentInvocation(generation, controller)
      ) {
        return
      }

      // V3.2 signals completion with 302 to operation-results/{handleId}, whose target is hidden in manual redirect mode.
      if (response.redirected) {
        await fetchOperationResult(
          statusUrl,
          headers,
          context,
          operationLabel,
          generation,
          controller,
          deadline,
          markTimedOut,
        )
        return
      }

      if (!response.success) {
        return
      }

      const result = response.data
      if (!result || typeof result !== 'object') {
        errorHandler('The operation status response did not contain an OperationResult.', context)
        return
      }

      if (result.success === false) {
        errorHandler(result.messages ?? result, context)
        return
      }

      if (result.executionState === 'Initiated' || result.executionState === 'Running') {
        pollingDelay = pollingDelay === 0 ? 100 : Math.min(pollingDelay * 2, 5000)
        continue
      }

      handleOperationResult(result, context)
      return
    }
  }

  async function fetchOperationResult (
    statusUrl: string,
    headers: Headers,
    context: string,
    operationLabel: string,
    generation: number,
    controller: AbortController,
    deadline: number,
    markTimedOut: () => void,
  ): Promise<void> {
    const resultUrl = resolveOperationResultUrl(statusUrl)
    if (!resultUrl) {
      errorHandler('The operation status redirected to a result location that cannot be verified.', context)
      return
    }

    const response = await getRequest(
      resultUrl,
      `requesting operation result for ${operationLabel}`,
      false,
      headers,
      { signal: controller.signal },
    )

    if (
      !expireInvocationIfDeadlineReached(deadline, controller, markTimedOut)
      && isCurrentInvocation(generation, controller)
      && response.success
    ) {
      handleOperationResult(response.data, context)
    }
  }

  function handleOperationResult (result: any, context: string): void {
    if (!result || typeof result !== 'object') {
      errorHandler('The server did not return an OperationResult.', context)
      return
    }

    if (
      (result.executionState !== undefined && result.executionState !== 'Completed')
      || result.success === false
    ) {
      const state = result.executionState ?? 'unknown'
      errorHandler(result.messages ?? `Operation finished with execution state "${state}".`, context)
      return
    }

    if (result.inoutputArguments) {
      localOperationObject.value.inoutputVariables = result.inoutputArguments
    }
    if (result.outputArguments) {
      localOperationObject.value.outputVariables = result.outputArguments
    }

    navigationStore.dispatchSnackbar({
      status: true,
      timeout: 4000,
      color: 'success',
      btnColor: 'buttonText',
      text: 'Operation executed successfully.',
    })
    refreshWebUi()
  }

  function resolveTrustedLocation (location: string, responseUrl: string | undefined, requestUrl: string): string {
    const baseUrl = responseUrl || new URL(requestUrl, window.location.href).href
    const trustedOrigin = new URL(baseUrl).origin
    const resolvedLocation = new URL(location, baseUrl)
    if (!['http:', 'https:'].includes(resolvedLocation.protocol)) {
      throw new Error('The asynchronous invocation returned a Location with an unsupported protocol.')
    }
    if (resolvedLocation.origin !== trustedOrigin) {
      throw new Error('The asynchronous invocation returned a Location on a different origin.')
    }
    return resolvedLocation.href
  }

  // The result shares the handleId of the already trusted status URL.
  function resolveOperationResultUrl (statusUrl: string): string | undefined {
    const url = new URL(statusUrl)
    const segments = url.pathname.split('/')
    // Match the resource segment before the handleId, which may itself be named operation-status.
    const statusIndex = segments.length - 2
    if (statusIndex < 0 || segments[statusIndex] !== 'operation-status' || !segments.at(-1)) {
      return undefined
    }
    segments[statusIndex] = 'operation-results'
    url.pathname = segments.join('/')
    return url.href
  }

  function createRequestHeaders (): Headers {
    return new Headers({ Accept: 'application/json' })
  }

  function expireInvocationIfDeadlineReached (
    deadline: number,
    controller: AbortController,
    markTimedOut: () => void,
  ): boolean {
    if (performance.now() < deadline) {
      return false
    }
    markTimedOut()
    return controller.signal.aborted
  }

  function waitForNextPoll (delay: number, signal: AbortSignal): Promise<void> {
    return new Promise(resolve => {
      const finish = () => {
        window.clearTimeout(timeoutId)
        signal.removeEventListener('abort', finish)
        resolve()
      }
      const timeoutId = window.setTimeout(finish, delay)
      signal.addEventListener('abort', finish, { once: true })
    })
  }

  function isCurrentInvocation (generation: number, controller: AbortController): boolean {
    return generation === invocationGeneration && !controller.signal.aborted
  }

  function cancelInvocation (): void {
    invocationGeneration++
    invocationController?.abort()
    invocationController = undefined
    loading.value = false
  }

  function updateOperationRange (bounds: { min: string, max: string }, variable: any, index: number | string): void {
    variable.min = bounds.min
    variable.max = bounds.max
    // Keep the chosen range for this session so the read-only Timespan detail view reflects it.
    // Operation input parameters are transient controls and are intentionally not persisted.
    saveTimespanDraft(Number(index), { min: bounds.min, max: bounds.max, incomplete: false })
  }

  function updateOperationVariable (e: any, variable: any): void {
    // console.log('updateOperationVariable: ', 'new Value: ', e, ' Variable: ', variable);
    variable.value = variable.valueType === 'xs:boolean' && typeof e === 'boolean' ? e.toString() : e
  }

  function refreshWebUi (): void {
    if (localOperationObject.value.qualifiers) {
      const refreshQualifier = localOperationObject.value.qualifiers.find(
        (qualifier: any) => qualifier.type === 'refreshWebUi',
      )
      if (refreshQualifier && refreshQualifier.value === 'true') {
        navigationStore.dispatchTriggerAASListReload()
        navigationStore.dispatchTriggerTreeviewReload()
      }
    }
  }
</script>

<style scoped>
.read-records-operation :deep(.operation-clear),
.read-records-operation :deep(.operation-execute) {
  height: 32px;
  padding: 0 14px;
  border-radius: 4px;
  box-shadow: none;
  font-size: 14px;
  font-weight: 500;
  letter-spacing: normal;
}
.read-records-operation :deep(.operation-clear) {
  background: rgb(var(--v-theme-surface));
}
</style>
