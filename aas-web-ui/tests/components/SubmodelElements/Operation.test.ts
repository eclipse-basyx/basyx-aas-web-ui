// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Operation from '@/components/SubmodelElements/Operation.vue'
import OperationResultValue from '@/components/SubmodelElements/OperationResultValue.vue'
import SubmodelElementSummary from '@/components/SubmodelElements/SubmodelElementSummary.vue'
import { useOperationResultStore } from '@/store/OperationResultStore'

const postRequestMock = vi.fn()
const getRequestMock = vi.fn()
const errorHandlerMock = vi.fn()
const dispatchSnackbarMock = vi.fn()
const dispatchTriggerAASListReloadMock = vi.fn()
const dispatchTriggerTreeviewReloadMock = vi.fn()

vi.mock('@/composables/RequestHandling', () => ({
  useRequestHandling: () => ({
    postRequest: postRequestMock,
    getRequest: getRequestMock,
    errorHandler: errorHandlerMock,
  }),
}))

vi.mock('@/store/NavigationStore', () => ({
  useNavigationStore: () => ({
    dispatchDismissInfrastructureSnackbar: vi.fn(),
    dispatchSnackbar: dispatchSnackbarMock,
    dispatchTriggerAASListReload: dispatchTriggerAASListReloadMock,
    dispatchTriggerTreeviewReload: dispatchTriggerTreeviewReloadMock,
  }),
}))

const defaultOperation = {
  path: 'https://example.test/submodels/sm/submodel-elements/op-a',
  modelType: 'Operation',
  idShort: 'OpA',
  inputVariables: [],
  inoutputVariables: [],
  outputVariables: [],
}

const shallowStubs = {
  'v-container': true,
  'v-card': true,
  'v-card-actions': true,
  'v-list': true,
  'v-list-item': true,
  'v-list-item-title': true,
  'v-switch': true,
  'v-btn': true,
  'v-divider': true,
  'v-alert': true,
  'v-icon': true,
  'Property': true,
  'ReferenceElement': true,
  'SubmodelElementSummary': true,
  'DescriptionElement': true,
  'OperationResultValue': true,
}

function acceptedResponse (location = '/operation-status/handle-1') {
  return {
    success: true,
    status: 202,
    raw: {
      headers: new Headers({ Location: location }),
      url: 'https://example.test/submodels/sm/submodel-elements/op-a/invoke-async',
    },
  }
}

function mountOperation (operationObject: Record<string, any> = defaultOperation) {
  return mount(Operation, {
    props: {
      isEditable: true,
      operationObject,
    },
    global: { stubs: shallowStubs, plugins: [createPinia()] },
  })
}

