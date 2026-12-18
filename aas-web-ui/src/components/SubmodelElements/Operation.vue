<!--
SPDX-FileCopyrightText: 2024 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-container class="pa-0" fluid>
    <v-card v-if="localOperationObject" class="mt-4" color="elevatedCard">
      <!-- Warning when Operation has no variable(s) -->
      <v-list
        v-if="!variableTypes.some(group => localOperationObject[group.type]?.length)"
        class="bg-elevatedCard pt-0"
        nav
      >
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

      <template v-for="variableType in variableTypes" :key="variableType.type">
        <template v-if="variableType.type === actionsBefore">
          <!-- Action Buttons for the Operation -->
          <v-card-actions v-if="invocationAvailable" class="flex-wrap justify-end ga-2 pa-2">
            <v-switch
              v-model="invokeAsynchronously"
              class="flex-grow-0"
              color="primary"
              density="compact"
              :disabled="loading"
              hide-details
              label="Run asynchronously"
              title="Run in the background and poll for the result"
            />

            <div class="d-flex ga-2">
              <v-btn
                v-if="isEditable"
                border
                color="surface-light"
                rounded="lg"
                size="small"
                variant="flat"
                @click="clearFields()"
              >Clear</v-btn>

              <v-btn
                class="text-buttonText"
                :color="actionColor"
                :disabled="rangeIncomplete"
                :loading="loading"
                rounded="lg"
                size="small"
                variant="flat"
                @click="executeOperation()"
              >Execute</v-btn>
            </div>
          </v-card-actions>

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

          <v-divider v-if="localOperationObject[variableType.type]?.length || localOperationObject.outputVariables?.length" />

          <OperationResultNotice
            v-if="lastInvocation && (lastInvocation.result.outputArguments?.length || lastInvocation.result.inoutputArguments?.length)"
            class="px-3 py-2"
            :completed-at="lastInvocation.completedAt"
          />
        </template>

        <v-list v-if="localOperationObject[variableType.type]?.length" class="bg-elevatedCard py-0" nav>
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
            <DateTimeRangePicker
              v-if="variableType.type === 'inputVariables' && isDateTimeRange(variable.value) && variablesEditable"
              :key="rangePickerKey(Number(i))"
              :disabled="loading"
              :end-value="typeof variable.value.max === 'string' ? variable.value.max : ''"
              :label="nameToDisplay(variable.value) || (isTimespanRange(variable.value) ? 'Timespan' : 'Date range')"
              :saved-draft="rangeDraft(Number(i))"
              :start-value="typeof variable.value.min === 'string' ? variable.value.min : ''"
              :timespan="isTimespanRange(variable.value)"
              @draft-change="updateDateTimeRangeDraft(Number(i), $event)"
              @editing="updateDateTimeRangeDraftState(Number(i), variable.value, $event)"
              @update-range="updateOperationRange({ min: $event.start, max: $event.end }, variable.value, Number(i))"
            />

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

            <Range
              v-else-if="variable.value.modelType === 'Range' && variable.value.valueType === 'xs:dateTime'"
              :range-object="variable.value"
            />

            <OperationResultValue
              v-else-if="
                variableType.type !== 'inputVariables'
                  && hasReturnedArgument(variableType.type, i)
                  && isTableVariable(variable)
              "
              :element="variable.value"
              :operation-path="operationObject.path"
            />

            <SubmodelElementSummary v-else :element="variable.value" />
          </v-card>
        </v-list>
      </template>
    </v-card>
  </v-container>
</template>

