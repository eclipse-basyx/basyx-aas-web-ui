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
const operation = { idShort: 'ReadRecords', modelType: 'Operation', inputVariables: [{ value: timespan }], outputVariables: [], inoutputVariables: [] }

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
  await expect(page.getByRole('button', { name: 'execute', exact: true })).toBeVisible()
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

async function selectPreset (page: Page, name: string): Promise<void> {
  const presetBtn = page.locator('.range-preset', { hasText: name })
  if (await presetBtn.isVisible()) {
    await presetBtn.click()
    return
  }
  const presetSelect = page.locator('.range-preset-select .v-field')
  await presetSelect.click()
  await page.getByRole('option', { name, exact: true }).click()
}

test('Editing-disabled runtime keeps Timespan read-only and omits editing instructions', async ({ page }) => {
  test.skip(process.env.IT_ALLOW_EDITING !== 'false', 'Requires a runtime with ALLOW_EDITING=false')
  await openOperation(page)
  const summary = page.getByRole('status').filter({ hasText: `${timespan.min} → ${timespan.max}` })
  await expect(summary).toBeVisible()
  await expect(page.getByRole('region', { name: 'Select Timespan', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Clear range', exact: true })).toHaveCount(0)
  // Invocation is governed separately from input editing; the stored range remains executable.
  await expect(page.getByRole('button', { name: 'execute', exact: true })).toBeEnabled()

  // Timespan detail node must not instruct the user to edit when editing is disabled.
  await page.getByText('[0] Timespan', { exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: `${timespan.min} → ${timespan.max}` })).toBeVisible()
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
  await routeBackend(page, isElement('ReadRecords', '/invoke'), async route => {
    inputs.push(route.request().postDataJSON().inputArguments)
    await route.fulfill({ json: { success: true, executionState: 'Completed', outputArguments: [] } })
  })
  await openOperation(page)
  await expect(page.getByRole('region', { name: 'Select Timespan', exact: true })).toHaveCount(0)
  await enterEditMode(page)
  await expect(page.getByRole('region', { name: 'Select Timespan', exact: true })).toBeVisible()
  await page.getByRole('checkbox', { name: 'Run asynchronously' }).uncheck()

  // Untouched initial bounds are submitted unchanged.
  await page.getByRole('button', { name: 'execute', exact: true }).click()
  await expect.poll(() => inputs.length).toBe(1)
  expect(inputs[0]).toEqual([{ value: timespan }])

  // Preset submits a 24h range and displays UTC offset in summary.
  await selectPreset(page, 'Last 24 hours')
  await expect(page.locator('.range-summary-value')).toContainText(/UTC[+-]\d{2}:\d{2}/)
  await page.getByRole('button', { name: 'execute', exact: true }).click()
  await expect.poll(() => inputs.length).toBe(2)
  const presetArg = (inputs[1] as { value: typeof timespan }[])[0].value
  expect(presetArg.modelType).toBe('Range')
  expect(Date.parse(presetArg.max) - Date.parse(presetArg.min)).toBe(86_400_000)

  // Reversed calendar clicks (later day then earlier day) produce the full two-day span, never 1 ms.
  await page.getByRole('button', { name: 'Clear range', exact: true }).click()
  await expect(page.locator('.range-summary-value')).toHaveText('No timespan selected')
  await expect(page.getByRole('button', { name: 'execute', exact: true })).toBeDisabled()
  const dayButtons = page.locator('.v-date-picker-month__day:not(.v-date-picker-month__day--adjacent) .v-date-picker-month__day-btn')
  await dayButtons.nth(14).click()
  await expect(page.getByText('Select an end date', { exact: true })).toBeVisible()
  await dayButtons.nth(13).click()
  await expect(page.getByRole('button', { name: 'execute', exact: true })).toBeEnabled()
  await page.getByRole('button', { name: 'execute', exact: true }).click()
  await expect.poll(() => inputs.length).toBe(3)
  const reversedArg = (inputs[2] as { value: typeof timespan }[])[0].value
  expect(Date.parse(reversedArg.max) - Date.parse(reversedArg.min)).toBe(2 * 86_400_000 - 1)

  // Typed reversed dates show a range error and block Execute instead of silently swapping.
  const startDateInput = page.locator('.range-date-field input').first()
  const endDateInput = page.locator('.range-date-field input').nth(1)
  await startDateInput.fill('2026-12-29')
  await startDateInput.press('Tab')
  await expect(page.getByText('Start must be on or before end.', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'execute', exact: true })).toBeDisabled()

  // Invalid date error keeps Start and End date inputs top-aligned and the arrow centered.
  await startDateInput.fill('2026-02-30')
  await startDateInput.press('Tab')
  const startBox = (await startDateInput.boundingBox())!
  const endBox = (await endDateInput.boundingBox())!
  expect(Math.abs(startBox.y - endBox.y)).toBeLessThan(2)

  // Keyboard paths in Vuetify v-autocomplete time control:
  // 1) Click + type "4" + Enter commits "04", closes the menu, and Tabbing away keeps "04" (never resets to "00").
  await selectPreset(page, 'Today')
  const startHour = page.locator('input[aria-label="Start hour"]')
  const startMinute = page.locator('input[aria-label="Start minute"]')
  const startSecond = page.locator('input[aria-label="Start second"]')
  await startHour.click()
  await page.keyboard.type('4')
  await page.keyboard.press('Enter')
  await expect(startHour).toHaveValue('04')
  await expect(startHour).toHaveAttribute('aria-expanded', 'false')
  await page.keyboard.press('Tab')
  await expect(startHour).toHaveValue('04')
  await expect(startMinute).toBeFocused()
  await page.keyboard.type('3')
  await page.keyboard.press('Tab')
  await expect(startMinute).toHaveValue('03')
  await expect(startSecond).toBeFocused()
  await expect(page.locator('.range-summary-value')).toContainText('04:03:00.000')

  // 2) Typing a 2-digit hour overwrites immediately and auto-advances into minutes.
  await startHour.click()
  await page.keyboard.type('14')
  await expect(startHour).toHaveValue('14')
  await expect(startMinute).toBeFocused()
  await page.keyboard.type('35')
  await expect(startMinute).toHaveValue('35')
  await expect(page.locator('.range-summary-value')).toContainText('14:35:00.000')

  // 3) ArrowDown + ArrowDown + Enter via keyboard commits the focused option, not 00.
  await selectPreset(page, 'Today')
  await startHour.click()
  await expect(page.getByRole('option', { name: '01', exact: true })).toBeVisible()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(startHour).not.toHaveValue('00')

  // Both Clear range and footer clear stay blank and blocked after re-selecting the Operation.
  await page.getByRole('button', { name: 'clear', exact: true }).click()
  await expect(page.getByRole('button', { name: 'execute', exact: true })).toBeDisabled()
  await page.getByText('ReadRecords', { exact: true }).first().click()
  await expect(page).not.toHaveURL(/ReadRecords/)
  await selectTreeNode(page, 'ReadRecords')
  await expect(page.getByRole('button', { name: 'execute', exact: true })).toBeDisabled()
  await expect(page.locator('.range-summary-value')).toHaveText('No timespan selected')
  expect(inputs).toHaveLength(3)
})

for (const theme of ['light', 'dark']) {
  test(`ReadRecords picker and footer actions are readable in the shipped ${theme} theme and adapt to panel widths`, async ({ page }) => {
    test.skip(process.env.IT_ALLOW_EDITING === 'false', 'Requires an editing-enabled runtime')
    await page.addInitScript(theme => localStorage.setItem('theme', theme), theme)
    await page.setViewportSize({ width: 1600, height: 1000 })
    await openOperation(page)
    await enterEditMode(page)
    await expect(page.getByRole('region', { name: 'Select Timespan', exact: true })).toBeVisible()

    const picker = page.locator('.read-records-range')
    // Wide panel: 44px quick-range buttons and side-by-side calendar + time controls.
    await picker.evaluate(element => {
      (element as HTMLElement).style.width = '1200px'
    })
    await expect(page.locator('.range-preset').first()).toBeVisible()
    await selectPreset(page, 'Last 24 hours')

    // Shipped palette: no colour overrides. Picker controls AND footer Clear/Execute must reach WCAG AA (4.5:1).
    const selectedDay = page.locator('.v-date-picker-month__day--range-start .v-btn').first()
    for (const [name, locator] of [
      ['time digits', page.locator('input[aria-label="Start hour"]')],
      ['selected day', selectedDay],
      ['Clear range', page.getByRole('button', { name: 'Clear range', exact: true })],
      ['selected preset', page.locator('.range-preset.selected')],
      ['footer clear', page.getByRole('button', { name: 'clear', exact: true })],
      ['footer execute', page.getByRole('button', { name: 'execute', exact: true })],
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

    // Wide panel preserves 44px quick-range buttons and side-by-side layout.
    const presets = page.locator('.range-preset')
    for (const preset of await presets.all()) {
      expect((await preset.boundingBox())!.height).toBe(44)
    }
    const calendar = page.locator('.date-range-calendar')
    const times = page.locator('.range-time-rows')
    await expect.poll(async () => {
      const left = await calendar.boundingBox()
      const right = await times.boundingBox()
      return left !== null && right !== null && right.x >= left.x + left.width
    }).toBe(true)

    // Narrow panel (590px split-view width): compact preset select replaces tall preset list, time controls stack below calendar.
    await picker.evaluate(element => {
      (element as HTMLElement).style.width = '590px'
    })
    await expect(page.locator('.range-preset-select')).toBeVisible()
    await expect(page.locator('.range-preset')).toHaveCount(0)
    await expect.poll(async () => {
      const top = await calendar.boundingBox()
      const bottom = await times.boundingBox()
      return top !== null && bottom !== null && bottom.y >= top.y + top.height - 2
    }).toBe(true)

    // 320px panel: time controls stay within panel bounds without horizontal overflow.
    await picker.evaluate(element => {
      (element as HTMLElement).style.width = '320px'
    })
    await expect.poll(async () => {
      const box = await times.boundingBox()
      const panel = await picker.boundingBox()
      return box !== null && panel !== null && box.x + box.width <= panel.x + panel.width + 2
    }).toBe(true)

    await page.getByRole('button', { name: 'Clear range', exact: true }).click()
    await expect(page.locator('.v-date-picker-month__day--selected')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'execute', exact: true })).toBeDisabled()
  })
}
