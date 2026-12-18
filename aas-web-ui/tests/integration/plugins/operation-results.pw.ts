// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { expect, test } from '@playwright/test'
import { isElement, isSubmodel, routeBackend, useTestInfrastructure } from '../backendRoutes'
import { openTimeSeriesElement, selectTreeNode } from '../treeNavigation'

test.beforeEach(async ({ page }) => {
  const operation = {
    modelType: 'Operation',
    idShort: 'ReadRecords',
    inputVariables: [{ value: {
      modelType: 'Range',
      idShort: 'Timespan',
      valueType: 'xs:dateTime',
      min: '2026-11-24T09:00:00Z',
      max: '2026-11-24T12:00:00+01:00',
    } }],
    outputVariables: [{ value: { modelType: 'SubmodelElementCollection', idShort: 'Records', value: [] } }],
    inoutputVariables: [],
  }
  await useTestInfrastructure(page)
  await routeBackend(page, isSubmodel, async route => {
    const response = await route.fetch()
    const submodel = await response.json()
    submodel.submodelElements = [...(submodel.submodelElements ?? []).filter((element: { idShort: string }) => element.idShort !== 'ReadRecords'), operation]
    await route.fulfill({ json: submodel })
  })
  await routeBackend(page, isElement('ReadRecords'), route => route.fulfill({ json: operation }))
  await routeBackend(page, isElement('ReadRecords', '/invoke-async'), route => route.fulfill({ status: 405 }))
})