<script lang="ts" setup>
  import type { PickerDraftEvent } from '@/components/SubmodelElements/DateTimeRange/DateTimeRangePicker.vue'
  import type { OperationResultArgument } from '@/types/OperationResult'
  import { useTheme } from 'vuetify'
  import { validDateTimeRange } from '@/components/SubmodelElements/DateTimeRange/dateTimeRange'
  import { isDateTimeRange, isTimespanRange, readablePrimaryColor } from '@/components/SubmodelElements/DateTimeRange/timespan'
  import { useReferableUtils } from '@/composables/AAS/ReferableUtils'
  import { useRequestHandling } from '@/composables/RequestHandling'
  import { useNavigationStore } from '@/store/NavigationStore'
  import { type DateTimeRangeDraft, useOperationInputStore } from '@/store/OperationInputStore'
  import { useOperationResultStore } from '@/store/OperationResultStore'
  import { canonicalTreeElementJson, serializeOperationLocator } from '@/utils/AAS/OperationTreeUtils'

  // Stores
  const navigationStore = useNavigationStore()
  const operationInputStore = useOperationInputStore()
  const operationResultStore = useOperationResultStore()

  // Vuetify
  const theme = useTheme()
  const isDark = computed(() => Boolean(theme?.global?.current?.value?.dark))
  const actionColor = computed(() => hasDateTimeInput.value
    ? readablePrimaryColor(theme?.current?.value?.colors?.primary, isDark.value)
    : 'primary')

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
  const variableTypes = [
    { type: 'inputVariables', name: 'Input Variables' },
    { type: 'inoutputVariables', name: 'In-/Output Variables' },
    { type: 'outputVariables', name: 'Output Variables' },
  ]
  const loading = ref(false)
  const invokeAsynchronously = ref(true)
  // Drafts of Operations without a repository path stay local to this view.
  const clearGeneration = ref(0)
  const localDateTimeRangeDrafts = ref<Record<string, DateTimeRangeDraft>>({})
  const hasDateTimeInput = computed(() => localOperationObject.value.inputVariables?.some((variable: any) => isDateTimeRange(variable.value)))
  // Incomplete edits block invocation. Generic date-time ranges may be open-ended.
  const rangeIncomplete = computed(() => (localOperationObject.value.inputVariables ?? []).some((variable: any, index: number) =>
    isDateTimeRange(variable.value) && (rangeDraft(index)?.incomplete === true || !rangeValid(variable.value))))
  const variablesEditable = computed(() => props.isEditable && props.invocationAvailable)
  // In/out collections can also expand into tables. Keep editable scalar groups above the actions.
  const actionsBefore = computed(() => props.operationObject.inoutputVariables?.some((variable: OperationResultArgument) => isTableVariable(variable))
    ? 'inoutputVariables'
    : 'outputVariables')
  const lastInvocation = computed(() => operationResultStore.forOperation(props.operationObject.path, props.operationObject))
  let invocationController: AbortController | undefined
  let invocationGeneration = 0
  let invocationSessionGeneration = 0

  // Watchers
  watch(
    () => props.operationObject,
    () => {
      cancelInvocation()
      initOperation()
    },
    { deep: true },
  )

  watch(
    () => operationResultStore.sessionGeneration,
    () => {
      cancelInvocation()
      localDateTimeRangeDrafts.value = {}
      initOperation()
    },
    { flush: 'sync' },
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

    // Restore transient date-time drafts made earlier this session (not persisted). Each draft is
    // matched against the argument's definition fingerprint so reordered arguments cannot inherit
    // another argument's selection, while cleared and partial edits survive Auto Sync intact.
    for (const [i, variable] of localOperationObject.value.inputVariables.entries()) {
      if (!isDateTimeRange(variable.value)) continue
      const draft = rangeDraft(i)
      if (!draft || draft.editState) continue
      variable.value.min = draft.min
      variable.value.max = draft.max
    }
    const previous = operationResultStore.forOperation(props.operationObject.path, props.operationObject)
    if (previous) {
      applyResultArguments(previous.result)
    }
  }

  function isTableVariable (variable: OperationResultArgument): boolean {
    return ['SubmodelElementCollection', 'SubmodelElementList'].includes(variable.value.modelType ?? '')
  }

  function hasReturnedArgument (variableType: string, index: number | string): boolean {
    if (!lastInvocation.value) {
      return false
    }
    const position = Number(index)
    const argumentKey = variableType === 'outputVariables' ? 'outputArguments' : 'inoutputArguments'
    const returned = lastInvocation.value.result[argumentKey]
    return Array.isArray(returned) && position >= 0 && position < returned.length && returned[position]?.value != null
  }

  function rangePickerKey (index: number): string {
    return JSON.stringify([operationResultStore.sessionGeneration, clearGeneration.value, rangeInputKey(index), rangeDefinitionId(index)])
  }

  function rangeInputKey (index: number): string | undefined {
    const operationPath = props.operationObject?.path
    if (typeof operationPath !== 'string' || operationPath === '') return undefined
    return `${operationPath}#${serializeOperationLocator(['inputVariables', index, 'value'])}`
  }

  function rangeDefinitionId (index: number): string | undefined {
    const defined = props.operationObject?.inputVariables?.[index]?.value
    return defined ? canonicalTreeElementJson(defined) : undefined
  }

  function rangeDraft (index: number): DateTimeRangeDraft | undefined {
    const definitionId = rangeDefinitionId(index)
    const key = rangeInputKey(index)
    if (key) return operationInputStore.draftFor(key, definitionId)
    const local = localDateTimeRangeDrafts.value[String(index)]
    if (!local) return undefined
    if (definitionId !== undefined && local.definitionId !== undefined && local.definitionId !== definitionId) {
      return undefined
    }
    return local
  }

  function saveDateTimeRangeDraft (index: number, draft: DateTimeRangeDraft): void {
    const withIdentity: DateTimeRangeDraft = {
      ...draft,
      definitionId: draft.definitionId ?? rangeDefinitionId(index),
    }
    const key = rangeInputKey(index)
    if (key) operationInputStore.setDraft(key, withIdentity)
    else localDateTimeRangeDrafts.value = { ...localDateTimeRangeDrafts.value, [String(index)]: withIdentity }
  }

  function updateDateTimeRangeDraft (index: number, event: PickerDraftEvent): void {
    saveDateTimeRangeDraft(index, {
      min: event.min,
      max: event.max,
      incomplete: event.mode !== 'valid',
      mode: event.mode,
      editState: event.editState,
    })
  }

  function updateDateTimeRangeDraftState (index: number, variable: any, incomplete: boolean): void {
    const existing = rangeDraft(index)
    // Preserve full editState when the picker already emitted a detailed draft-change event.
    if (incomplete && !rangeValid(variable)) return
    if (incomplete && existing?.mode === 'editing' && existing.editState) return
    if (incomplete) {
      saveDateTimeRangeDraft(index, { min: null, max: null, incomplete: true, mode: 'cleared' })
    } else if (existing?.incomplete) {
      saveDateTimeRangeDraft(index, { min: variable.min ?? null, max: variable.max ?? null, incomplete: false, mode: 'valid' })
    }
  }

  function clearFields (): void {
    cancelInvocation()
    operationResultStore.forget(props.operationObject.path)
    clearGeneration.value++
    initOperation()
    for (const { type } of variableTypes) {
      for (const [index, { value }] of localOperationObject.value[type].entries()) {
        if (type === 'inputVariables' && isDateTimeRange(value)) {
          // Operation Clear restores ordinary ranges to their definition. Clear range opens both bounds.
          const original = props.operationObject.inputVariables[index].value
          const timespan = isTimespanRange(value)
          value.min = timespan ? null : original.min
          value.max = timespan ? null : original.max
          const key = rangeInputKey(index)
          if (timespan) saveDateTimeRangeDraft(index, { min: null, max: null, incomplete: true, mode: 'cleared' })
          else if (key) operationInputStore.clearDraft(key)
          else delete localDateTimeRangeDrafts.value[String(index)]
        }
        if (value.modelType === 'Property' || value.modelType === 'ReferenceElement') {
          value.value = null
        }
      }
    }
  }

  // Function to execute the Operation
  async function executeOperation (): Promise<void> {
    if (rangeIncomplete.value) {
      return
    }
    cancelInvocation()
    operationResultStore.forget(props.operationObject.path)
    localOperationObject.value.outputVariables = JSON.parse(canonicalTreeElementJson(props.operationObject.outputVariables ?? []))

    const generation = ++invocationGeneration
    invocationSessionGeneration = operationResultStore.sessionGeneration
    const controller = new AbortController()
    invocationController = controller
    const operation = {
      path: localOperationObject.value.path,
      modelType: localOperationObject.value.modelType,
      idShort: localOperationObject.value.idShort,
      inputArguments: localOperationObject.value.inputVariables.map((argument: any) => {
        if (!isDateTimeRange(argument.value)) return argument
        const value = { ...argument.value }
        // Open bounds are represented by absent attributes in the AAS payload.
        if (value.min == null || value.min === '') delete value.min
        if (value.max == null || value.max === '') delete value.max
        return { ...argument, value }
      }),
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

    if (invocationSessionGeneration !== operationResultStore.sessionGeneration) {
      return
    }
    operationResultStore.remember(props.operationObject.path, props.operationObject, result, invocationSessionGeneration)
    applyResultArguments(result)

    navigationStore.dispatchSnackbar({
      status: true,
      timeout: 4000,
      color: 'success',
      btnColor: 'buttonText',
      text: 'Operation executed successfully.',
    })
    refreshWebUi()
  }

  function applyResultArguments (result: any): void {
    if (result.inoutputArguments) {
      localOperationObject.value.inoutputVariables = structuredClone(toRaw(result.inoutputArguments))
    }
    if (result.outputArguments) {
      localOperationObject.value.outputVariables = structuredClone(toRaw(result.outputArguments))
    }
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

  function rangeValid (value: any): boolean {
    return validDateTimeRange(value.min ?? '', value.max ?? '', isTimespanRange(value))
  }

  function updateOperationRange (bounds: { min: string, max: string }, variable: any, index: number | string): void {
    variable.min = bounds.min || null
    variable.max = bounds.max || null
    // Keep the chosen range for this session so the read-only Range detail view reflects it.
    // Operation input parameters are transient controls and are intentionally not persisted.
    const valid = rangeValid(variable)
    saveDateTimeRangeDraft(Number(index), {
      min: variable.min,
      max: variable.max,
      incomplete: !valid,
      mode: valid ? 'valid' : 'editing',
    })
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
