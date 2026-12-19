// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { DOMWrapper, mount } from '@vue/test-utils'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { createVuetify } from 'vuetify'
import DateRangeCalendar from '@/components/SubmodelElements/DateTimeRange/DateRangeCalendar.vue'
import DateTimeRangePicker from '@/components/SubmodelElements/DateTimeRange/DateTimeRangePicker.vue'
import { DEFAULT_END_TIME, DEFAULT_START_TIME, type RecordRange } from '@/components/SubmodelElements/DateTimeRange/fixedOffsetRange'

const start = '2026-11-19T11:00:43.815Z'
const end = '2026-11-25T11:00:43.815Z'
const wrappers: Array<ReturnType<typeof mount>> = []

beforeAll(() => {
  vi.stubGlobal('visualViewport', { addEventListener: vi.fn(), removeEventListener: vi.fn(), width: 1200, height: 1000, offsetLeft: 0, offsetTop: 0 })
  vi.stubGlobal('ResizeObserver', class {
    disconnect () {}
    observe () {}
    unobserve () {}
  })
})

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-25T11:00:00.000Z'))
  localStorage.clear()
})

afterEach(() => {
  for (const wrapper of wrappers.splice(0)) {
    wrapper.unmount()
  }
  document.body.innerHTML = ''
  vi.useRealTimers()
  vi.restoreAllMocks()
  localStorage.clear()
})

function inputByLabel (label: string) {
  const labeled = document.querySelector(`[aria-label="${CSS.escape(label)}"]`)
  expect(labeled, `aria-label="${label}"`).toBeTruthy()
  const el = labeled!.tagName === 'INPUT' ? labeled! : labeled!.querySelector('input')!
  expect(el, `input inside ${label}`).toBeTruthy()
  return new DOMWrapper(el as HTMLInputElement)
}

function dayButton (date: string) {
  const el = document.querySelector(`[data-v-date="${CSS.escape(date)}"]`)
  expect(el, `day ${date}`).toBeTruthy()
  return new DOMWrapper(el!)
}

function button (label: string) {
  const el = Array.from(document.querySelectorAll('button')).find(el => el.textContent?.trim() === label)
  expect(el, label).toBeTruthy()
  return new DOMWrapper(el!)
}

async function picker (empty = false, extraProps: Record<string, unknown> = {}) {
  const wrapper = mount(DateTimeRangePicker, {
    attachTo: document.body,
    props: {
      'startValue': empty ? DEFAULT_START_TIME : start,
      'endValue': empty ? DEFAULT_END_TIME : end,
      'initialOffset': 60,
      'timespan': true,
      'onUpdate-range': (range: RecordRange): void => {
        void wrapper.setProps({ startValue: range.start, endValue: range.end })
      },
      ...extraProps,
    },
    global: { plugins: [createVuetify()] },
  })
  wrappers.push(wrapper)
  await vi.waitFor(() => expect(document.querySelector('[aria-label="Start time"]')).toBeTruthy())
  return wrapper
}

async function commit (wrapper: Awaited<ReturnType<typeof picker>>) {
  await inputByLabel('End time').trigger('keydown', { key: 'Enter' })
  return { start: wrapper.props().startValue, end: wrapper.props().endValue }
}

