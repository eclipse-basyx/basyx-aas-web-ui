// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { Locator, Page } from '@playwright/test'
import { expect, test } from '@playwright/test'
import { isElement, isSubmodel, routeBackend, useTestInfrastructure } from '../backendRoutes'
import { openTimeSeriesElement, selectTreeNode } from '../treeNavigation'

const timespan = {
  idShort: 'Timespan', modelType: 'Range', valueType: 'xs:dateTime',
  min: '2026-01-01T00:00:00Z', max: '2099-12-31T23:59:59Z',
  semanticId: { type: 'ExternalReference', keys: [{ type: 'GlobalReference', value: 'https://admin-shell.io/idta/TimeSeries/Timespan/1/1' }] },
}
const records = { modelType: 'SubmodelElementCollection', idShort: 'Records', value: [] }
const operation = { idShort: 'ReadRecords', modelType: 'Operation', inputVariables: [{ value: timespan }], outputVariables: [{ value: records }], inoutputVariables: [] }

test.beforeEach(async ({ page }) => {
  await useTestInfrastructure(page)
  // The example environment has no Timespan Operation; inject one into the backend responses only.
  await routeBackend(page, isSubmodel, async route => {
    const response = await route.fetch()
    const submodel = await response.json()
    submodel.submodelElements = [...(submodel.submodelElements ?? []).filter((element: { idShort: string }) => element.idShort !== 'ReadRecords'), operation]
    await route.fulfill({ json: submodel })
  })
  await routeBackend(page, isElement('ReadRecords'), route => route.fulfill({ json: operation }))
})

async function openOperation (page: Page): Promise<void> {
  await openTimeSeriesElement(page, 'ReadRecords')
  await expect(page).toHaveURL(/ReadRecords/)
}

async function enterEditMode (page: Page): Promise<void> {
  const url = new URL(page.url())
  url.pathname = url.pathname.replace('aasviewer', 'aaseditor')
  await page.goto(url.toString(), { waitUntil: 'networkidle' })
  // Fail fast with a clear message if the UI itself did not load. The editor restores the
  // selected Operation from the URL; clicking it again would deselect it.
  await expect(page.getByRole('button', { name: 'AAS Editor' })).toBeVisible()
  await expect(page).toHaveURL(/ReadRecords/)
  await expect(page.getByRole('button', { name: 'Execute', exact: true })).toBeVisible()
}

