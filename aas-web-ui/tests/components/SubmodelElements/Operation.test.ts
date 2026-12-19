// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TIMESPAN_SEMANTIC_ID } from '@/components/SubmodelElements/DateTimeRange/timespan'
import Operation from '@/components/SubmodelElements/Operation.vue'
import OperationResultValue from '@/components/SubmodelElements/OperationResultValue.vue'
import SubmodelElementSummary from '@/components/SubmodelElements/SubmodelElementSummary.vue'
import { useOperationInputStore } from '@/store/OperationInputStore'
import { useOperationResultStore } from '@/store/OperationResultStore'

const DEFAULT_TIMESPAN_MIN = '0001-01-01T00:00:00Z'
const DEFAULT_TIMESPAN_MAX = '9999-12-31T23:59:59Z'

const postRequestMock = vi.fn()
const getRequestMock = vi.fn()
const errorHandlerMock = vi.fn()
const dispatchSnackbarMock = vi.fn()
const dispatchTriggerAASListReloadMock = vi.fn()
const dispatchTriggerTreeviewReloadMock = vi.fn()

vi.mock('vuetify', async importOriginal => {
  const vuetify = await importOriginal()
  return {
    ...vuetify as object,
    useTheme: () => ({ global: { current: { value: { dark: false } } } }),
  }
})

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