describe('Date-time range picker', () => {
  async function openCalendar (wrapper: Awaited<ReturnType<typeof picker>>) {
    await wrapper.get('.range-date-field input').trigger('click')
    await vi.waitFor(() => expect(document.querySelector('.date-range-calendar')).toBeTruthy())
  }

  it('renders the BaSyx card header with UTC offset in the summary and Vuetify range calendar', async () => {
    const wrapper = await picker()
    expect(wrapper.find('.bg-cardHeader').exists()).toBe(true)
    expect(wrapper.get('.range-summary-value').text()).toContain('Nov 19, 2026, 12:00:43.815 → Nov 25, 2026, 12:00:43.815')
    expect(wrapper.get('.range-summary-line').text()).toContain('UTC+01:00')
    expect(wrapper.find('[aria-label="Clear Date range"]').exists()).toBe(true)
    expect(wrapper.text()).not.toContain('Apply range')
    expect(wrapper.text()).not.toContain('Cancel')
    expect(wrapper.findComponent({ name: 'VDatePicker' }).exists()).toBe(false)
    await openCalendar(wrapper)
    expect(wrapper.findComponent({ name: 'VDatePicker' }).exists()).toBe(true)
    expect(document.querySelectorAll('.v-date-picker-month__day--range-start')).toHaveLength(1)
    expect(document.querySelectorAll('.v-date-picker-month__day--range-end')).toHaveLength(1)
    expect(document.querySelectorAll('.v-date-picker-month__day--range-middle')).toHaveLength(5)
  })

  it('discards edits on Escape and commits on Return without opening the calendar', async () => {
    const wrapper = await picker()
    await inputByLabel('End time').setValue('12:00:43.900')
    expect(wrapper.get('.range-summary-value').text()).toContain('.900')
    expect(wrapper.emitted('update-range')!.at(-1)![0]).toEqual({ start, end: '2026-11-25T11:00:43.900Z' })
    await inputByLabel('End time').trigger('keydown', { key: 'Escape' })
    expect(wrapper.emitted('update-range')!.at(-1)![0]).toEqual({ start, end })
    await nextTick()
    expect(inputByLabel('End time').element.value).toBe('12:00:43.815')
    await inputByLabel('End time').setValue('12:00:43.900')
    await inputByLabel('End time').trigger('keydown', { key: 'Enter' })
    expect(wrapper.emitted('update-range')!.at(-1)![0]).toEqual({ start, end: '2026-11-25T11:00:43.900Z' })
    await nextTick()
    expect(wrapper.find('[role="region"]').exists()).toBe(true)
    expect(wrapper.emitted('editing')!.at(-1)).toEqual([false])
  })

  it.each([
    [DEFAULT_START_TIME, DEFAULT_END_TIME],
    ['0001-01-01T00:00:00Z', '9999-12-31T23:59:59Z'],
    ['0001-01-01T00:00:00+00:00', '9999-12-31T23:59:59+00:00'],
    ['1901-01-03T00:00:00.000Z', DEFAULT_END_TIME],
    [DEFAULT_START_TIME, '1901-01-03T00:00:00.000Z'],
  ])('shows the current month and "No timespan selected" for defaults %s / %s', async (startValue, endValue) => {
    const wrapper = mount(DateTimeRangePicker, {
      attachTo: document.body,
      props: { startValue, endValue, initialOffset: 60, timespan: true },
      global: { plugins: [createVuetify()] },
    })
    wrappers.push(wrapper)
    await nextTick()
    await openCalendar(wrapper)
    expect(document.body.textContent).toContain('Nov')
    expect(document.body.textContent).toContain('2026')
    expect(wrapper.get('.range-summary-value').text()).toBe('No timespan selected')
    expect(document.querySelectorAll('.v-date-picker-month__day--selected')).toHaveLength(0)
    expect(wrapper.emitted('update-range')).toBeUndefined()
  })

  it('uses the current year dynamically and the selected offset across New Year', async () => {
    vi.setSystemTime(new Date('2035-12-31T23:30:00.000Z'))
    const wrapper = await picker(true)
    await openCalendar(wrapper)
    expect(document.body.textContent).toContain('Jan')
    expect(document.body.textContent).toContain('2036')
  })

  it('shows "No timespan selected" after Clear range, neutral hint on first click, and blocks invalid inputs', async () => {
    const wrapper = await picker()
    await wrapper.get('[aria-label="Clear Date range"]').trigger('click')
    await nextTick()
    expect(wrapper.get('.range-summary-value').text()).toBe('No timespan selected')
    expect(document.querySelectorAll('.v-date-picker-month__day--selected')).toHaveLength(0)
    expect(wrapper.emitted('editing')!.at(-1)).toEqual([true])

    await openCalendar(wrapper)
    // First day click must NOT mark untouched End date invalid; it shows a neutral prompt instead.
    await dayButton('2026-11-19').trigger('click')
    await nextTick()
    expect(wrapper.text()).toContain('Select an end date')
    expect(wrapper.find('.v-input--error').exists()).toBe(false)
    expect(wrapper.find('.range-general-error').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('End: Enter a valid date')
    expect(wrapper.get('.range-summary-value').classes()).not.toContain('text-error')
    expect(wrapper.emitted('editing')!.at(-1)).toEqual([true])
    expect(wrapper.emitted('update-range')).toBeUndefined()

    // Typing only Start date while End date is empty and untouched also stays neutral (no red End error).
    await inputByLabel('Date range').setValue('2026-11-20')
    await inputByLabel('Date range').trigger('blur')
    await nextTick()
    expect(wrapper.find('.range-general-error').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('End: Enter a valid date')
    expect(wrapper.get('.range-summary-value').classes()).not.toContain('text-error')
    expect(wrapper.text()).toContain('Select an end date')

    // Clicking the same day again selects a full same-day range.
    await dayButton('2026-11-20').trigger('click')
    await nextTick()
    expect(wrapper.props().startValue).toBe('2026-11-19T23:00:00.000Z')
    expect(wrapper.props().endValue).toBe('2026-11-20T22:59:59.999Z')
    expect(wrapper.emitted('editing')!.at(-1)).toEqual([false])
  })

  it('produces identical full-day bounds when two dates are clicked in forward or reversed order', async () => {
    const forward = await picker(true)
    await openCalendar(forward)
    await dayButton('2026-11-14').trigger('click')
    await dayButton('2026-11-15').trigger('click')
    await nextTick()
    const forwardBounds = { start: forward.props().startValue, end: forward.props().endValue }
    forward.unmount()

    const reversed = await picker(true)
    await openCalendar(reversed)
    await dayButton('2026-11-15').trigger('click')
    await dayButton('2026-11-14').trigger('click')
    await nextTick()
    const reversedBounds = { start: reversed.props().startValue, end: reversed.props().endValue }

    expect(reversedBounds).toEqual(forwardBounds)
    expect(Date.parse(reversedBounds.end) - Date.parse(reversedBounds.start)).toBe(2 * 86_400_000 - 1)
  })

  it('shows a range error and blocks execution when typed dates are reversed instead of silently swapping', async () => {
    const wrapper = await picker()
    const before = wrapper.props().startValue
    await inputByLabel('Date range').setValue('2026-11-29 / 2026-11-25')
    await inputByLabel('Date range').trigger('blur')
    await nextTick()
    expect(wrapper.emitted('editing')!.at(-1)).toEqual([true])
    expect(wrapper.text()).toContain('Start must be on or before end.')
    expect(wrapper.get('.range-summary-value').text()).toContain('Invalid timespan')
    expect(wrapper.props().startValue).toBe(before)
  })

  it('preserves exact original strings (microseconds and offset) when Escape cancels an edit', async () => {
    const preciseStart = '2026-01-01T12:23:00.123400+02:00'
    const preciseEnd = '2026-01-02T12:23:00.567800+02:00'
    const wrapper = await picker(false, { startValue: preciseStart, endValue: preciseEnd })
    await button('Today').trigger('click')
    await nextTick()
    expect(wrapper.props().startValue).not.toBe(preciseStart)
    await inputByLabel('Date range').trigger('keydown', { key: 'Escape' })
    await nextTick()
    expect(wrapper.props().startValue).toBe(preciseStart)
    expect(wrapper.props().endValue).toBe(preciseEnd)
  })

  it('surfaces an invalid stored calendar date like 2026-02-29 as an error and blocks execution', async () => {
    const wrapper = await picker(false, { startValue: '2026-02-29T00:00:00Z', endValue: '2026-03-03T00:00:00Z' })
    await nextTick()
    expect(inputByLabel('Date range').element.value).toBe('2026-02-29 / 2026-03-03')
    expect(wrapper.text()).toContain('Enter a valid date')
    expect(wrapper.emitted('editing')!.at(-1)).toEqual([true])
  })

  it('preserves a partial typed edit and its Escape rollback across an Operation refresh', async () => {
    const wrapper = await picker()
    await inputByLabel('Date range').setValue('2026-03 / 2026-11-25')
    await nextTick()
    const lastDraft = wrapper.emitted('draft-change')!.at(-1)![0] as any
    expect(lastDraft.mode).toBe('editing')
    expect(lastDraft.editState.start.date).toBe('2026-03')
    expect(lastDraft.editState.end.date).toBe('2026-11-25')
    expect(lastDraft.editState.rollback).toMatchObject({ start, end })

    // Simulate Auto Sync re-mounting/refreshing with the saved draft.
    wrapper.unmount()
    const refreshed = await picker(false, { savedDraft: { min: null, max: null, incomplete: true, ...lastDraft } })
    await nextTick()
    expect(inputByLabel('Date range').element.value).toBe('2026-03 / 2026-11-25')
    expect(refreshed.emitted('editing')!.at(-1)).toEqual([true])
    await inputByLabel('Date range').trigger('keydown', { key: 'Escape' })
    await nextTick()
    expect(refreshed.props().startValue).toBe(start)
    expect(refreshed.props().endValue).toBe(end)
  })

  it('applies quick ranges with one click and releases the selection on manual edits', async () => {
    const wrapper = await picker(false, { timespan: false })
    const group = wrapper.get('[aria-label="Quick ranges"]')
    expect(group.findAll('button')).toHaveLength(7)
    for (const preset of group.findAll('button')) {
      await preset.trigger('click')
      expect(preset.attributes('aria-pressed')).toBe('true')
      expect(group.findAll('[aria-pressed="true"]')).toHaveLength(1)
    }
    await inputByLabel('Start time').setValue('09:15:00.000')
    expect(group.findAll('[aria-pressed="true"]')).toHaveLength(0)
    await wrapper.setProps({ disabled: true })
    expect(group.findAll('button:disabled')).toHaveLength(7)
  })

  it('preserves UTC instants on offset changes and recalculates calendar presets', async () => {
    vi.setSystemTime(new Date('2026-11-25T11:00:43.815Z'))
    const wrapper = await picker()
    wrapper.getComponent({ name: 'VSelect' }).vm.$emit('update:modelValue', 345)
    await nextTick()
    expect(inputByLabel('Start time').element.value).toBe('16:45:43.815')
    expect(wrapper.props('startValue')).toBe(start)
    expect(wrapper.get('.range-summary-line').text()).toContain('UTC+05:45')
    await commit(wrapper)
    await nextTick()
    await button('Today').trigger('click')
    wrapper.getComponent({ name: 'VSelect' }).vm.$emit('update:modelValue', -210)
    await nextTick()
    const range = await commit(wrapper)
    expect(range.start).toBe('2026-11-25T03:30:00.000Z')
    expect(Math.abs(Date.parse(range.end) - Date.parse('2026-11-25T11:00:43.815Z'))).toBeLessThan(1000)
    expect(button('Today').attributes('aria-pressed')).toBe('true')
  })

  it('always uses 24-hour time, removes AM/PM and saves midnight correctly', async () => {
    const wrapper = await picker()
    expect(wrapper.find('[aria-label="Start AM/PM"]').exists()).toBe(false)
    expect(wrapper.findAllComponents({ name: 'VMaskInput' })).toHaveLength(2)
    expect(wrapper.get('.range-summary-value').text()).not.toContain('PM')
    await inputByLabel('End time').setValue('00:00:43.815')
    expect(wrapper.props().endValue).toBe('2026-11-24T23:00:43.815Z')
    expect(wrapper.get('.range-summary-value').text()).toContain('Nov 25, 2026, 00:00:43.815')
    const count = wrapper.emitted('update-range')!.length
    await inputByLabel('End time').setValue('24:00:43.815')
    expect(wrapper.emitted('update-range')).toHaveLength(count)
    expect(wrapper.emitted('editing')!.at(-1)).toEqual([true])
  })

  it('names the heading and region after the edited argument and ignores wheel scrolling', async () => {
    const wrapper = await picker()
    await wrapper.setProps({ label: 'SecondTimespan' })
    expect(wrapper.get('.range-summary-label').text()).toBe('SecondTimespan')
    expect(document.querySelector('[role="region"][aria-label="Select SecondTimespan"]')).toBeTruthy()
    const hour = inputByLabel('Start time')
    const before = hour.element.value
    const wheel = new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true })
    hour.element.dispatchEvent(wheel)
    await nextTick()
    expect(hour.element.value).toBe(before)
    expect(wheel.defaultPrevented).toBe(false)
    expect(wrapper.emitted('update-range')).toBeUndefined()
  })

  it('handles Vuetify calendar same-day, reversed and month-sync selection', async () => {
    const wrapper = mount(DateRangeCalendar, {
      props: { start: '2026-11-15', stop: '' },
      global: { plugins: [createVuetify()] },
    })
    wrappers.push(wrapper)
    const dp = wrapper.getComponent({ name: 'VDatePicker' })
    // Reversed second click emitted sorted by Vuetify
    dp.vm.$emit('update:modelValue', [new Date(2026, 10, 14), new Date(2026, 10, 15)])
    expect(wrapper.emitted('select')?.at(-1)).toEqual(['2026-11-14', '2026-11-15'])
    // Clicking the same single selected day emits [] from Vuetify -> same-day range
    dp.vm.$emit('update:modelValue', [])
    expect(wrapper.emitted('select')?.at(-1)).toEqual(['2026-11-15', '2026-11-15'])
  })

  it('keeps floating bounds and leaves the other endpoint unbounded', async () => {
    const wrapper = await picker(false, { timespan: false, startValue: '2026-11-19T10:00:00.123400', endValue: '' })
    expect(wrapper.text()).toContain('No offset')
    expect(wrapper.text()).toContain('Unbounded')
    expect(wrapper.emitted('update-range')).toBeUndefined()
    await inputByLabel('Date range').setValue('2026-11-19 / 2026-11-25')
    expect(wrapper.props('startValue')).toBe('2026-11-19T10:00:00.123400')
    expect(wrapper.props('endValue')).toBe('2026-11-25T23:59:59.999')
    await inputByLabel('Date range').setValue('/ 2026-11-25')
    expect(wrapper.props('startValue')).toBe('')
    expect(wrapper.emitted('editing')!.at(-1)).toEqual([false])
    await wrapper.get('[aria-label="Clear Date range"]').trigger('click')
    expect(wrapper.props('endValue')).toBe('')
    expect(wrapper.text()).toContain('Unbounded range')
  })

  it('sets the end to now and starts one hour earlier across midnight in the selected offset', async () => {
    vi.setSystemTime(new Date('2026-11-24T23:15:12.123Z'))
    const wrapper = await picker(true)
    expect(button('−1 h').element.disabled).toBe(true)
    await button('Now').trigger('click')
    expect(inputByLabel('Date range').element.value).toBe('/ 2026-11-25')
    expect(wrapper.emitted('editing')!.at(-1)).toEqual([true])
    await button('−1 h').trigger('click')
    expect(inputByLabel('Date range').element.value).toBe('2026-11-24 / 2026-11-25')
    const { startValue, endValue } = wrapper.props()
    expect(endValue).toMatch(/^2026-11-24T23:15:12\.\d{3}Z$/)
    expect(Date.parse(endValue) - Date.parse(startValue)).toBe(3_600_000)
    await button('−1 h').trigger('click')
    expect(wrapper.props('startValue')).toBe(startValue)
  })

  it('keeps the end set by Now when picking the missing start date', async () => {
    const wrapper = await picker(true)
    await button('Now').trigger('click')
    const time = inputByLabel('End time').element.value
    await openCalendar(wrapper)
    await dayButton('2026-11-24').trigger('click')
    await nextTick()
    expect(inputByLabel('Date range').element.value).toBe('2026-11-24 / 2026-11-25')
    expect(inputByLabel('End time').element.value).toBe(time)
    expect(wrapper.emitted('editing')!.at(-1)).toEqual([false])
  })

  it('preserves the floating end when subtracting an hour and blocks malformed input', async () => {
    const endValue = '2026-01-01T00:15:00.123400'
    const wrapper = await picker(false, { timespan: false, startValue: '', endValue })
    await button('−1 h').trigger('click')
    expect(wrapper.props('startValue')).toBe('2025-12-31T23:15:00.123400')
    expect(wrapper.props('endValue')).toBe(endValue)
    await inputByLabel('Date range').setValue('/')
    await inputByLabel('Date range').trigger('blur')
    expect(inputByLabel('Date range').element.value).toBe('/')
    expect(wrapper.emitted('editing')!.at(-1)).toEqual([true])
    await inputByLabel('Date range').setValue('2025-12-31 / 2026-01-01 / extra')
    expect(wrapper.emitted('editing')!.at(-1)).toEqual([true])
    expect(button('−1 h').element.disabled).toBe(true)
  })

  it('does not use a Timespan placeholder for the one-hour shortcut', async () => {
    await picker(true, { initialOffset: 0 })
    await inputByLabel('Date range').setValue('2026-01-01 / 9999-12-31')
    expect(button('−1 h').element.disabled).toBe(true)
    await inputByLabel('Date range').setValue('/ 0001-01-01')
    await inputByLabel('End time').setValue('01:00:00.000')
    expect(button('−1 h').element.disabled).toBe(true)
  })

  it('preserves actual extreme bounds without Timespan semantics', async () => {
    const wrapper = await picker(true, { timespan: false })
    expect(inputByLabel('Date range').element.value).toContain('0001-01-01')
    expect(inputByLabel('Date range').element.value).toContain('9999')
    expect(wrapper.emitted('editing')!.at(-1)).toEqual([false])
  })

  it('rejects invalid and incomplete times, then pads omitted seconds on blur', async () => {
    const wrapper = await picker()
    const time = inputByLabel('Start time')
    await time.setValue('25:63:01.999')
    expect(wrapper.emitted('editing')!.at(-1)).toEqual([true])
    await time.setValue('09:15')
    await time.trigger('blur')
    expect(wrapper.props('startValue')).toBe('2026-11-19T08:15:00.000Z')
    expect(wrapper.emitted('editing')!.at(-1)).toEqual([false])
  })

  it('keeps the existing instant when assigning an offset to a floating endpoint', async () => {
    const original = '2026-11-19T10:00:00.123400+02:00'
    const wrapper = await picker(false, { timespan: false, startValue: original, endValue: '2026-11-20T10:00:00' })
    wrapper.getComponent({ name: 'VSelect' }).vm.$emit('update:modelValue', 120)
    await nextTick()
    expect(wrapper.props('startValue')).toBe(original)
    expect(wrapper.props('endValue')).toBe('2026-11-20T08:00:00.000Z')
  })

  it('undoes an offset change when Escape is pressed on the closed selector', async () => {
    const startValue = '2026-11-19T10:00:00.123400'
    const wrapper = await picker(false, { timespan: false, startValue, endValue: '' })
    wrapper.getComponent({ name: 'VSelect' }).vm.$emit('update:modelValue', 120)
    await nextTick()
    expect(wrapper.props('startValue')).toBe('2026-11-19T08:00:00.123400Z')
    await inputByLabel('Time zone fixed offset').trigger('keydown', { key: 'Escape' })
    expect(wrapper.props('startValue')).toBe(startValue)
    expect(wrapper.text()).toContain('No offset')
  })

  it('preserves fractional precision when adding and removing an offset', async () => {
    const startValue = '2026-11-19T10:00:00.123400+02:00'
    const endValue = '2026-11-19T10:00:00.123500'
    const wrapper = await picker(false, { timespan: false, startValue, endValue })
    wrapper.getComponent({ name: 'VSelect' }).vm.$emit('update:modelValue', 120)
    await nextTick()
    expect(wrapper.props('endValue')).toBe('2026-11-19T08:00:00.123500Z')
    wrapper.getComponent({ name: 'VSelect' }).vm.$emit('update:modelValue', 'none')
    await nextTick()
    expect(wrapper.props('endValue')).toBe(endValue)
    expect(wrapper.emitted('editing')!.at(-1)).toEqual([false])
  })

  it('falls back to UTC when the local offset would overflow a real Timespan', async () => {
    const wrapper = await picker(false, { initialOffset: 60, endValue: '9999-12-31T23:00:00Z' })
    expect(inputByLabel('Date range').element.value).toContain('9999-12-31')
    expect(inputByLabel('End time').element.value).toBe('23:00:00.000')
    expect(wrapper.emitted('editing')!.at(-1)).toEqual([false])
  })

  it('keeps the original wall time when conversion to UTC would exceed year 9999', async () => {
    const wrapper = await picker(false, { timespan: false, startValue: '', endValue: '9999-12-31T23:59:59-05:00' })
    expect(inputByLabel('Date range').element.value).toContain('9999-12-31')
    expect(inputByLabel('End time').element.value).toBe('23:59:59.000')
    expect(wrapper.emitted('editing')!.at(-1)).toEqual([false])
  })

  it('blocks a definitively reversed pair with only one timezone', async () => {
    const wrapper = await picker(false, { timespan: false, startValue: '2026-11-19T10:00:00Z', endValue: '2025-11-19T10:00:00' })
    expect(wrapper.emitted('editing')!.at(-1)).toEqual([true])
    expect(wrapper.text()).toContain('Start must be on or before end.')
  })
})