// WCAG contrast of an element's text over its own and its ancestors' (possibly translucent) backgrounds.
async function contrast (locator: Locator): Promise<number> {
  return locator.evaluate(element => {
    const canvas = document.createElement('canvas')
    canvas.width = 1
    canvas.height = 1
    const context = canvas.getContext('2d', { willReadFrequently: true })!
    const opaque = (color: string) => /^rgb\(/.test(color) || (/^color\(/.test(color) && !color.includes('/')) || /,\s*1\)$/.test(color)
    const layers: string[] = []
    for (let current: Element | null = element; current; current = current.parentElement) {
      const color = getComputedStyle(current).backgroundColor
      layers.unshift(color)
      if (opaque(color)) {
        break
      }
    }
    const paint = (colors: string[]) => {
      context.fillStyle = '#fff'
      context.fillRect(0, 0, 1, 1)
      for (const color of colors) {
        context.fillStyle = color
        context.fillRect(0, 0, 1, 1)
      }
      return Array.from(context.getImageData(0, 0, 1, 1).data.slice(0, 3))
    }
    const luminance = (rgb: number[]) => {
      const [r, g, b] = rgb.map(value => {
        const channel = value / 255
        return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
      })
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
    }
    const background = paint(layers)
    const foreground = paint([...layers, getComputedStyle(element).color])
    const [light, dark] = [luminance(foreground), luminance(background)].toSorted((a, b) => b - a)
    return (light! + 0.05) / (dark! + 0.05)
  })
}

async function checkHeaderAlignment (picker: Locator): Promise<void> {
  const header = picker.locator('.range-summary-line')
  const box = (locator: Locator) => locator.evaluate(el => {
    const { top, bottom, left, right, height } = el.getBoundingClientRect()
    return { top, bottom, left, right, center: top + height / 2 }
  })
  const title = await box(header.locator('.range-summary-label'))
  const subtitle = await box(header.getByRole('status'))
  const chip = await box(header.locator('.v-chip'))
  expect(Math.abs(title.bottom - subtitle.top)).toBeLessThan(1)
  // Narrow panels move the entire action group below the text.
  if (await picker.evaluate(el => el.clientWidth) >= 420) {
    expect(title.right).toBeLessThanOrEqual(chip.left)
    expect(Math.abs((title.top + subtitle.bottom) / 2 - chip.center)).toBeLessThan(1)
  }
  await expect(header.getByRole('button')).toHaveCount(0)
}

async function selectPreset (page: Page, name: string): Promise<void> {
  const button = page.getByRole('group', { name: 'Quick ranges' }).getByRole('button', { name, exact: true })
  await button.click()
  await expect(button).toHaveAttribute('aria-pressed', 'true')
}

test('Editing-disabled runtime keeps Timespan read-only and omits editing instructions', async ({ page }) => {
  test.skip(process.env.IT_ALLOW_EDITING !== 'false', 'Requires a runtime with ALLOW_EDITING=false')
  await openOperation(page)
  const bounds = page.locator('time[datetime]')
  await expect(bounds).toHaveText([timespan.min, timespan.max])
  await expect(page.getByRole('region', { name: 'Select Timespan', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Clear Date range', exact: true })).toHaveCount(0)
  // Invocation is governed separately from input editing; the stored range remains executable.
  await expect(page.getByRole('button', { name: 'Execute', exact: true })).toBeEnabled()

  // Timespan detail node must not instruct the user to edit when editing is disabled.
  await page.getByText('[0] Timespan', { exact: true }).click()
  await expect(bounds).toHaveText([timespan.min, timespan.max])
  await expect(page.getByText(/choose a timespan/i)).toHaveCount(0)

  const url = new URL(page.url())
  url.pathname = url.pathname.replace('aasviewer', 'aaseditor')
  await page.goto(url.toString(), { waitUntil: 'networkidle' })
  await expect(page).not.toHaveURL(/\/aaseditor(?:\?|$)/)
  await expect(page.getByRole('region', { name: 'Select Timespan', exact: true })).toHaveCount(0)
})

test('Timespan picker submits exact bounds, handles reversed clicks, typed validation, keyboard time selection and clear refreshes', async ({ page }) => {
  test.skip(process.env.IT_ALLOW_EDITING === 'false', 'Requires an editing-enabled runtime')
  const inputs: unknown[] = []
  const result = {
    ...records,
    value: [{
      modelType: 'SubmodelElementCollection', idShort: 'Record1',
      value: [{ modelType: 'Property', idShort: 'Temperature', valueType: 'xs:double', value: '21.5' }],
    }],
  }
  await routeBackend(page, isElement('Metadata'), route => route.fulfill({ status: 404, json: {} }))
  await routeBackend(page, isElement('ReadRecords', '/invoke'), async route => {
    inputs.push(route.request().postDataJSON().inputArguments)
    await route.fulfill({ json: { success: true, executionState: 'Completed', outputArguments: [{ value: result }] } })
  })
  await openOperation(page)
  await expect(page.getByRole('region', { name: 'Select Timespan', exact: true })).toHaveCount(0)
  await enterEditMode(page)
  await expect(page.getByRole('region', { name: 'Select Timespan', exact: true })).toBeVisible()
  await page.getByRole('checkbox', { name: 'Run asynchronously' }).uncheck()

  // Displaying shortcuts must preserve the exact initial strings until a preset is selected.
  const shortcuts = page.getByRole('group', { name: 'Quick ranges' })
  await expect(shortcuts.getByRole('button')).toHaveCount(7)
  await expect(shortcuts.getByRole('button', { pressed: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Execute', exact: true }).click()
  await expect.poll(() => inputs.length).toBe(1)
  expect(inputs[0]).toEqual([{ value: timespan }])
  const table = page.locator('.operation-records')
  await expect(table.getByText('21.5', { exact: true })).toBeVisible()

  // Escape in the calendar must undo the partial range, including the original precision and offset.
  const dayButtons = page.locator('.v-date-picker-month__day:not(.v-date-picker-month__day--adjacent) .v-date-picker-month__day-btn')
  await page.getByRole('textbox', { name: 'Date range', exact: true }).click()
  await dayButtons.nth(14).click()
  await expect(page.getByRole('button', { name: 'Execute', exact: true })).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(page.locator('.date-range-calendar')).toBeHidden()
  await expect(page.getByRole('button', { name: 'Execute', exact: true })).toBeEnabled()
  await page.getByRole('button', { name: 'Execute', exact: true }).click()
  await expect.poll(() => inputs.length).toBe(2)
  expect(inputs.pop()).toEqual([{ value: timespan }])

  // Re-selecting a rolling preset recalculates both bounds.
  await selectPreset(page, 'Last 24 hours')
  const firstRange = (await page.locator('.range-summary-value').textContent())!
  await selectPreset(page, 'Last 24 hours')
  await expect(page.locator('.range-summary-value')).not.toHaveText(firstRange)
  await expect(page.locator('.range-summary-line')).toContainText(/UTC[+-]\d{2}:\d{2}/)
  await page.getByRole('button', { name: 'Execute', exact: true }).click()
  await expect.poll(() => inputs.length).toBe(2)
  const presetArg = (inputs[1] as { value: typeof timespan }[])[0].value
  expect(presetArg.modelType).toBe('Range')
  expect(Date.parse(presetArg.max) - Date.parse(presetArg.min)).toBe(86_400_000)

  // Reversed calendar clicks (later day then earlier day) produce the full two-day span, never 1 ms.
  await page.getByRole('button', { name: 'Clear Date range', exact: true }).click()
  await expect(page.locator('.range-summary-value')).toHaveText('No timespan selected')
  await expect(page.getByRole('button', { name: 'Execute', exact: true })).toBeDisabled()
  await page.getByRole('textbox', { name: 'Date range', exact: true }).click()
  await dayButtons.nth(14).click()
  await expect(page.locator('.range-date-field').getByText('Select an end date', { exact: true })).toBeVisible()
  await dayButtons.nth(13).click()
  await expect(page.locator('.date-range-calendar')).toBeHidden()
  await expect(page.getByRole('button', { name: 'Execute', exact: true })).toBeEnabled()
  await page.getByRole('button', { name: 'Execute', exact: true }).click()
  await expect.poll(() => inputs.length).toBe(3)
  await expect(table.getByText('21.5', { exact: true })).toBeVisible()
  const reversedArg = (inputs[2] as { value: typeof timespan }[])[0].value
  expect(Date.parse(reversedArg.max) - Date.parse(reversedArg.min)).toBe(2 * 86_400_000 - 1)

  // Typed reversed dates show a range error and block Execute instead of silently swapping.
  const dates = page.getByRole('textbox', { name: 'Date range', exact: true })
  await page.getByRole('textbox', { name: 'End time' }).fill('151423456')
  await dates.selectText()
  await dates.pressSequentially('2026-12-29 / 2026-12-15')
  await expect(page.getByRole('textbox', { name: 'End time' })).toHaveValue('15:14:23.456')
  await dates.press('Tab')
  await expect(page.getByText('Start must be on or before end.', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Execute', exact: true })).toBeDisabled()

  await dates.fill('2026-02-30 / 2026-03-01')
  await dates.press('Tab')
  await expect(page.getByText(/Enter a valid date range/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Execute', exact: true })).toBeDisabled()

  // The mask supplies separators. A short time gets seconds and milliseconds on blur.
  await selectPreset(page, 'Yesterday')
  const startTime = page.getByRole('textbox', { name: 'Start time', exact: true })
  const endTime = page.getByRole('textbox', { name: 'End time', exact: true })
  await startTime.focus()
  await page.keyboard.type('0403')
  await page.keyboard.press('Tab')
  await expect(startTime).toHaveValue('04:03:00.000')
  await expect(page.locator('.range-summary-value')).toContainText('04:03:00.000')
  await startTime.fill('14:35:10.123')
  await expect(page.locator('.range-summary-value')).toContainText('14:35:10.123')
  await endTime.fill('24:00:00.000')
  await expect(page.getByRole('button', { name: 'Execute', exact: true })).toBeDisabled()
  await endTime.fill('235959999')
  await expect(endTime).toHaveValue('23:59:59.999')
  await expect(page.getByRole('button', { name: 'Execute', exact: true })).toBeEnabled()

  // Both Clear range and operation clear stay blank and blocked after re-selecting the Operation.
  await page.getByRole('button', { name: 'Clear', exact: true }).click()
  await expect(table).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Execute', exact: true })).toBeDisabled()
  await page.getByText('ReadRecords', { exact: true }).first().click()
  await expect(page).not.toHaveURL(/ReadRecords/)
  await selectTreeNode(page, 'ReadRecords')
  await expect(page.getByRole('button', { name: 'Execute', exact: true })).toBeDisabled()
  await expect(page.locator('.range-summary-value')).toHaveText('No timespan selected')
  expect(inputs).toHaveLength(3)
})

test('generic date ranges support floating timestamps, open bounds and an explicit reset', async ({ page }) => {
  test.skip(process.env.IT_ALLOW_EDITING === 'false', 'Requires an editing-enabled runtime')
  const range = { idShort: 'MaintenanceWindow', modelType: 'Range', valueType: 'xs:dateTime', min: '2026-11-24T09:00:00.123456' }
  const example = { ...operation, inputVariables: [{ value: range }], outputVariables: [] }
  await routeBackend(page, isElement('ReadRecords'), route => route.fulfill({ json: example }))
  const inputs: unknown[] = []
  await routeBackend(page, isElement('ReadRecords', '/invoke'), async route => {
    inputs.push(route.request().postDataJSON().inputArguments[0].value)
    await route.fulfill({ json: { success: true, executionState: 'Completed', outputArguments: [] } })
  })
  await openOperation(page)
  await enterEditMode(page)
  const execute = page.getByRole('button', { name: 'Execute', exact: true })
  const dates = page.getByRole('textbox', { name: 'Date range', exact: true })
  await expect(page.getByRole('region', { name: 'Select MaintenanceWindow', exact: true })).toBeVisible()
  await page.getByRole('checkbox', { name: 'Run asynchronously' }).uncheck()
  await execute.click()
  await expect.poll(() => inputs[0]).toEqual(range)
  await dates.fill('2026-11-24 / 2026-11-25')
  await page.getByRole('textbox', { name: 'End time', exact: true }).fill('151423456')
  await dates.fill('/ 2026-11-25')
  await execute.click()
  await expect.poll(() => inputs[1]).toEqual({ modelType: 'Range', valueType: 'xs:dateTime', idShort: 'MaintenanceWindow', max: '2026-11-25T15:14:23.456' })
  await page.getByRole('button', { name: 'Clear Date range', exact: true }).click()
  await expect(execute).toBeEnabled()
  await page.getByRole('button', { name: 'Set end to now' }).press('Enter')
  await page.getByRole('button', { name: 'Set start one hour before end' }).press('Enter')
  await expect(dates).toHaveValue(/^\d{4}-\d{2}-\d{2} \/ \d{4}-\d{2}-\d{2}$/)
  await dates.fill('2026-03')
  await expect(execute).toBeDisabled()
  await selectPreset(page, 'Yesterday')
  await expect(execute).toBeEnabled()
  await expect(page.getByRole('textbox', { name: 'Start time' })).toHaveValue('00:00:00.000')
  await expect(page.getByRole('textbox', { name: 'End time' })).toHaveValue('23:59:59.999')
  await page.getByRole('button', { name: 'Clear', exact: true }).click()
  await expect(dates).toHaveValue('2026-11-24 /')
  await expect(execute).toBeEnabled()
})

for (const theme of ['light', 'dark']) {
  test(`ReadRecords picker and operation actions are readable in the shipped ${theme} theme and adapt to panel widths`, async ({ page }) => {
    test.skip(process.env.IT_ALLOW_EDITING === 'false', 'Requires an editing-enabled runtime')
    await page.addInitScript(theme => localStorage.setItem('theme', theme), theme)
    await page.setViewportSize({ width: 1600, height: 1000 })
    await openOperation(page)
    await enterEditMode(page)
    await expect(page.getByRole('region', { name: 'Select Timespan', exact: true })).toBeVisible()

    const picker = page.locator('.date-time-range')
    await expect(page.locator('.date-range-calendar')).toHaveCount(0)
    await selectPreset(page, 'Last 24 hours')
    await page.getByRole('textbox', { name: 'Date range', exact: true }).click()

    // Shipped palette: no colour overrides. Picker controls AND Clear/Execute must reach WCAG AA (4.5:1).
    // Vuetify transitions the preset foreground and background together. Measure the settled state.
    const selectedPreset = page.getByRole('button', { name: 'Last 24 hours', pressed: true })
    await selectedPreset.evaluate(async el => {
      await Promise.all(el.getAnimations().map(animation => animation.finished))
    })
    const selectedDay = page.locator('.v-date-picker-month__day--range-start .v-btn').first()
    for (const [name, locator] of [
      ['time digits', page.locator('input[aria-label="Start time"]')],
      ['selected day', selectedDay],
      ['start shortcut', page.getByRole('button', { name: 'Set start one hour before end' })],
      ['end shortcut', page.getByRole('button', { name: 'Set end to now' })],
      ['selected preset', selectedPreset],
      ['operation clear', page.getByRole('button', { name: 'Clear', exact: true })],
      ['operation execute', page.getByRole('button', { name: 'Execute', exact: true })],
    ] as const) {
      expect(await contrast(locator), `${theme} ${name}`).toBeGreaterThanOrEqual(4.5)
    }

    await expect(page.getByRole('button', { name: 'Apply range', exact: true })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Cancel', exact: true })).toHaveCount(0)

    // A custom primary still drives the selected-day accent while keeping readable contrast.
    const customPrimary = theme === 'dark' ? '180, 130, 240' : '120, 60, 180'
    const before = await selectedDay.evaluate(element => getComputedStyle(element).backgroundColor)
    await page.addStyleTag({ content: `.v-theme--${theme} { --v-theme-primary: ${customPrimary} !important; }` })
    await expect.poll(() => selectedDay.evaluate(element => getComputedStyle(element).backgroundColor)).not.toBe(before)
    expect(await contrast(selectedDay), `${theme} custom selected day`).toBeGreaterThanOrEqual(4.5)

    await page.getByRole('button', { name: 'Close calendar' }).click()
    await expect(page.locator('.date-range-calendar')).toBeHidden()

    for (const width of [960, 800, 590, 420, 320]) {
      await picker.evaluate((element, width) => {
        (element as HTMLElement).style.width = `${width}px`
      }, width)
      await expect.poll(async () => picker.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
      await expect.poll(async () => (await picker.boundingBox())!.height).toBeLessThan(width < 450 ? 540 : 320)
      await checkHeaderAlignment(picker)
      if (width >= 590) {
        const presets = picker.getByRole('group', { name: 'Quick ranges' }).getByRole('button')
        await expect.poll(() => presets.evaluateAll(buttons => new Set(buttons.map(b => b.getBoundingClientRect().top)).size)).toBe(1)
      }
      for (const name of ['Start time', 'End time']) {
        const input = page.getByRole('textbox', { name, exact: true })
        await expect(input).toBeVisible()
        await expect.poll(async () => input.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
      }
    }

    await picker.evaluate(el => (el as HTMLElement).style.removeProperty('width'))
    await page.getByRole('button', { name: 'Clear Date range', exact: true }).click()
    await checkHeaderAlignment(picker)
    await expect(page.locator('.v-date-picker-month__day--selected')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Execute', exact: true })).toBeDisabled()
  })
}
