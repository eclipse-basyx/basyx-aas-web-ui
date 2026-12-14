// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { Page } from '@playwright/test'
import { expect, test } from '@playwright/test'

const timespan = {
  idShort: 'Timespan', modelType: 'Range', valueType: 'xs:dateTime',
  min: '2026-01-01T00:00:00Z', max: '2099-12-31T23:59:59Z',
  semanticId: { type: 'ExternalReference', keys: [{ type: 'GlobalReference', value: 'https://admin-shell.io/idta/TimeSeries/Timespan/1/1' }] },
}
const operation = { idShort: 'ReadRecords', modelType: 'Operation', inputVariables: [{ value: timespan }], outputVariables: [], inoutputVariables: [] }

test.beforeEach(async ({ page }) => {
  await page.route('**/config/basyx-infra.yml', route => route.fulfill({
    contentType: 'text/yaml',
    body: 'infrastructures:\n  default: test\n  test:\n    name: Picker test\n    template: mono-all\n    security:\n      type: none\n    components:\n      aasEnvironment:\n        baseUrl: "http://localhost:8081"\n',
  }))
  await page.route(url => url.pathname.startsWith('/submodels/') && url.pathname.split('/').length === 3, async route => {
    const response = await route.fetch()
    const submodel = await response.json()
    submodel.submodelElements = [...(submodel.submodelElements ?? []).filter((element: { idShort: string }) => element.idShort !== 'ReadRecords'), operation]
    await route.fulfill({ json: submodel })
  })
  await page.route('**/submodel-elements/ReadRecords', route => route.fulfill({ json: operation }))
})

async function enterEditMode (page: Page) {
  const url = new URL(page.url())
  url.pathname = url.pathname.replace('aasviewer', 'aaseditor')
  await page.goto(url.toString(), { waitUntil: 'networkidle' })
  await page.getByText('ReadRecords', { exact: true }).first().click()
}

test('Editing-disabled runtime keeps Timespan read-only', async ({ page }) => {
  test.skip(process.env.IT_ALLOW_EDITING !== 'false', 'Requires a runtime built with VITE_ALLOW_EDITING=false')
  await page.goto('/', { waitUntil: 'networkidle' })
  await page.getByText('SensorExampleAAS', { exact: true }).first().click()
  await page.getByText('TimeSeries', { exact: true }).first().click()
  await page.getByText('ReadRecords', { exact: true }).first().click()
  await expect(page.getByRole('region', { name: 'Select range', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'execute', exact: true })).toHaveCount(0)
  const url = new URL(page.url())
  url.pathname = '/aaseditor'
  await page.goto(url.toString(), { waitUntil: 'networkidle' })
  await expect(page).not.toHaveURL(/\/aaseditor(?:\?|$)/)
  await expect(page.getByRole('region', { name: 'Select range', exact: true })).toHaveCount(0)
})

test('Timespan Range uses the shared picker and submits min/max without rewriting initial bounds', async ({ page }) => {
  const inputs: unknown[] = []
  await page.route('**/ReadRecords/invoke', async route => {
    inputs.push(route.request().postDataJSON().inputArguments)
    await route.fulfill({ json: { success: true, executionState: 'Completed', outputArguments: [] } })
  })
  await page.goto('/', { waitUntil: 'networkidle' })
  await page.getByText('SensorExampleAAS', { exact: true }).first().click()
  await page.getByText('TimeSeries', { exact: true }).first().click()
  await page.getByText('ReadRecords', { exact: true }).first().click()
  await expect(page.getByRole('region', { name: 'Select range', exact: true })).toHaveCount(0)
  await enterEditMode(page)
  await expect(page.getByRole('region', { name: 'Select range', exact: true })).toBeVisible()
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
})

for (const theme of ['light', 'dark']) {
  test(`ReadRecords picker inherits the ${theme} UI theme`, async ({ page }) => {
    await page.addInitScript(theme => localStorage.setItem('theme', theme), theme)
    await page.goto('/', { waitUntil: 'networkidle' })
    await page.getByText('SensorExampleAAS', { exact: true }).first().click()
    await page.getByText('TimeSeries', { exact: true }).first().click()
    await page.getByText('ReadRecords', { exact: true }).first().click()
    await enterEditMode(page)
    await expect(page.getByRole('region', { name: 'Select range', exact: true })).toBeVisible()
    const picker = page.locator('.read-records-range')
    // A custom primary/contrast pair must work too, not just the shipped palette.
    await page.addStyleTag({ content: `.v-theme--${theme} { --v-theme-primary: 120, 60, 180 !important; --v-theme-on-primary: 250, 240, 230 !important; }` })
    await expect(page.getByRole('button', { name: 'Clear range', exact: true })).toHaveCSS('background-color', 'rgb(120, 60, 180)')
    await expect(page.getByRole('button', { name: 'Clear range', exact: true })).toHaveCSS('color', 'rgb(250, 240, 230)')
    await expect(page.getByRole('button', { name: 'Apply range', exact: true })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Cancel', exact: true })).toHaveCount(0)
    await expect(page.locator('.calendar-marker').first()).toHaveCSS('background-color', 'rgb(120, 60, 180)')
    await expect(page.locator('.calendar-marker').first()).toHaveCSS('color', 'rgb(250, 240, 230)')
    const surface = await picker.evaluate(element => {
      const style = getComputedStyle(element)
      const color = (name: string) => `rgb(${style.getPropertyValue(name).split(',').map(value => value.trim()).join(', ')})`
      return { background: color('--v-theme-surface'), foreground: color('--v-theme-on-surface') }
    })
    await expect(picker).toHaveCSS('background-color', surface.background)
    await expect(page.locator('.range-date-field input').first()).toHaveCSS('color', surface.foreground)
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