vi.mock('@/composables/AAS/ReferableUtils', () => ({
  useReferableUtils: () => ({ nameToDisplay: (element: { idShort?: string }) => element?.idShort ?? '' }),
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
  'Range': { name: 'Range', props: ['rangeObject'], template: '<div />' },
  'DateTimeRangePicker': true,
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

function mountOperation (operationObject: Record<string, any> = defaultOperation, renderSlots = false) {
  return mount(Operation, {
    props: {
      isEditable: true,
      operationObject,
    },
    global: { stubs: {
      ...shallowStubs,
      ...(renderSlots ? Object.fromEntries(['v-container', 'v-card', 'v-list'].map(name => [name, { template: '<div><slot /></div>' }])) : {}),
    } },
  })
}

describe('Operation.vue', () => {
  it('shows a summary without picker editing actions in the read-only viewer', async () => {
    const wrapper = mountOperation(readRecordsOperation(), true)
    await wrapper.setProps({ isEditable: false })
    expect(wrapper.findComponent({ name: 'DateTimeRangePicker' }).exists()).toBe(false)
    expect(wrapper.getComponent({ name: 'Range' }).props('rangeObject')).toMatchObject({ idShort: 'Timespan', min: DEFAULT_TIMESPAN_MIN, max: DEFAULT_TIMESPAN_MAX })
    await wrapper.setProps({ isEditable: true })
    expect(wrapper.findComponent({ name: 'DateTimeRangePicker' }).exists()).toBe(true)
    wrapper.unmount()
  })
  function timespanVariable (idShort: string, min: string, max: string) {
    return { value: { idShort, modelType: 'Range', valueType: 'xs:dateTime', min, max,
      semanticId: { type: 'ExternalReference', keys: [{ type: 'GlobalReference', value: TIMESPAN_SEMANTIC_ID }] } } }
  }
  function readRecordsOperation (min = DEFAULT_TIMESPAN_MIN, max = DEFAULT_TIMESPAN_MAX) {
    return {
      ...defaultOperation, idShort: 'ReadRecords',
      inputVariables: [
        timespanVariable('Timespan', min, max),
        { value: { idShort: 'Fields', modelType: 'Property', valueType: 'xs:string', value: '["rpm"]' } },
      ],
    }
  }
  function twoTimespanOperation (min: string, max: string) {
    return { ...defaultOperation, idShort: 'Compare', inputVariables: [timespanVariable('Timespan', min, max), timespanVariable('SecondTimespan', min, max)] }
  }

  it('edits a Timespan Range and prevents execution with an incomplete draft', async () => {
    const operation = readRecordsOperation()
    const wrapper = mountOperation(operation, true)
    await wrapper.vm.$nextTick()
    const vm = wrapper.vm as any
    const picker = wrapper.getComponent({ name: 'DateTimeRangePicker' })
    expect(wrapper.findAllComponents({ name: 'Property' })).toHaveLength(1)
    await vm.executeOperation()
    expect(postRequestMock).not.toHaveBeenCalled()
    const bounds = { start: '2026-11-19T11:00:43.815Z', end: '2026-11-25T11:00:43.815Z' }
    picker.vm.$emit('update-range', bounds)
    picker.vm.$emit('editing', true)
    await vm.executeOperation()
    expect(postRequestMock).not.toHaveBeenCalled()
    picker.vm.$emit('editing', false)
    await vm.executeOperation()
    const args = JSON.parse(postRequestMock.mock.calls[0][1]).inputArguments
    expect(args.map((arg: any) => arg.value.idShort)).toEqual(['Timespan', 'Fields'])
    expect(args[0].value).toMatchObject({ modelType: 'Range', min: bounds.start, max: bounds.end })
    expect((operation.inputVariables[0]!.value as { min: string }).min).toBe(DEFAULT_TIMESPAN_MIN)
    vm.clearFields()
    expect(vm.localOperationObject.inputVariables[0].value.min).toBeNull()
    expect(vm.localOperationObject.inputVariables[0].value.max).toBeNull()
    expect(vm.localOperationObject.inputVariables[1].value.value).toBeNull()
    expect(vm.rangeIncomplete).toBe(true)
    wrapper.unmount()
  })

  it('disables range argument selection in the viewer (edit mode only)', async () => {
    const wrapper = mountOperation(readRecordsOperation())
    await wrapper.setProps({ isEditable: false })
    expect((wrapper.vm as any).variablesEditable).toBe(false)
    await wrapper.setProps({ isEditable: true })
    expect((wrapper.vm as any).variablesEditable).toBe(true)
    await wrapper.setProps({ invocationAvailable: false })
    expect((wrapper.vm as any).variablesEditable).toBe(false)
    wrapper.unmount()
  })
  it('does not group date-time Properties into a Timespan picker', async () => {
    const wrapper = mountOperation({ ...defaultOperation, idShort: 'ReadRecords', inputVariables: ['StartTime', 'EndTime'].map(idShort => ({
      value: { idShort, modelType: 'Property', valueType: 'xs:dateTime', value: '2026-11-24T09:00:00Z' },
    })) }, true)
    await wrapper.vm.$nextTick()
    expect(wrapper.findComponent({ name: 'DateTimeRangePicker' }).exists()).toBe(false)
    expect(wrapper.findAllComponents({ name: 'Property' })).toHaveLength(2)
    await wrapper.setProps({ isEditable: false })
    expect((wrapper.vm as any).variablesEditable).toBe(false)
    wrapper.unmount()
  })
  it('stores the chosen timespan range for the session under the owned-variable key', async () => {
    const wrapper = mountOperation(readRecordsOperation(), true)
    await wrapper.vm.$nextTick()
    const picker = wrapper.getComponent({ name: 'DateTimeRangePicker' })
    const bounds = { start: '2026-11-19T11:00:43.815Z', end: '2026-11-25T11:00:43.815Z' }
    picker.vm.$emit('update-range', bounds)
    expect(useOperationInputStore().draftFor(`${defaultOperation.path}#/inputVariables/0/value`))
      .toMatchObject({ min: bounds.start, max: bounds.end, incomplete: false, mode: 'valid' })
    wrapper.unmount()
  })
  it('hydrates the timespan input from the session store on mount', async () => {
    const stored = { min: '2026-01-02T00:00:00.000Z', max: '2026-01-05T00:00:00.000Z', incomplete: false }
    useOperationInputStore().setDraft(`${defaultOperation.path}#/inputVariables/0/value`, stored)
    const wrapper = mountOperation(readRecordsOperation(), true)
    await wrapper.vm.$nextTick()
    const vm = wrapper.vm as any
    expect(vm.localOperationObject.inputVariables[0].value.min).toBe(stored.min)
    expect(vm.localOperationObject.inputVariables[0].value.max).toBe(stored.max)
    const picker = wrapper.getComponent({ name: 'DateTimeRangePicker' })
    expect(picker.props('startValue')).toBe(stored.min)
    expect(picker.props('endValue')).toBe(stored.max)
    wrapper.unmount()
  })
  it('blocks execution while any of several Timespan inputs is incomplete', async () => {
    const operation = twoTimespanOperation('2026-01-01T00:00:00Z', '2099-12-31T23:59:59Z')
    const wrapper = mountOperation(operation, true)
    await wrapper.vm.$nextTick()
    const vm = wrapper.vm as any
    const [first, second] = wrapper.findAllComponents({ name: 'DateTimeRangePicker' })
    expect(first!.props('label')).toBe('Timespan')
    expect(second!.props('label')).toBe('SecondTimespan')
    first!.vm.$emit('editing', true)
    second!.vm.$emit('editing', true)
    second!.vm.$emit('update-range', { start: '2026-12-15T00:00:00.000Z', end: '2026-12-15T23:59:59.999Z' })
    second!.vm.$emit('editing', false)
    expect(vm.rangeIncomplete).toBe(true)
    await vm.executeOperation()
    expect(postRequestMock).not.toHaveBeenCalled()
    first!.vm.$emit('update-range', { start: '2026-12-14T00:00:00.000Z', end: '2026-12-14T23:59:59.999Z' })
    first!.vm.$emit('editing', false)
    expect(vm.rangeIncomplete).toBe(false)
    wrapper.unmount()
  })
  it('keeps a cleared range blank and blocked after the same Operation is refreshed', async () => {
    const operation = readRecordsOperation('2026-01-01T00:00:00Z', '2099-12-31T23:59:59Z')
    const wrapper = mountOperation(operation, true)
    await wrapper.vm.$nextTick()
    const vm = wrapper.vm as any
    wrapper.getComponent({ name: 'DateTimeRangePicker' }).vm.$emit('editing', true)
    await wrapper.setProps({ operationObject: structuredClone(operation) })
    expect(vm.localOperationObject.inputVariables[0].value.min).toBeNull()
    expect(wrapper.getComponent({ name: 'DateTimeRangePicker' }).props('startValue')).toBe('')
    expect(vm.rangeIncomplete).toBe(true)
    await vm.executeOperation()
    expect(postRequestMock).not.toHaveBeenCalled()
    wrapper.unmount()
  })
  it.each([
    ['0001-01-01T00:00:00.000Z', '9999-12-31T23:59:59.999Z'],
    ['0001-01-01T00:00:00Z', '9999-12-31T23:59:59Z'],
  ])('treats placeholder bounds %s → %s as unselected, also after Escape restores them', async (min, max) => {
    const wrapper = mountOperation(readRecordsOperation(min, max), true)
    await wrapper.vm.$nextTick()
    const vm = wrapper.vm as any
    expect(vm.rangeIncomplete).toBe(true)
    const picker = wrapper.getComponent({ name: 'DateTimeRangePicker' })
    picker.vm.$emit('update-range', { start: '2026-12-15T00:00:00.000Z', end: '2026-12-15T23:59:59.999Z' })
    expect(vm.rangeIncomplete).toBe(false)
    // Escape restores the edit-session snapshot, i.e. the original placeholder bounds.
    picker.vm.$emit('update-range', { start: min, end: max })
    picker.vm.$emit('editing', false)
    expect(vm.rangeIncomplete).toBe(true)
    await vm.executeOperation()
    expect(postRequestMock).not.toHaveBeenCalled()
    wrapper.unmount()
  })
  it('keeps footer clear blank and blocked after the same Operation refreshes', async () => {
    const operation = readRecordsOperation('2026-01-01T00:00:00Z', '2099-12-31T23:59:59Z')
    const wrapper = mountOperation(operation, true)
    await wrapper.vm.$nextTick()
    const vm = wrapper.vm as any
    wrapper.getComponent({ name: 'DateTimeRangePicker' }).vm.$emit('update-range', {
      start: '2026-12-17T00:00:00.000Z', end: '2026-12-17T23:59:59.999Z',
    })
    vm.clearFields()
    expect(vm.rangeIncomplete).toBe(true)
    await wrapper.setProps({ operationObject: structuredClone(operation) })
    expect(vm.localOperationObject.inputVariables[0].value.min).toBeNull()
    expect(vm.rangeIncomplete).toBe(true)
    await vm.executeOperation()
    expect(postRequestMock).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('does not apply a draft to a different argument when Timespan inputs are reordered on refresh', async () => {
    const prior = timespanVariable('Prior', '2026-01-01T00:00:00Z', '2026-01-02T00:00:00Z')
    const current = timespanVariable('Current', '2026-02-01T00:00:00Z', '2026-02-02T00:00:00Z')
    const op = { ...defaultOperation, idShort: 'Compare', inputVariables: [prior, current] }
    const wrapper = mountOperation(op, true)
    await wrapper.vm.$nextTick()
    const [firstPicker] = wrapper.findAllComponents({ name: 'DateTimeRangePicker' })
    firstPicker!.vm.$emit('update-range', { start: '2026-12-16T00:00:00.000Z', end: '2026-12-16T23:59:59.999Z' })

    // Same Operation path refreshes with [Current, Prior] reordered.
    const reordered = { ...defaultOperation, idShort: 'Compare', inputVariables: [structuredClone(current), structuredClone(prior)] }
    await wrapper.setProps({ operationObject: reordered })
    const vm = wrapper.vm as any
    expect(vm.localOperationObject.inputVariables[0].value.idShort).toBe('Current')
    expect(vm.localOperationObject.inputVariables[0].value.min).toBe('2026-02-01T00:00:00Z')
    wrapper.unmount()
  })
  beforeEach(() => {
    postRequestMock.mockReset()
    getRequestMock.mockReset()
    errorHandlerMock.mockReset()
    dispatchSnackbarMock.mockReset()
    dispatchTriggerAASListReloadMock.mockReset()
    dispatchTriggerTreeviewReloadMock.mockReset()
    setActivePinia(createPinia())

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

  it('does not turn a reversed date range into an unbounded interval on refresh', async () => {
    const range = { modelType: 'Range', idShort: 'Window', valueType: 'xs:dateTime', min: '2026-11-24T11:00:00', max: '2026-11-24T09:00:00' }
    const operation = { ...defaultOperation, inputVariables: [{ value: range }] }
    const wrapper = mountOperation(operation, true)
    await wrapper.vm.$nextTick()
    const picker = wrapper.getComponent({ name: 'DateTimeRangePicker' })
    picker.vm.$emit('editing', true)
    await wrapper.setProps({ operationObject: structuredClone(operation) })
    const vm = wrapper.vm as any
    expect(vm.localOperationObject.inputVariables[0].value).toEqual(range)
    // Escape restores the original invalid pair after a valid edit.
    picker.vm.$emit('update-range', { start: range.max, end: range.min })
    picker.vm.$emit('update-range', { start: range.min, end: range.max })
    picker.vm.$emit('editing', true)
    await wrapper.setProps({ operationObject: structuredClone(operation) })
    expect(vm.localOperationObject.inputVariables[0].value).toEqual(range)
    await vm.executeOperation()
    expect(postRequestMock).not.toHaveBeenCalled()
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

  it('clears results and timespan drafts and blocks a pending invocation when the active session changes in place', async () => {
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
      ...readRecordsOperation('2026-01-01T00:00:00Z', '2026-01-02T00:00:00Z'),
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

    await wrapper.vm.$nextTick()
    const picker = wrapper.getComponent({ name: 'DateTimeRangePicker' })
    const bounds = { start: '2026-01-04T00:00:00Z', end: '2026-01-05T00:00:00Z' }
    picker.vm.$emit('update-range', bounds)
    const key = `${opWithOutput.path}#/inputVariables/0/value`
    expect(useOperationInputStore(pinia).draftFor(key)?.min).toBe(bounds.start)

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
    expect(useOperationInputStore(pinia).draftFor(key)).toBeUndefined()
    const freshPicker = wrapper.getComponent({ name: 'DateTimeRangePicker' })
    expect(freshPicker.vm).not.toBe(picker.vm)
    expect(freshPicker.props('startValue')).toBe('2026-01-01T00:00:00Z')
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