test('ReadRecords results survive tree navigation and paginate without persistence', async ({ page }) => {
  const schema = [
    { modelType: 'Property', idShort: 'time', valueType: 'xs:dateTime' },
    { modelType: 'Property', idShort: 'Temperature', valueType: 'xs:double' },
    { modelType: 'Property', idShort: 'Humidity', valueType: 'xs:double' },
  ]
  await routeBackend(page, isElement('Metadata'), route => route.fulfill({
    json: { modelType: 'SubmodelElementCollection', idShort: 'Metadata', value: [{ modelType: 'SubmodelElementCollection', idShort: 'Record', value: schema }] },
  }))
  await routeBackend(page, isElement('ReadRecords', '/invoke'), route => route.fulfill({
    json: { executionState: 'Completed', success: true, outputArguments: [{ value: {
      modelType: 'SubmodelElementCollection', idShort: 'Records',
      value: Array.from({ length: 25 }, (_, index) => ({
        modelType: 'SubmodelElementCollection', idShort: `Record${index + 1}`,
        value: [
          { ...schema[0], value: new Date(Date.parse('2026-01-01T00:00:00Z') + index * 1000).toISOString() },
          { ...schema[1], value: String(20 + index) },
          { ...schema[2], value: '50' },
        ],
      })),
    } }] },
  }))
  await openTimeSeriesElement(page, 'ReadRecords')
  await expect(page).toHaveURL(/ReadRecords/)
  await expect(page.getByText('2026-11-24T09:00:00Z', { exact: true })).toBeVisible()
  await expect(page.getByText('2026-11-24T12:00:00+01:00', { exact: true })).toBeVisible()
  // Before the first invocation, show the compact definition summary instead of an empty result table.
  await expect(page.getByText('No records returned.', { exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Export CSV', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Execute', exact: true }).click()

  await expect(page.getByLabel('Records (25)', { exact: true })).toBeVisible()
  await expect(page.getByRole('columnheader', { name: 'Temperature', exact: true })).toBeVisible()
  const rows = page.locator('.records-table tbody tr')
  await expect(rows).toHaveCount(10)
  await page.getByRole('columnheader', { name: 'Temperature', exact: true }).click()
  await expect(rows.first()).toContainText('Record1')
  await page.getByRole('columnheader', { name: 'Temperature', exact: true }).press('Enter')
  await expect(rows.first()).toContainText('Record25')
  await page.getByRole('columnheader', { name: 'time', exact: true }).click()
  await expect(rows.first()).toContainText('Record1')
  await page.getByRole('button', { name: 'Next page', exact: true }).click()
  await expect(page.getByText('11–20 of 25 records', { exact: true })).toBeVisible()
  await expect(rows).toHaveCount(10)
  await page.getByRole('button', { name: 'Next page', exact: true }).click()
  await expect(page.getByText('21–25 of 25 records', { exact: true })).toBeVisible()
  await expect(rows).toHaveCount(5)
  await expect(page.getByRole('button', { name: 'Next page', exact: true })).toBeDisabled()

  await page.getByRole('textbox', { name: 'Search records', exact: true }).fill('Record25')
  await expect(rows).toHaveCount(1)
  await expect(page.getByText('1 of 25 records match.', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Next page', exact: true })).toHaveCount(0)
  await page.getByRole('textbox', { name: 'Search records', exact: true }).fill('')
  await expect(rows).toHaveCount(10)
  await page.getByRole('textbox', { name: 'Search records', exact: true }).fill('not-a-record')
  await expect(page.getByText('No records match the search and filters.', { exact: true })).toBeVisible()
  await page.getByRole('textbox', { name: 'Search records', exact: true }).fill('')

  await page.getByRole('button', { name: 'Filter', exact: true }).click()
  await page.getByRole('button', { name: 'Add condition', exact: true }).click()
  await page.getByRole('combobox', { name: 'Column 1', exact: true }).press('ArrowDown')
  await page.getByRole('option', { name: 'Temperature', exact: true }).click()
  await page.getByRole('combobox', { name: 'Operator 1', exact: true }).press('ArrowDown')
  await page.getByRole('option', { name: '≥ is greater than or equal to', exact: true }).click()
  await expect(page.getByRole('combobox', { name: 'Operator 1', exact: true })).toHaveValue('≥ is greater than or equal to')
  // The selected operator must be readable without reopening the menu.
  const selectedOperator = page.locator('.v-select__selection-text', { hasText: '≥ is greater than or equal to' })
  await expect(selectedOperator).toBeVisible()
  expect(await selectedOperator.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
  await page.getByRole('textbox', { name: 'Value 1', exact: true }).fill('40')
  await page.getByRole('button', { name: 'Apply filters', exact: true }).click()
  await expect(rows).toHaveCount(5)
  await expect(page.getByText('5 of 25 records match.', { exact: false })).toBeVisible()

  await page.getByRole('button', { name: 'Columns', exact: true }).click()
  await page.getByRole('checkbox', { name: 'Humidity', exact: true }).uncheck()
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  await expect(page.getByRole('columnheader', { name: /Humidity/ })).toHaveCount(0)

  await page.getByRole('button', { name: 'Export CSV', exact: true }).click()
  // With an active filter, Export defaults to Filtered records while keeping All records selectable.
  await expect(page.getByRole('radio', { name: 'Filtered records (5)', exact: true })).toBeChecked()
  await expect(page.getByRole('radio', { name: 'All records (25)', exact: true })).toBeVisible()
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export 5 records', exact: true }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe('records.csv')
  const stream = await download.createReadStream()
  const chunks: Buffer[] = []
  for await (const chunk of stream) {
    chunks.push(Buffer.from(chunk))
  }
  const csv = Buffer.concat(chunks).toString('utf8')
  expect(csv).toContain('Record25')
  expect(csv).not.toContain('Humidity')
  expect(csv.split('\r\n')).toHaveLength(7)

  await page.getByText('[0] Records', { exact: true }).click()
  await expect(page.getByText(/Temporary, read-only result/)).toBeVisible()
  await expect(page.getByLabel('Records (25)', { exact: true })).toBeVisible()
  await selectTreeNode(page, 'ReadRecords')
  await expect(page.getByLabel('Records (25)', { exact: true })).toBeVisible()

  await page.getByText('[0] Records', { exact: true }).click()
  await expect(page.getByText(/Temporary, read-only result/)).toBeVisible()
  await page.reload({ waitUntil: 'networkidle' })
  await expect(page.getByText(/Temporary, read-only result/)).toHaveCount(0)
  await expect(page.getByLabel('Records (25)', { exact: true })).toHaveCount(0)
})

test('sparse metric records keep the column table and export empty cells for missing metrics', async ({ page }) => {
  const schema = [
    { modelType: 'Property', idShort: 'Time', valueType: 'xs:dateTime' },
    { modelType: 'Property', idShort: 'node_load1', valueType: 'xs:double' },
    { modelType: 'Property', idShort: 'node_memory_MemAvailable_bytes', valueType: 'xs:double', value: '999' },
    { modelType: 'Property', idShort: 'node_memory_MemTotal_bytes', valueType: 'xs:double' },
    { modelType: 'Property', idShort: 'node_network_transmit_bytes_rate5m', valueType: 'xs:double' },
  ]
  await routeBackend(page, isElement('Metadata'), route => route.fulfill({
    json: { modelType: 'SubmodelElementCollection', idShort: 'Metadata', value: [{ modelType: 'SubmodelElementCollection', idShort: 'Record', value: schema }] },
  }))
  const records = Array.from({ length: 25 }, (_, index) => ({
    modelType: 'SubmodelElementCollection', idShort: `Record${String(index + 1).padStart(3, '0')}`,
    value: [
      { modelType: 'Property', idShort: 'Time', valueType: 'xs:dateTime', value: new Date(Date.parse('2026-11-24T09:00:00Z') + index * 300_000).toISOString() },
      { modelType: 'Property', idShort: index % 2 === 0 ? 'node_load1' : 'node_network_transmit_bytes_rate5m', valueType: 'xs:double', value: index % 2 === 0 ? '0.17' : '141783.53703703705' },
    ],
  }))
  await routeBackend(page, isElement('ReadRecords', '/invoke-async'), route => route.fulfill({ status: 405 }))
  await routeBackend(page, isElement('ReadRecords', '/invoke'), route => route.fulfill({
    json: { executionState: 'Completed', success: true, outputArguments: [{ value: { modelType: 'SubmodelElementCollection', idShort: 'Records', value: records } }] },
  }))
  await openTimeSeriesElement(page, 'ReadRecords')
  await expect(page).toHaveURL(/ReadRecords/)
  await page.getByRole('button', { name: 'Execute', exact: true }).click()
  await expect(page.getByLabel('Records (25)', { exact: true })).toBeVisible()
  await expect(page.getByRole('columnheader', { name: 'node_load1', exact: true })).toBeVisible()
  await expect(page.getByRole('columnheader', { name: 'node_network_transmit_bytes_rate5m', exact: true })).toBeVisible()
  await expect(page.getByRole('columnheader', { name: 'node_memory_MemAvailable_bytes', exact: true })).toBeVisible()
  const rows = page.locator('.records-table tbody tr')
  await expect(rows).toHaveCount(10)
  await expect(rows.nth(0).getByLabel('No value')).toHaveCount(3)
  await expect(rows.nth(1).getByLabel('No value')).toHaveCount(3)
  await page.getByRole('textbox', { name: 'Search records', exact: true }).fill('Record002')
  await expect(rows).toHaveCount(1)
  await expect(rows.first()).toContainText('141783.53703703705')
  await page.getByRole('button', { name: 'Export CSV', exact: true }).click()
  await page.getByRole('radio', { name: 'Filtered records (1)', exact: true }).check()
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export 1 record', exact: true }).click()
  const stream = await (await downloadPromise).createReadStream()
  const chunks: Buffer[] = []
  for await (const chunk of stream) {
    chunks.push(Buffer.from(chunk))
  }
  const csv = Buffer.concat(chunks).toString('utf8')
  expect(csv).toContain('"Record002","2026-11-24T09:05:00.000Z","","","","141783.53703703705"')
  expect(csv).not.toContain('(no value)')
})

test('operation actions stay in place as results expand and pagination fits narrow panels', async ({ page }) => {
  const title = 'Temperature and humidity measurements across all production lines'
  const field = { modelType: 'Property', idShort: 'Temperature', valueType: 'xs:double' }
  await routeBackend(page, isElement('Metadata'), route => route.fulfill({ status: 404, json: {} }))
  await routeBackend(page, isElement('ReadRecords', '/invoke'), route => route.fulfill({
    json: { executionState: 'Completed', success: true, outputArguments: [{ value: {
      modelType: 'SubmodelElementCollection', idShort: 'Records', displayName: [{ language: 'en', text: title }],
      value: Array.from({ length: 125 }, (_, index) => ({ modelType: 'SubmodelElementCollection', idShort: `Record${index + 1}`, value: [{ ...field, value: String(index) }] })),
    } }] },
  }))
  await openTimeSeriesElement(page, 'ReadRecords')
  const url = new URL(page.url())
  url.pathname = url.pathname.replace('aasviewer', 'aaseditor')
  await page.goto(url.toString(), { waitUntil: 'networkidle' })
  const execute = page.getByRole('button', { name: 'Execute', exact: true })
  const clear = page.getByRole('button', { name: 'Clear', exact: true })
  const card = page.locator('.v-card').filter({ has: execute }).last()
  const actionOffsets = async () => {
    const top = (await card.boundingBox())!.y
    return Promise.all([clear, execute].map(async button => (await button.boundingBox())!.y - top))
  }
  await expect(clear).toBeVisible()
  const before = await actionOffsets()
  await execute.click()
  const heading = page.getByLabel(`${title} (125)`, { exact: true })
  await expect(heading).toBeVisible()
  await expect.poll(actionOffsets).toEqual(before)
  const panel = page.locator('.operation-records')
  for (const width of [320, 328, 480, 520, 566, 700]) {
    await panel.evaluate((element, value) => {
      (element as HTMLElement).style.width = `${value}px`
    }, width)
    await expect(page.getByRole('button', { name: 'First page' })).toHaveCount(width < 560 ? 0 : 1)
    await expect(panel.getByText('Rows per page', { exact: true })).toBeVisible({ visible: width >= 480 })
    const size = panel.getByRole('combobox', { name: 'Rows per page', exact: true })
    await expect(size).toBeVisible()
    await expect.poll(async () => {
      const selector = (await size.boundingBox())!
      const next = (await panel.getByRole('button', { name: 'Next page' }).boundingBox())!
      return Math.abs(selector.y + selector.height / 2 - next.y - next.height / 2)
    }).toBeLessThan(4)
    const bounds = (await panel.boundingBox())!
    await heading.scrollIntoViewIfNeeded()
    await expect(heading.getByText('125', { exact: true })).toBeInViewport({ ratio: 1 })
    for (const name of ['Previous page', 'Next page']) {
      const button = page.getByRole('button', { name, exact: true })
      await expect(button).toBeVisible()
      await expect.poll(async () => {
        const box = await button.boundingBox()
        return box !== null && box.x >= bounds.x && box.x + box.width <= bounds.x + bounds.width
      }).toBe(true)
    }
  }
  await page.getByRole('button', { name: 'Next page', exact: true }).click()
  await expect(page.getByText('11–20 of 125 records', { exact: true })).toBeVisible()
  await clear.click()
  await expect(panel).toHaveCount(0)
  await expect.poll(actionOffsets).toEqual(before)
})

test('Clear cancels a slow invocation so its late response does not reappear in the operation or output node', async ({ page }) => {
  let releaseInvoke!: () => void
  const invokeGate = new Promise<void>(resolve => {
    releaseInvoke = resolve
  })
  let invokeStarted!: () => void
  const invokeStartedPromise = new Promise<void>(resolve => {
    invokeStarted = resolve
  })
  let invokeFulfilled!: () => void
  const invokeFulfilledPromise = new Promise<void>(resolve => {
    invokeFulfilled = resolve
  })
  await routeBackend(page, isElement('Metadata'), route => route.fulfill({ status: 404, json: {} }))
  await routeBackend(page, isElement('ReadRecords', '/invoke'), async route => {
    invokeStarted()
    await invokeGate
    await route.fulfill({
      json: {
        executionState: 'Completed',
        success: true,
        outputArguments: [{
          value: {
            modelType: 'SubmodelElementCollection',
            idShort: 'Records',
            value: [{
              modelType: 'SubmodelElementCollection',
              idShort: 'Record1',
              value: [{ modelType: 'Property', idShort: 'Temperature', valueType: 'xs:double', value: '25' }],
            }],
          },
        }],
      },
    })
    invokeFulfilled()
  })

  await openTimeSeriesElement(page, 'ReadRecords')
  const url = new URL(page.url())
  url.pathname = url.pathname.replace('aasviewer', 'aaseditor')
  await page.goto(url.toString(), { waitUntil: 'networkidle' })
  await expect(page.getByRole('button', { name: 'Clear', exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Execute', exact: true }).click()
  await invokeStartedPromise
  await page.getByRole('button', { name: 'Clear', exact: true }).click()

  releaseInvoke()
  await invokeFulfilledPromise
  await expect(page.getByText(/Last run/)).toHaveCount(0)
  await expect(page.getByLabel('Records (1)', { exact: true })).toHaveCount(0)

  await page.getByText('[0] Records', { exact: true }).click()
  await expect(page.getByText(/Temporary, read-only result/)).toHaveCount(0)
  await expect(page.getByLabel('Records (1)', { exact: true })).toHaveCount(0)
})

test('toolbar actions stay grouped and filter actions stay visible with two conditions and a validation error at 1366x768', async ({ page }) => {
  const schema = [
    { modelType: 'Property', idShort: 'time', valueType: 'xs:dateTime' },
    { modelType: 'Property', idShort: 'Temperature', valueType: 'xs:double' },
  ]
  await routeBackend(page, isElement('Metadata'), route => route.fulfill({
    json: { modelType: 'SubmodelElementCollection', idShort: 'Metadata', value: [{ modelType: 'SubmodelElementCollection', idShort: 'Record', value: schema }] },
  }))
  await routeBackend(page, isElement('ReadRecords', '/invoke'), route => route.fulfill({
    json: { executionState: 'Completed', success: true, outputArguments: [{ value: {
      modelType: 'SubmodelElementCollection', idShort: 'Records',
      value: [{ modelType: 'SubmodelElementCollection', idShort: 'Record1', value: [
        { ...schema[0], value: '2026-03-01T00:00:00Z' },
        { ...schema[1], value: '25' },
      ] }],
    } }] },
  }))

  await page.setViewportSize({ width: 1366, height: 768 })
  await openTimeSeriesElement(page, 'ReadRecords')
  await page.getByRole('button', { name: 'Execute', exact: true }).click()
  await expect(page.getByLabel('Records (1)', { exact: true })).toBeVisible()

  await expect(page.getByText('Field types:', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Columns', exact: true }).click()
  await expect(page.getByText('xs:double', { exact: true })).toHaveCSS('font-size', '12px')
  await page.getByRole('button', { name: 'Done', exact: true }).click()

  const tempHeader = page.getByRole('columnheader', { name: 'Temperature', exact: true })
  await expect(tempHeader).toHaveClass(/bg-surface-light/)
  await expect(tempHeader).toHaveClass(/text-no-wrap/)

  // At both split-view (566px) and narrow (328px) panel widths, Filter, Columns and Export stay on the same row.
  const panel = page.locator('.operation-records')
  for (const width of [566, 328]) {
    await panel.evaluate((el, value) => {
      (el as HTMLElement).style.width = `${value}px`
    }, width)
    await expect.poll(async () => {
      const positions = await Promise.all(['Filter', 'Columns', 'Export CSV'].map(async name => {
        const box = await page.getByRole('button', { name, exact: true }).boundingBox()
        return box?.y ?? Number.NaN
      }))
      return Math.max(...positions) - Math.min(...positions)
    }).toBeLessThan(2)
  }

  // With two conditions and an impossible calendar date validation error, Clear & Apply remain inside the 768px viewport.
  await panel.evaluate(el => {
    (el as HTMLElement).style.width = '566px'
  })
  await page.getByRole('button', { name: 'Filter', exact: true }).click()
  await page.getByRole('button', { name: 'Add condition', exact: true }).click()
  await page.getByRole('combobox', { name: 'Column 1', exact: true }).press('ArrowDown')
  await page.getByRole('option', { name: 'time', exact: true }).click()
  await page.getByRole('textbox', { name: 'Value 1', exact: true }).fill('2026-02-29T00:00:00Z')
  await expect(page.getByText('Enter a valid date-time with timezone.', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Add condition', exact: true }).click()

  for (const label of ['Clear filters', 'Apply filters']) {
    const btn = page.getByRole('button', { name: label, exact: true })
    await expect(btn).toBeVisible()
    const box = (await btn.boundingBox())!
    expect(box.y + box.height).toBeLessThanOrEqual(768)
  }
  await expect(page.getByRole('button', { name: 'Apply filters', exact: true })).toBeDisabled()

  // Resizing the split view must not discard the open filter draft.
  await panel.evaluate(el => {
    (el as HTMLElement).style.width = '705px'
  })
  await expect(page.getByRole('textbox', { name: 'Value 1', exact: true })).toHaveValue('2026-02-29T00:00:00Z')
  await expect(page.getByRole('textbox', { name: 'Value 2', exact: true })).toBeVisible()
})
