// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { Locator, Page } from '@playwright/test'
import { expect, test } from '@playwright/test'
import { isElement, isSubmodel, routeBackend, useTestInfrastructure } from '../backendRoutes'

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
  await page.goto('/', { waitUntil: 'networkidle' })
  await page.getByText('SensorExampleAAS', { exact: true }).first().click()
  await page.getByText('TimeSeries', { exact: true }).first().click()
  await page.getByText('ReadRecords', { exact: true }).first().click()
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

test('Editing-disabled runtime keeps Timespan read-only', async ({ page }) => {
  test.skip(process.env.IT_ALLOW_EDITING !== 'false', 'Requires a runtime with ALLOW_EDITING=false')
  await openOperation(page)
  // Wait for the read-only summary before asserting that editing controls are absent.
  const summary = page.getByRole('status').filter({ hasText: `${timespan.min} → ${timespan.max}` })
  await expect(summary).toBeVisible()
  await expect(page.getByRole('region', { name: 'Select Timespan', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Clear range', exact: true })).toHaveCount(0)
  // Invocation is governed separately from input editing; the stored range remains executable.
  await expect(page.getByRole('button', { name: 'execute', exact: true })).toBeEnabled()
  const url = new URL(page.url())
  url.pathname = url.pathname.replace('aasviewer', 'aaseditor')
  await page.goto(url.toString(), { waitUntil: 'networkidle' })
  await expect(page).not.toHaveURL(/\/aaseditor(?:\?|$)/)
  await expect(page.getByRole('region', { name: 'Select Timespan', exact: true })).toHaveCount(0)
})

test('Timespan Range uses the shared picker and submits min/max without rewriting initial bounds', async ({ page }) => {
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
  await page.getByRole('button', { name: 'execute', exact: true }).click()
  await expect.poll(() => inputs.length).toBe(1)
  expect(inputs[0]).toEqual([{ value: timespan }])
  await page.getByRole('button', { name: 'Last 24 hours', exact: true }).click()
  await page.getByRole('button', { name: 'execute', exact: true }).click()
  await expect.poll(() => inputs.length).toBe(2)
  const argument = (inputs[1] as { value: typeof timespan }[])[0].value
  expect(argument.modelType).toBe('Range')
  expect(Date.parse(argument.max) - Date.parse(argument.min)).toBe(86_400_000)
  expect(inputs[1]).toHaveLength(1)
  await page.getByRole('button', { name: 'Clear range', exact: true }).click()
  await expect(page.getByRole('button', { name: 'execute', exact: true })).toBeDisabled()
  // Re-selecting fetches a fresh copy of the same Operation; the cleared draft must stay blank and blocked.
  await page.getByText('ReadRecords', { exact: true }).first().click()
  await expect(page).not.toHaveURL(/ReadRecords/)
  await page.getByText('ReadRecords', { exact: true }).first().click()
  await expect(page.getByRole('button', { name: 'execute', exact: true })).toBeDisabled()
  await expect(page.locator('.calendar-marker')).toHaveCount(0)
  expect(inputs).toHaveLength(2)
})

for (const theme of ['light', 'dark']) {
  test(`ReadRecords picker is readable in the shipped ${theme} theme`, async ({ page }) => {
    test.skip(process.env.IT_ALLOW_EDITING === 'false', 'Requires an editing-enabled runtime')
    await page.addInitScript(theme => localStorage.setItem('theme', theme), theme)
    await openOperation(page)
    await enterEditMode(page)
    await expect(page.getByRole('region', { name: 'Select Timespan', exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Last 24 hours', exact: true }).click()
    const picker = page.locator('.read-records-range')
    // Shipped palette: no colour overrides. Text must reach WCAG AA (4.5:1).
    for (const [name, locator] of [
      ['time digits', page.getByRole('combobox', { name: 'Start hour' })],
      ['selected day', page.locator('.calendar-marker').first()],
      ['Clear range', page.getByRole('button', { name: 'Clear range', exact: true })],
      ['selected preset', page.locator('.range-preset.selected')],
    ] as const) {
      expect(await contrast(locator), `${theme} ${name}`).toBeGreaterThanOrEqual(4.5)
    }
    await expect(page.getByRole('button', { name: 'Apply range', exact: true })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Cancel', exact: true })).toHaveCount(0)
    const surface = await picker.evaluate(element => {
      const style = getComputedStyle(element)
      const color = (name: string) => `rgb(${style.getPropertyValue(name).split(',').map(value => value.trim()).join(', ')})`
      return { background: color('--v-theme-surface'), foreground: color('--v-theme-on-surface') }
    })
    await expect(picker).toHaveCSS('background-color', surface.background)
    await expect(page.locator('.range-date-field input').first()).toHaveCSS('color', surface.foreground)
    // A custom primary must still drive the accent while keeping readable contrast.
    const before = await page.locator('.calendar-marker').first().evaluate(element => getComputedStyle(element).backgroundColor)
    await page.addStyleTag({ content: `.v-theme--${theme} { --v-theme-primary: 120, 60, 180 !important; }` })
    await expect.poll(() => page.locator('.calendar-marker').first().evaluate(element => getComputedStyle(element).backgroundColor)).not.toBe(before)
    expect(await contrast(page.locator('.calendar-marker').first()), `${theme} custom selected day`).toBeGreaterThanOrEqual(4.5)

    await page.setViewportSize({ width: 1600, height: 1000 })
    await picker.evaluate(element => {
      (element as HTMLElement).style.width = '1200px'
    })
    const calendar = page.locator('.date-range-calendar')
    const times = page.locator('.range-time-rows')
    const presets = page.locator('.range-preset')
    const expectFixedPresetHeight = async () => {
      for (const preset of await presets.all()) {
        await expect(preset).toHaveCSS('height', '44px')
        expect((await preset.boundingBox())!.height).toBe(44)
      }
    }
    await expectFixedPresetHeight()
    await expect.poll(async () => {
      const left = await calendar.boundingBox()
      const right = await times.boundingBox()
      return right!.x >= left!.x + left!.width
    }).toBe(true)
    // Narrow panel inside a wide viewport: container width, not viewport width.
    await picker.evaluate(element => {
      (element as HTMLElement).style.width = '700px'
    })
    await expect.poll(async () => {
      const top = await calendar.boundingBox()
      const bottom = await times.boundingBox()
      return bottom!.y >= top!.y + top!.height
    }).toBe(true)
    await expectFixedPresetHeight()
    await picker.evaluate(element => {
      (element as HTMLElement).style.width = '320px'
    })
    await expect.poll(async () => {
      const box = await times.boundingBox()
      const panel = await picker.boundingBox()
      return box!.x + box!.width <= panel!.x + panel!.width
    }).toBe(true)
    await expectFixedPresetHeight()
    await page.getByRole('button', { name: 'Clear range', exact: true }).click()
    await expect(page.locator('.calendar-marker')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'execute', exact: true })).toBeDisabled()
  })
}