describe('Operation.vue', () => {
  beforeEach(() => {
    postRequestMock.mockReset()
    getRequestMock.mockReset()
    errorHandlerMock.mockReset()
    dispatchSnackbarMock.mockReset()
    dispatchTriggerAASListReloadMock.mockReset()
    dispatchTriggerTreeviewReloadMock.mockReset()

    postRequestMock.mockResolvedValue(acceptedResponse())
    getRequestMock.mockResolvedValue({
      success: true,
      status: 200,
      data: { executionState: 'Completed', success: true },
    })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('renders returned Records and inoutput collections, replacing results without mutating the definition', async () => {
    const collection = (value: string) => ({
      modelType: 'SubmodelElementCollection', idShort: 'Records',
      value: [{ modelType: 'Property', idShort: 'Temperature', valueType: 'xs:double', value }],
    })
    const definition = {
      ...defaultOperation, idShort: 'ReadRecords',
      inputVariables: [{ value: collection('input') }],
      outputVariables: [{ value: collection('initial') }],
      inoutputVariables: [{ value: collection('initial-inoutput') }],
    }
    const before = structuredClone(definition)
    const wrapper = mount(Operation, {
      props: { operationObject: definition },
      global: {
        plugins: [createPinia()],
        stubs: {
          ...shallowStubs,
          'v-container': { template: '<div><slot /></div>' },
          'v-card': { template: '<div><slot /></div>' },
          'v-list': { template: '<div><slot /></div>' },
          'OperationResultValue': false,
          'v-data-table': { props: ['items'], template: '<div><div v-for="item in items" :key="item.path">{{ item.path }} {{ item.value }}</div></div>' },
        },
      },
    })
    ;(wrapper.vm as any).invokeAsynchronously = false
    postRequestMock.mockResolvedValueOnce({ success: true, data: {
      executionState: 'Completed', outputArguments: [{ value: collection('21.50') }], inoutputArguments: [{ value: collection('updated') }],
    } })
    await (wrapper.vm as any).executeOperation()
    expect(wrapper.findAllComponents(OperationResultValue)).toHaveLength(2)
    expect(wrapper.text()).toContain('Records.Temperature 21.50')
    expect(wrapper.text()).toContain('updated')
    expect(wrapper.text()).not.toContain('initial')
    expect(definition).toEqual(before)

    postRequestMock.mockResolvedValueOnce({ success: true, data: {
      executionState: 'Completed', outputArguments: [{ value: { modelType: 'SubmodelElementCollection', idShort: 'Records', value: [] } }], inoutputArguments: [],
    } })
    await (wrapper.vm as any).executeOperation()
    expect(wrapper.text()).toContain('(empty)')
    expect(wrapper.text()).not.toContain('21.50')
    expect(wrapper.text()).not.toContain('updated')
    expect(definition).toEqual(before)
    wrapper.unmount()
  })

  it('uses the V3.2 async endpoint and follows its Location header after switching selection', async () => {
    const wrapper = mountOperation()

    await wrapper.setProps({
      operationObject: {
        ...defaultOperation,
        path: 'https://example.test/submodels/sm/submodel-elements/op-b',
        idShort: 'OpB',
      },
    })

    await (wrapper.vm as any).executeOperation()

    expect(postRequestMock).toHaveBeenCalledTimes(1)
    expect(postRequestMock.mock.calls[0][0]).toBe(
      'https://example.test/submodels/sm/submodel-elements/op-b/invoke-async',
    )
    expect(getRequestMock.mock.calls[0][0]).toBe('https://example.test/operation-status/handle-1')
  })

  it('invokes synchronously without probing the async endpoint when selected', async () => {
    const wrapper = mountOperation()
    postRequestMock.mockResolvedValue({
      success: true,
      status: 200,
      data: { executionState: 'Completed', success: true },
    })
    ;(wrapper.vm as any).invokeAsynchronously = false

    await (wrapper.vm as any).executeOperation()

    expect(postRequestMock).toHaveBeenCalledTimes(1)
    expect(postRequestMock.mock.calls[0][0]).toBe(`${defaultOperation.path}/invoke`)
    expect(getRequestMock).not.toHaveBeenCalled()
    expect(dispatchSnackbarMock).toHaveBeenCalledWith(expect.objectContaining({ color: 'success' }))
  })

  it('accepts a synchronous result without an executionState', async () => {
    const wrapper = mountOperation()
    postRequestMock.mockResolvedValue({
      success: true,
      status: 200,
      data: {
        success: true,
        outputArguments: [{ value: { modelType: 'Property', value: 'result' } }],
      },
    })
    ;(wrapper.vm as any).invokeAsynchronously = false

    await (wrapper.vm as any).executeOperation()

    expect((wrapper.vm as any).localOperationObject.outputVariables[0].value.value).toBe('result')
    expect(dispatchSnackbarMock).toHaveBeenCalledWith(expect.objectContaining({ color: 'success' }))
    expect(errorHandlerMock).not.toHaveBeenCalled()
  })

  it('restores range bounds on Clear and sends the original Timespan without an extra value', async () => {
    const timespan = {
      modelType: 'Range',
      idShort: 'Timespan',
      valueType: 'xs:dateTime',
      min: '2026-11-24T09:00:00Z',
      max: '2026-11-24T11:00:00Z',
    }
    const output = { ...timespan, idShort: 'Interval' }
    const wrapper = mountOperation({
      ...defaultOperation,
      inputVariables: [{ value: timespan }],
      outputVariables: [{ value: output }],
    })
    getRequestMock.mockResolvedValueOnce({
      success: true,
      data: { success: true, executionState: 'Completed', outputArguments: [{ value: { ...output, max: '2026-11-24T10:00:00Z' } }] },
    })
    const vm = wrapper.vm as any
    await vm.executeOperation()
    expect(vm.localOperationObject.outputVariables[0].value.max).toBe('2026-11-24T10:00:00Z')
    vm.clearFields()
    expect(vm.localOperationObject.outputVariables[0].value).toEqual(output)
    await vm.executeOperation()
    expect(JSON.parse(postRequestMock.mock.calls[1][1]).inputArguments).toEqual([{ value: timespan }])
  })

  it('sends Boolean operation arguments as AAS strings', async () => {
    const booleanProperty = {
      modelType: 'Property',
      idShort: 'Enabled',
      valueType: 'xs:boolean',
      value: 'false',
    }
    const wrapper = mountOperation({
      ...defaultOperation,
      path: 'https://example.test/submodels/sm/submodel-elements/boolean-op',
      idShort: 'BooleanOperation',
      inputVariables: [{ value: booleanProperty }],
    })

    const localBooleanProperty = (wrapper.vm as any).localOperationObject.inputVariables[0].value
    ;(wrapper.vm as any).updateOperationVariable(true, localBooleanProperty)
    await (wrapper.vm as any).executeOperation()

    const requestBody = JSON.parse(postRequestMock.mock.calls[0][1])
    expect(requestBody.inputArguments[0].value.value).toBe('true')
    expect(typeof requestBody.inputArguments[0].value.value).toBe('string')
  })

  it('polls Initiated and Running states before applying the completed result', async () => {
    vi.useFakeTimers()
    const wrapper = mountOperation()
    getRequestMock
      .mockResolvedValueOnce({ success: true, data: { executionState: 'Initiated', success: true } })
      .mockResolvedValueOnce({ success: true, data: { executionState: 'Running', success: true } })
      .mockResolvedValueOnce({
        success: true,
        data: {
          executionState: 'Completed',
          success: true,
          inoutputArguments: [{ value: { modelType: 'Property', value: 'updated' } }],
          outputArguments: [{ value: { modelType: 'Property', value: 'result' } }],
        },
      })

    const invocation = (wrapper.vm as any).executeOperation()
    await vi.advanceTimersByTimeAsync(100)
    await vi.advanceTimersByTimeAsync(200)
    await invocation

    expect(getRequestMock).toHaveBeenCalledTimes(3)
    expect((wrapper.vm as any).localOperationObject.inoutputVariables[0].value.value).toBe('updated')
    expect((wrapper.vm as any).localOperationObject.outputVariables[0].value.value).toBe('result')
    expect(dispatchSnackbarMock).toHaveBeenCalledWith(expect.objectContaining({ color: 'success' }))
    expect((wrapper.vm as any).loading).toBe(false)
  })

  it.each(['Canceled', 'Failed', 'Timeout'])(
    'reports the %s terminal state as an error',
    async executionState => {
      const wrapper = mountOperation()
      getRequestMock.mockResolvedValue({
        success: true,
        data: { executionState, success: executionState !== 'Failed', messages: [{ text: executionState }] },
      })

      await (wrapper.vm as any).executeOperation()

      expect(errorHandlerMock).toHaveBeenCalledOnce()
      expect(dispatchSnackbarMock).not.toHaveBeenCalled()
      expect((wrapper.vm as any).loading).toBe(false)
    },
  )

  it('reports a top-level unsuccessful OperationResult even when its state is Completed', async () => {
    const wrapper = mountOperation()
    getRequestMock.mockResolvedValue({
      success: true,
      data: { executionState: 'Completed', success: false, messages: [{ text: 'delegate failed' }] },
    })

    await (wrapper.vm as any).executeOperation()

    expect(errorHandlerMock).toHaveBeenCalledWith([{ text: 'delegate failed' }], expect.any(String))
    expect(dispatchSnackbarMock).not.toHaveBeenCalled()
  })

  it('requests the operation result when the status endpoint redirects on completion', async () => {
    vi.useFakeTimers()
    const wrapper = mountOperation()
    getRequestMock
      .mockResolvedValueOnce({ success: true, data: { executionState: 'Running', success: true } })
      .mockResolvedValueOnce({ success: false, redirected: true })
      .mockResolvedValueOnce({
        success: true,
        data: {
          executionState: 'Completed',
          success: true,
          outputArguments: [{ value: { modelType: 'Property', value: 'result' } }],
        },
      })

    const invocation = (wrapper.vm as any).executeOperation()
    await vi.advanceTimersByTimeAsync(100)
    await invocation

    expect(getRequestMock).toHaveBeenCalledTimes(3)
    expect(getRequestMock.mock.calls[1][4]).toEqual(expect.objectContaining({ acceptRedirect: true }))
    expect(getRequestMock.mock.calls[2][0]).toBe('https://example.test/operation-results/handle-1')
    expect(getRequestMock.mock.calls[2][4].acceptRedirect).toBeUndefined()
    expect((wrapper.vm as any).localOperationObject.outputVariables[0].value.value).toBe('result')
    expect(dispatchSnackbarMock).toHaveBeenCalledWith(expect.objectContaining({ color: 'success' }))
    expect(errorHandlerMock).not.toHaveBeenCalled()
  })

  it('keeps a handleId named operation-status when deriving the result location', async () => {
    const wrapper = mountOperation()
    postRequestMock.mockResolvedValue(acceptedResponse('/operation-status/operation-status'))
    getRequestMock
      .mockResolvedValueOnce({ success: false, redirected: true })
      .mockResolvedValueOnce({ success: true, data: { executionState: 'Completed', success: true } })

    await (wrapper.vm as any).executeOperation()

    expect(getRequestMock.mock.calls[1][0]).toBe('https://example.test/operation-results/operation-status')
    expect(errorHandlerMock).not.toHaveBeenCalled()
  })

  it('does not guess a result location when the status URL has no operation-status segment', async () => {
    const wrapper = mountOperation()
    postRequestMock.mockResolvedValue(acceptedResponse('/status/handle-1'))
    getRequestMock.mockResolvedValue({ success: false, redirected: true })

    await (wrapper.vm as any).executeOperation()

    expect(getRequestMock).toHaveBeenCalledOnce()
    expect(errorHandlerMock).toHaveBeenCalledWith(
      'The operation status redirected to a result location that cannot be verified.',
      expect.any(String),
    )
    expect(dispatchSnackbarMock).not.toHaveBeenCalled()
  })

  it('does not read data or report success after a failed status request', async () => {
    const wrapper = mountOperation()
    getRequestMock.mockResolvedValue({ success: false, status: 500 })

    await (wrapper.vm as any).executeOperation()

    expect(dispatchSnackbarMock).not.toHaveBeenCalled()
    expect((wrapper.vm as any).loading).toBe(false)
  })

  it.each([404, 405, 501])(
    'falls back to synchronous V3.2 invocation when async invocation returns %s',
    async status => {
      const wrapper = mountOperation()
      postRequestMock
        .mockResolvedValueOnce({ success: false, status })
        .mockResolvedValueOnce({
          success: true,
          status: 200,
          data: { executionState: 'Completed', success: true },
        })

      await (wrapper.vm as any).executeOperation()

      expect(postRequestMock.mock.calls.map(call => call[0])).toEqual([
        `${defaultOperation.path}/invoke-async`,
        `${defaultOperation.path}/invoke`,
      ])
      expect(dispatchSnackbarMock).toHaveBeenCalledWith(expect.objectContaining({ color: 'success' }))
      expect((wrapper.vm as any).loading).toBe(false)
    },
  )

  it('does not fall back for an ordinary invocation failure', async () => {
    const wrapper = mountOperation()
    postRequestMock.mockResolvedValue({ success: false, status: 500 })

    await (wrapper.vm as any).executeOperation()

    expect(postRequestMock).toHaveBeenCalledTimes(1)
    expect(dispatchSnackbarMock).not.toHaveBeenCalled()
    expect((wrapper.vm as any).loading).toBe(false)
  })

  it('reports a malformed async response without a Location header', async () => {
    const wrapper = mountOperation()
    postRequestMock.mockResolvedValue({
      success: true,
      status: 202,
      raw: { headers: new Headers(), url: `${defaultOperation.path}/invoke-async` },
    })

    await (wrapper.vm as any).executeOperation()

    expect(errorHandlerMock).toHaveBeenCalledWith(
      'The asynchronous invocation response did not include a Location header.',
      expect.any(String),
    )
    expect(getRequestMock).not.toHaveBeenCalled()
  })

  it('rejects a cross-origin async Location before adding credentials to the status request', async () => {
    const wrapper = mountOperation()
    postRequestMock.mockResolvedValue(acceptedResponse('https://attacker.test/operation-status/handle-1'))

    await (wrapper.vm as any).executeOperation()

    expect(errorHandlerMock).toHaveBeenCalledWith(
      'The asynchronous invocation returned a Location on a different origin.',
      expect.any(String),
    )
    expect(getRequestMock).not.toHaveBeenCalled()
  })

  it('reports a malformed nonempty async Location', async () => {
    const wrapper = mountOperation()
    postRequestMock.mockResolvedValue(acceptedResponse('http://['))

    await expect((wrapper.vm as any).executeOperation()).resolves.toBeUndefined()

    expect(errorHandlerMock).toHaveBeenCalledWith(expect.any(String), expect.any(String))
    expect(getRequestMock).not.toHaveBeenCalled()
    expect((wrapper.vm as any).loading).toBe(false)
  })

  it('aborts and ignores an old invocation when the selected operation changes', async () => {
    let resolveStatus!: (value: unknown) => void
    getRequestMock.mockReturnValue(new Promise(resolve => {
      resolveStatus = resolve
    }))
    const wrapper = mountOperation()

    const invocation = (wrapper.vm as any).executeOperation()
    await vi.waitFor(() => expect(getRequestMock).toHaveBeenCalledOnce())
    const signal = getRequestMock.mock.calls[0][4].signal as AbortSignal

    await wrapper.setProps({
      operationObject: {
        ...defaultOperation,
        path: 'https://example.test/submodels/sm/submodel-elements/op-b',
        idShort: 'OpB',
      },
    })
    resolveStatus({
      success: true,
      data: { executionState: 'Completed', success: true },
    })
    await invocation

    expect(signal.aborted).toBe(true)
    expect(dispatchSnackbarMock).not.toHaveBeenCalled()
    expect((wrapper.vm as any).loading).toBe(false)
  })

  it('aborts polling when the component unmounts', async () => {
    let resolveStatus!: (value: unknown) => void
    getRequestMock.mockReturnValue(new Promise(resolve => {
      resolveStatus = resolve
    }))
    const wrapper = mountOperation()

    const invocation = (wrapper.vm as any).executeOperation()
    await vi.waitFor(() => expect(getRequestMock).toHaveBeenCalledOnce())
    const signal = getRequestMock.mock.calls[0][4].signal as AbortSignal
    wrapper.unmount()
    resolveStatus({ success: false, aborted: true })
    await invocation

    expect(signal.aborted).toBe(true)
    expect(dispatchSnackbarMock).not.toHaveBeenCalled()
  })

  it('uses a true elapsed timeout and aborts an in-flight status request', async () => {
    vi.useFakeTimers()
    let statusSignal: AbortSignal | undefined
    getRequestMock.mockImplementation((_path, _context, _disable, _headers, options) => {
      statusSignal = options.signal
      return new Promise(resolve => {
        options.signal.addEventListener('abort', () => resolve({ success: false, aborted: true }))
      })
    })
    const wrapper = mountOperation()

    const invocation = (wrapper.vm as any).executeOperation()
    await vi.advanceTimersByTimeAsync(60_000)
    await invocation

    expect(statusSignal?.aborted).toBe(true)
    expect(errorHandlerMock).toHaveBeenCalledWith('Timeout exceeded (60s)', expect.any(String))
    expect(dispatchSnackbarMock).not.toHaveBeenCalled()
    expect((wrapper.vm as any).loading).toBe(false)
  })

  it('rejects a result received after the wall-clock deadline before the timeout task runs', async () => {
    vi.useFakeTimers()
    let now = 0
    const performanceNowSpy = vi.spyOn(performance, 'now').mockImplementation(() => now)
    getRequestMock.mockImplementation(() => {
      now = 60_001
      return Promise.resolve({
        success: true,
        data: { executionState: 'Completed', success: true },
      })
    })
    const wrapper = mountOperation()

    await (wrapper.vm as any).executeOperation()

    expect(errorHandlerMock).toHaveBeenCalledWith('Timeout exceeded (60s)', expect.any(String))
    expect(dispatchSnackbarMock).not.toHaveBeenCalled()
    expect((wrapper.vm as any).loading).toBe(false)
    performanceNowSpy.mockRestore()
  })

  it('renders nested Operation variables as read-only when invocation is unavailable', async () => {
    const wrapper = mount(Operation, {
      props: {
        isEditable: true,
        invocationAvailable: false,
        operationObject: {
          modelType: 'Operation',
          idShort: 'Nested',
          inputVariables: [{
            value: { modelType: 'Property', idShort: 'input', valueType: 'xs:string', value: 'value' },
          }],
          inoutputVariables: [],
          outputVariables: [],
        },
      },
      global: {
        plugins: [createPinia()],
        stubs: {
          'v-container': { template: '<div><slot /></div>' },
          'v-card': { template: '<div><slot /></div>' },
          'v-list': { template: '<div><slot /></div>' },
          'v-list-item': { template: '<div><slot /></div>' },
          'v-list-item-title': { template: '<div><slot /></div>' },
          'v-divider': true,
          'v-alert': { template: '<div><slot /></div>' },
          'DescriptionElement': true,
          'ReferenceElement': true,
          'SubmodelElementSummary': true,
          'Property': {
            props: ['isEditable'],
            template: '<span data-test="property-editable">{{ String(isEditable) }}</span>',
          },
        },
      },
    })

    await wrapper.vm.$nextTick()

    expect(wrapper.get('[data-test="property-editable"]').text()).toBe('false')
  })

  it('shows a definition summary before invocation and when outputArguments are omitted, and OperationResultValue for explicitly returned empty or populated results', async () => {
    const populatedDefinition = {
      ...defaultOperation,
      outputVariables: [{
        value: {
          modelType: 'SubmodelElementCollection',
          idShort: 'Records',
          value: [{
            modelType: 'SubmodelElementCollection',
            idShort: 'TemplateRecord',
            value: [{ modelType: 'Property', idShort: 'Temperature', valueType: 'xs:double', value: '99' }],
          }],
        },
      }],
    }
    const wrapper = mount(Operation, {
      props: { isEditable: true, operationObject: populatedDefinition },
      global: {
        plugins: [createPinia()],
        stubs: {
          ...shallowStubs,
          'v-container': { template: '<div><slot /></div>' },
          'v-card': { template: '<div><slot /></div>' },
          'v-list': { template: '<div><slot /></div>' },
        },
      },
    })
    await wrapper.vm.$nextTick()

    // 1. Before first invocation: compact summary, not result table.
    expect(wrapper.findComponent(OperationResultValue).exists()).toBe(false)
    expect(wrapper.findComponent(SubmodelElementSummary).exists()).toBe(true)

    // 2. Successful invocation omitting outputArguments: still summary, definition value 99 is NOT rendered as a result.
    getRequestMock.mockResolvedValueOnce({ success: true, data: { executionState: 'Completed', success: true } })
    await (wrapper.vm as any).executeOperation()
    await wrapper.vm.$nextTick()
    expect(wrapper.findComponent(OperationResultValue).exists()).toBe(false)
    expect(wrapper.findComponent(SubmodelElementSummary).exists()).toBe(true)
    expect(wrapper.text()).not.toContain('Temporary result.')

    // 3. Successful invocation returning an explicitly empty Records collection: shows OperationResultValue.
    getRequestMock.mockResolvedValueOnce({
      success: true,
      data: {
        executionState: 'Completed',
        success: true,
        outputArguments: [{ value: { modelType: 'SubmodelElementCollection', idShort: 'Records', value: [] } }],
      },
    })
    await (wrapper.vm as any).executeOperation()
    await wrapper.vm.$nextTick()
    expect(wrapper.findComponent(OperationResultValue).exists()).toBe(true)
    expect(wrapper.findComponent(OperationResultValue).props('element').value).toEqual([])
    expect(wrapper.text()).toContain('Temporary result.')
  })

  it('cancels a pending invocation on Clear so its late response does not repopulate the operation or output store', async () => {
    const pinia = createPinia()
    const opWithOutput = {
      ...defaultOperation,
      outputVariables: [{ value: { modelType: 'SubmodelElementCollection', idShort: 'Records', value: [] } }],
    }
    let resolveStatus!: (value: unknown) => void
    getRequestMock.mockReturnValueOnce(new Promise(resolve => {
      resolveStatus = resolve
    }))
    const wrapper = mount(Operation, {
      props: { isEditable: true, operationObject: opWithOutput },
      global: { stubs: shallowStubs, plugins: [pinia] },
    })

    const invocation = (wrapper.vm as any).executeOperation()
    await vi.waitFor(() => expect(getRequestMock).toHaveBeenCalledOnce())
    const signal = getRequestMock.mock.calls[0][4].signal as AbortSignal

    ;(wrapper.vm as any).clearFields()
    expect(signal.aborted).toBe(true)

    resolveStatus({
      success: true,
      data: {
        executionState: 'Completed',
        success: true,
        outputArguments: [{ value: { modelType: 'SubmodelElementCollection', idShort: 'Records', value: [{ modelType: 'Property', idShort: 'Temperature', valueType: 'xs:double', value: '20' }] } }],
      },
    })
    await invocation
    await wrapper.vm.$nextTick()

    expect(useOperationResultStore(pinia).forOperation(opWithOutput.path, opWithOutput)).toBeUndefined()
    expect(wrapper.findComponent(OperationResultValue).exists()).toBe(false)
    expect(dispatchSnackbarMock).not.toHaveBeenCalled()
  })

  it('clears displayed results and blocks a pending invocation when the active session changes in place', async () => {
    const pinia = createPinia()
    const { useInfrastructureStore } = await import('@/store/InfrastructureStore')
    const infraStore = useInfrastructureStore(pinia)
    await infraStore.waitForInitialization()
    const infra: any = {
      id: 'infra-1',
      name: 'Infra',
      isDefault: true,
      isAuthenticated: true,
      auth: { securityType: 'Basic Authentication', basicAuth: { username: 'alice', password: 'secret' } },
      components: { AASDiscovery: { url: '' }, AASRegistry: { url: '' }, SubmodelRegistry: { url: '' }, AASRepo: { url: '' }, SubmodelRepo: { url: '' }, ConceptDescriptionRepo: { url: '' } },
    }
    infraStore.dispatchAddInfrastructure(infra)
    await infraStore.dispatchSelectInfrastructure('infra-1', false)

    const opWithOutput = {
      ...defaultOperation,
      outputVariables: [{ value: { modelType: 'SubmodelElementCollection', idShort: 'Records', value: [] } }],
    }
    const wrapper = mount(Operation, {
      props: { isEditable: true, operationObject: opWithOutput },
      global: {
        stubs: {
          ...shallowStubs,
          'v-container': { template: '<div><slot /></div>' },
          'v-card': { template: '<div><slot /></div>' },
          'v-list': { template: '<div><slot /></div>' },
        },
        plugins: [pinia],
      },
    })

    // First invocation succeeds and displays results.
    getRequestMock.mockResolvedValueOnce({
      success: true,
      data: {
        executionState: 'Completed',
        success: true,
        outputArguments: [{ value: { modelType: 'SubmodelElementCollection', idShort: 'Records', value: [{ modelType: 'Property', idShort: 'Temperature', valueType: 'xs:double', value: '20' }] } }],
      },
    })
    await (wrapper.vm as any).executeOperation()
    await wrapper.vm.$nextTick()
    expect(wrapper.findComponent(OperationResultValue).exists()).toBe(true)

    // A mounted operation must discard returned values even before another run starts.
    infraStore.dispatchUpdateInfrastructureAuth('infra-1', {
      securityType: 'Basic Authentication',
      basicAuth: { username: 'charlie', password: 'secret' },
    })
    await wrapper.vm.$nextTick()
    expect((wrapper.vm as any).localOperationObject.outputVariables).toEqual(opWithOutput.outputVariables)
    expect(wrapper.findComponent(OperationResultValue).exists()).toBe(false)

    // Start a second pending invocation, then switch account on the SAME infrastructure ID.
    let resolvePending!: (value: unknown) => void
    getRequestMock.mockReturnValueOnce(new Promise(resolve => {
      resolvePending = resolve
    }))
    const pending = (wrapper.vm as any).executeOperation()
    await vi.waitFor(() => expect(getRequestMock).toHaveBeenCalledTimes(2))
    const signal = getRequestMock.mock.calls[1][4].signal as AbortSignal

    infraStore.dispatchUpdateInfrastructureAuth('infra-1', {
      securityType: 'Basic Authentication',
      basicAuth: { username: 'bob', password: 'secret' },
    })
    await wrapper.vm.$nextTick()

    expect(signal.aborted).toBe(true)
    expect(wrapper.findComponent(OperationResultValue).exists()).toBe(false)
    expect(useOperationResultStore(pinia).forOperation(opWithOutput.path, opWithOutput)).toBeUndefined()

    resolvePending({
      success: true,
      data: {
        executionState: 'Completed',
        success: true,
        outputArguments: [{ value: { modelType: 'SubmodelElementCollection', idShort: 'Records', value: [{ modelType: 'Property', idShort: 'Temperature', valueType: 'xs:double', value: '99' }] } }],
      },
    })
    await pending
    await wrapper.vm.$nextTick()

    expect(wrapper.findComponent(OperationResultValue).exists()).toBe(false)
    expect(useOperationResultStore(pinia).forOperation(opWithOutput.path, opWithOutput)).toBeUndefined()
  })
})
