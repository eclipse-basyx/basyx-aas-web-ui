<!--
SPDX-FileCopyrightText: 2024 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-container class="pa-0" fluid>
    <v-card v-if="localOperationObject" class="mt-4" color="elevatedCard">
      <v-alert
        v-if="lastInvocation"
        class="ma-3"
        density="compact"
        type="info"
        variant="tonal"
      >
        Result of the last invocation ({{ lastInvocation.completedAt }}).
        Temporary result; the stored definition is unchanged. Cleared on browser reload.
      </v-alert>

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
              <Property
                v-if="variable.value.modelType === 'Property'"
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

              <OperationResultValue
                v-else-if="
                  variableType.type !== 'inputVariables'
                    && hasReturnedArgument(variableType.type, i)
                    && ['SubmodelElementCollection', 'SubmodelElementList'].includes(variable.value.modelType)
                "
                :element="variable.value"
                :operation-path="operationObject.path"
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
              class="mr-3"
              color="primary"
              size="small"
              variant="outlined"
              @click="clearFields()"
            >clear</v-btn>
            <!-- Execute-Button -->
            <v-btn
              class="text-buttonText"
              color="primary"
              :loading="loading"
              size="small"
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
  import { useRequestHandling } from '@/composables/RequestHandling'
  import { useNavigationStore } from '@/store/NavigationStore'
  import { useOperationResultStore } from '@/store/OperationResultStore'
  import { canonicalTreeElementJson } from '@/utils/AAS/OperationTreeUtils'

  // Stores
  const navigationStore = useNavigationStore()
  const operationResultStore = useOperationResultStore()

  // Composables
  const { postRequest, getRequest, errorHandler } = useRequestHandling()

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
  const variablesEditable = computed(() => props.isEditable && props.invocationAvailable)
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
    const previous = operationResultStore.forOperation(props.operationObject.path, props.operationObject)
    if (previous) {
      applyResultArguments(previous.result)
    }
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

  function clearFields (): void {
    cancelInvocation()
    operationResultStore.forget(props.operationObject.path)
    if (localOperationObject.value.inputVariables) {
      for (const variable of localOperationObject.value.inputVariables) {
        variable.value.value = null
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
