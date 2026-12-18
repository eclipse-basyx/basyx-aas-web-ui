// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { Page, Route } from '@playwright/test'
import { expect, test } from '@playwright/test'
import { normalizeBasePath } from './basePath'

const basePath = normalizeBasePath(process.env.IT_BASE_PATH ?? '/ui/')
const backendOrigin = 'http://localhost:8081'
const queryProfiles = [
  'https://basyx.org/aas/API/3/2/AssetAdministrationShellRegistryServiceSpecification/SSP-001',
  'https://basyx.org/aas/API/3/2/AssetAdministrationShellRepositoryServiceSpecification/SSP-001',
]

function mockQueryBackend (page: Page, handlers: {
  onRegistryQuery?: (route: Route) => Promise<void> | void
  onRepositoryQuery?: (route: Route) => Promise<void> | void
} = {}) {
  return page.route(`${backendOrigin}/**`, async route => {
    const resourceType = route.request().resourceType()
    if (resourceType !== 'fetch' && resourceType !== 'xhr') {
      await route.continue()
      return
    }
    const url = new URL(route.request().url())
    if (url.pathname === '/description') {
      await route.fulfill({ json: { profiles: queryProfiles } })
      return
    }
    if (url.pathname === '/query/shell-descriptors' && handlers.onRegistryQuery) {
      await handlers.onRegistryQuery(route)
      return
    }
    if (url.pathname === '/query/shells' && handlers.onRepositoryQuery) {
      await handlers.onRepositoryQuery(route)
      return
    }
    if (url.pathname === '/shell-descriptors' || url.pathname === '/shells') {
      await route.fulfill({
        json: {
          paging_metadata: {},
          result: [{ id: 'urn:aas:default', idShort: 'DefaultAsset', assetInformation: { assetKind: 'Instance', globalAssetId: 'urn:asset:default' } }],
        },
      })
      return
    }
    await route.fulfill({ status: 404, json: {} })
  })
}

test.beforeEach(async ({ page }) => {
  await page.route(`${backendOrigin}/**`, route => {
    const resourceType = route.request().resourceType()
    return resourceType === 'fetch' || resourceType === 'xhr'
      ? route.abort('connectionrefused')
      : route.continue()
  })
  await page.route('**/config/basyx-infra.yml', route => route.fulfill({
    contentType: 'text/yaml',
    body: 'infrastructures:\n  default: test\n  test:\n    name: Favorites test\n    template: mono-all\n    security:\n      type: none\n    components:\n      aasEnvironment:\n        baseUrl: "http://localhost:8081"\n',
  }))
})

test('saved favorites can be edited and deleted with confirmation', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('basyxQueryFavorites', JSON.stringify({
    version: 1,
    favorites: [{ id: 'browser-test', name: 'All assets', target: 'aas-repository', query: { $condition: { $boolean: true } } }],
  })))
  await page.goto(basePath, { waitUntil: 'networkidle' })
  await page.getByRole('textbox', { name: 'Search AAS', exact: true }).click()
  await expect(page.getByText('All assets', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Edit All assets', exact: true }).press('Enter')
  await expect(page.getByRole('textbox', { name: 'Favorite name', exact: true })).toHaveValue('All assets')
  await page.getByRole('textbox', { name: 'Favorite name', exact: true }).fill('Renamed assets')
  await page.getByRole('button', { name: 'Update favorite', exact: true }).click()
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('basyxQueryFavorites')!).favorites[0].name)).toBe('Renamed assets')
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await page.getByRole('textbox', { name: 'Search AAS', exact: true }).click()
  await page.getByRole('button', { name: 'Delete Renamed assets', exact: true }).press('Space')
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(page.getByText('Renamed assets', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Delete Renamed assets', exact: true }).click()
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(page.getByText('No saved query favorites', { exact: true })).toBeVisible()
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('basyxQueryFavorites')!).favorites.length)).toBe(0)
})

test('invalid stored favorites show a recoverable error instead of a crash', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('basyxQueryFavorites', '{broken'))
  await page.goto(basePath, { waitUntil: 'networkidle' })
  await page.getByRole('textbox', { name: 'Search AAS', exact: true }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'Saved query favorites could not be loaded.' })).toBeVisible()
  await expect(page.getByText('No saved query favorites', { exact: true })).toBeVisible()
})

test('unavailable reasons wrap without hiding edit and delete actions', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('basyxQueryFavorites', JSON.stringify({
    version: 1,
    favorites: [{ id: 'unavailable', name: 'Unavailable query', target: 'aas-registry', query: { $condition: { $contains: [{ $field: '$sm#idShort' }, { $strVal: 'Nameplate' }] } } }],
  })))
  await page.goto(basePath, { waitUntil: 'networkidle' })
  await page.getByRole('textbox', { name: 'Search AAS', exact: true }).click()
  const entry = page.getByLabel(/^Unavailable query, unavailable:/)
  await expect(entry).toBeVisible()
  const subtitle = entry.locator('.v-list-item-subtitle')
  await expect.poll(() => subtitle.evaluate(element => element.clientHeight >= element.scrollHeight)).toBe(true)
  await expect(entry.getByRole('button', { name: 'Edit Unavailable query', exact: true })).toBeEnabled()
  await expect(entry.getByRole('button', { name: 'Delete Unavailable query', exact: true })).toBeEnabled()
})

test('updating a running favorite query and cancelling detaches the active chip without overwriting storage', async ({ page }) => {
  const exampleQuery = { $condition: { $contains: [{ $field: '$aasdesc#idShort' }, { $strVal: 'Example' }] } }
  const motorQuery = { $condition: { $contains: [{ $field: '$aasdesc#idShort' }, { $strVal: 'Motor' }] } }
  await mockQueryBackend(page, {
    onRegistryQuery: route => route.fulfill({
      json: { paging_metadata: {}, result: [{ id: 'urn:aas:example', idShort: 'ExampleA' }] },
    }),
  })
  await page.addInitScript(query => localStorage.setItem('basyxQueryFavorites', JSON.stringify({
    version: 1,
    favorites: [{ id: 'fav-example', name: 'Example assets', target: 'aas-registry', query }],
  })), exampleQuery)

  await page.goto(basePath, { waitUntil: 'networkidle' })
  await page.getByRole('textbox', { name: 'Search AAS', exact: true }).click()
  await page.getByLabel('Run Example assets', { exact: true }).click()
  await expect(page.getByText('ExampleA', { exact: true })).toBeVisible()

  await page.getByText('Advanced query', { exact: true }).click()
  await expect(page.getByRole('textbox', { name: 'Favorite name', exact: true })).toHaveValue('Example assets')
  await page.getByRole('textbox', { name: 'Favorite name', exact: true }).fill('Motor assets')
  const editorLines = page.locator('.monaco-editor .view-lines')
  await expect(editorLines).toContainText('Example')
  await editorLines.click()
  await page.keyboard.press('ControlOrMeta+A')
  await page.keyboard.press('Backspace')
  await page.keyboard.insertText(JSON.stringify(motorQuery))
  await expect(page.getByRole('button', { name: 'Update favorite', exact: true })).toBeEnabled()
  await page.getByRole('button', { name: 'Update favorite', exact: true }).click()
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('basyxQueryFavorites')!).favorites[0])).toEqual({
    id: 'fav-example',
    name: 'Motor assets',
    target: 'aas-registry',
    query: motorQuery,
  })
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()

  await page.getByText('Advanced query', { exact: true }).click()
  await expect(page.getByRole('button', { name: 'Update favorite', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Save as favorite', exact: true })).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Favorite name', exact: true })).toHaveValue('')
  await expect(page.locator('.monaco-editor .view-lines')).toContainText('Example')
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('basyxQueryFavorites')!).favorites[0])).toEqual({
    id: 'fav-example',
    name: 'Motor assets',
    target: 'aas-registry',
    query: motorQuery,
  })
})

test('cancelling while a repository query is pending reopens the completed repository query', async ({ page }) => {
  const exampleQuery = { $condition: { $contains: [{ $field: '$aasdesc#idShort' }, { $strVal: 'Example' }] } }
  const sensorsQuery = { $condition: { $contains: [{ $field: '$aas#idShort' }, { $strVal: 'Sensor' }] } }
  let releaseRepository!: () => void
  const repositoryGate = new Promise<void>(resolve => {
    releaseRepository = resolve
  })
  let repositoryRequested!: () => void
  const repositoryRequestedPromise = new Promise<void>(resolve => {
    repositoryRequested = resolve
  })

  await mockQueryBackend(page, {
    onRegistryQuery: route => route.fulfill({
      json: { paging_metadata: {}, result: [{ id: 'urn:aas:example', idShort: 'ExampleA' }] },
    }),
    onRepositoryQuery: async route => {
      repositoryRequested()
      await repositoryGate
      await route.fulfill({
        json: {
          paging_metadata: {},
          result: [
            { id: 'urn:aas:sensor-a', idShort: 'SensorA', assetInformation: { assetKind: 'Instance' } },
            { id: 'urn:aas:sensor-b', idShort: 'SensorB', assetInformation: { assetKind: 'Instance' } },
          ],
        },
      })
    },
  })
  await page.addInitScript(({ example, sensors }) => localStorage.setItem('basyxQueryFavorites', JSON.stringify({
    version: 1,
    favorites: [
      { id: 'fav-example', name: 'Example assets', target: 'aas-registry', query: example },
      { id: 'fav-sensors', name: 'Sensors', target: 'aas-repository', query: sensors },
    ],
  })), { example: exampleQuery, sensors: sensorsQuery })

  await page.goto(basePath, { waitUntil: 'networkidle' })
  await page.getByRole('textbox', { name: 'Search AAS', exact: true }).click()
  await page.getByLabel('Run Example assets', { exact: true }).click()
  await expect(page.getByText('ExampleA', { exact: true })).toBeVisible()

  await page.getByRole('textbox', { name: 'Search AAS', exact: true }).click()
  await page.getByRole('button', { name: 'Edit Sensors', exact: true }).click()
  await expect(page.getByRole('textbox', { name: 'Favorite name', exact: true })).toHaveValue('Sensors')
  await page.getByRole('button', { name: 'Run query', exact: true }).click()
  await repositoryRequestedPromise
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()

  releaseRepository()
  await expect(page.getByText('SensorA', { exact: true })).toBeVisible()
  await expect(page.getByText('SensorB', { exact: true })).toBeVisible()
  await expect(page).toHaveURL(/aasSearchScope=repository/)

  await page.getByText('Advanced query', { exact: true }).click()
  const dialog = page.locator('.v-overlay--active')
  await expect(dialog).toContainText('AAS Repository')
  await expect(page.getByRole('textbox', { name: 'Favorite name', exact: true })).toHaveValue('Sensors')
  await expect(page.locator('.monaco-editor .view-lines')).toContainText('Sensor')
})

test('reloading invalidates a delayed favorite request and lets another favorite run immediately', async ({ page }) => {
  const exampleQuery = { $condition: { $contains: [{ $field: '$aasdesc#idShort' }, { $strVal: 'Example' }] } }
  const sensorsQuery = { $condition: { $contains: [{ $field: '$aas#idShort' }, { $strVal: 'Sensor' }] } }
  let releaseRegistry!: () => void
  const registryGate = new Promise<void>(resolve => {
    releaseRegistry = resolve
  })
  let registryRequested!: () => void
  const registryRequestedPromise = new Promise<void>(resolve => {
    registryRequested = resolve
  })
  let registryFulfilled!: () => void
  const registryFulfilledPromise = new Promise<void>(resolve => {
    registryFulfilled = resolve
  })
  let repositoryCalls = 0

  await mockQueryBackend(page, {
    onRegistryQuery: async route => {
      registryRequested()
      await registryGate
      await route.fulfill({
        json: { paging_metadata: {}, result: [{ id: 'urn:aas:stale', idShort: 'StaleExample' }] },
      })
      registryFulfilled()
    },
    onRepositoryQuery: async route => {
      repositoryCalls += 1
      await route.fulfill({
        json: { paging_metadata: {}, result: [{ id: 'urn:aas:sensor-a', idShort: 'SensorA', assetInformation: { assetKind: 'Instance' } }] },
      })
    },
  })
  await page.addInitScript(({ example, sensors }) => localStorage.setItem('basyxQueryFavorites', JSON.stringify({
    version: 1,
    favorites: [
      { id: 'fav-example', name: 'Example assets', target: 'aas-registry', query: example },
      { id: 'fav-sensors', name: 'Sensors', target: 'aas-repository', query: sensors },
    ],
  })), { example: exampleQuery, sensors: sensorsQuery })

  await page.goto(basePath, { waitUntil: 'networkidle' })
  await page.getByRole('textbox', { name: 'Search AAS', exact: true }).click()
  await page.getByLabel('Run Example assets', { exact: true }).click()
  await registryRequestedPromise

  // While the registry query is actually in flight, running another favorite is visibly disabled while edit/delete stay enabled.
  await page.getByRole('textbox', { name: 'Search AAS', exact: true }).click()
  await expect(page.getByLabel('Run Sensors', { exact: true })).toHaveCount(0)
  const sensorsRow = page.getByLabel('Sensors, query running', { exact: true })
  await expect(sensorsRow).toBeVisible()
  await expect(sensorsRow.getByRole('button', { name: 'Edit Sensors', exact: true })).toBeEnabled()
  await sensorsRow.click()
  expect(repositoryCalls).toBe(0)

  // Reload clears the pending request guard so the repository favorite runs immediately.
  await page.locator('button:has(.mdi-reload)').first().click()
  await expect(page.getByText('DefaultAsset', { exact: true })).toBeVisible()
  // Wait for the previous menu's exit transition before reopening it.
  await expect(page.getByText('Sensors', { exact: true })).toHaveCount(0)

  await page.getByRole('textbox', { name: 'Search AAS', exact: true }).click()
  await expect(page.getByLabel('Run Sensors', { exact: true })).toBeVisible()
  await page.getByLabel('Run Sensors', { exact: true }).click()
  await expect.poll(() => repositoryCalls).toBe(1)
  await expect(page.getByText('SensorA', { exact: true })).toBeVisible()
  await expect(page).toHaveURL(/aasSearchScope=repository/)

  // Late arrival of the invalidated registry query must not overwrite the repository results.
  releaseRegistry()
  await registryFulfilledPromise
  await expect(page.getByText('SensorA', { exact: true })).toBeVisible()
  await expect(page.getByText('StaleExample', { exact: true })).toHaveCount(0)
  await expect(page).toHaveURL(/aasSearchScope=repository/)
})

test('eight favorites keep filter controls visible without scrolling and align titles with filter rows', async ({ page }) => {
  const favorites = Array.from({ length: 8 }, (_, index) => ({
    id: `fav-${index + 1}`,
    name: index === 7 ? 'Favorite with a much longer name to test the menu width' : `Favorite ${index + 1}`,
    target: index % 2 === 0 ? 'aas-registry' : 'aas-repository',
    query: { $condition: { $boolean: true } },
  }))
  await mockQueryBackend(page)
  await page.addInitScript(items => localStorage.setItem('basyxQueryFavorites', JSON.stringify({
    version: 1,
    favorites: items,
  })), favorites)

  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto(basePath, { waitUntil: 'networkidle' })
  const searchInput = page.getByRole('textbox', { name: 'Search AAS', exact: true })
  await searchInput.click()

  const menuList = page.locator('.v-overlay--active .v-list').first()
  await expect(menuList).toBeVisible()
  await expect(page.getByLabel(/^Run Favorite /)).toHaveCount(3)
  const showAll = page.getByText('Show all (8)', { exact: true })
  await expect(showAll).toBeVisible()
  const menuWidth = () => menuList.evaluate(list => list.clientWidth)
  const collapsedWidth = await menuWidth()
  expect(collapsedWidth).toBeLessThanOrEqual(320)
  const firstFavorite = page.getByLabel('Run Favorite 1', { exact: true })
  const firstField = menuList.locator('.v-list-item').filter({ has: page.getByText('AAS ID', { exact: true }) })
  expect(await firstFavorite.evaluate(row => row.clientHeight)).toBe(await firstField.evaluate(row => row.clientHeight))
  await showAll.click()
  await expect(page.getByLabel(/^Run Favorite /)).toHaveCount(8)
  await expect(page.getByTitle(favorites[7].name, { exact: true })).toBeVisible()
  expect(await menuWidth()).toBe(collapsedWidth)
  await page.getByText('Show fewer', { exact: true }).click()
  await expect(showAll).toBeVisible()
  expect(await menuWidth()).toBe(collapsedWidth)

  // Favorite titles align horizontally with filter row titles in the same menu.
  await expect.poll(async () => {
    const favoriteTitle = await page.getByText('Favorite 1', { exact: true }).boundingBox()
    const filterTitle = await page.getByText('AAS ID', { exact: true }).boundingBox()
    return favoriteTitle && filterTitle ? Math.abs(favoriteTitle.x - filterTitle.x) : Number.POSITIVE_INFINITY
  }).toBeLessThan(1)

  // Typing a filter collapses favorites so target switch, operators and advanced editor stay above the fold.
  await searchInput.fill('idShort')
  await expect(page.getByText('Favorites (8)', { exact: true })).toBeVisible()
  await expect(page.getByLabel(/^Run Favorite /)).toHaveCount(0)

  await expect.poll(() => menuList.evaluate(el => el.scrollHeight <= el.clientHeight + 1)).toBe(true)
  for (const text of ['Search in', 'How should ID Short match?', 'contains', 'equals', 'does not equal', 'Advanced Query Language']) {
    const item = menuList.getByText(text, { exact: true })
    await expect(item).toBeVisible()
    await expect.poll(async () => {
      const listBox = await menuList.boundingBox()
      const box = await item.boundingBox()
      return listBox !== null && box !== null && box.y >= listBox.y - 1 && box.y + box.height <= listBox.y + listBox.height + 1
    }).toBe(true)
  }
})

test('copies get unique names, save buttons align with the field and delete shows the target', async ({ page }) => {
  await mockQueryBackend(page)
  await page.addInitScript(() => localStorage.setItem('basyxQueryFavorites', JSON.stringify({
    version: 1,
    favorites: [{ id: 'fav-sensors', name: 'Sensors', target: 'aas-repository', query: { $condition: { $boolean: true } } }],
  })))

  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto(basePath, { waitUntil: 'networkidle' })
  await page.getByRole('textbox', { name: 'Search AAS', exact: true }).click()

  // Delete confirmation follows BaSyx sheet layout and shows target alongside name.
  await page.getByRole('button', { name: 'Delete Sensors', exact: true }).click()
  const deleteSheet = page.getByRole('dialog').locator('.v-sheet')
  await expect(deleteSheet.locator('.bg-cardHeader')).toContainText('Delete query favorite')
  await expect(deleteSheet).toContainText('Delete "Sensors" (AAS Repository)?')
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()

  // New query dialog shows optional placeholder and secondary button height matching footer.
  await page.getByRole('textbox', { name: 'Search AAS', exact: true }).click()
  await page.getByText('Advanced Query Language', { exact: true }).click()
  await expect(page.getByRole('textbox', { name: 'Favorite name', exact: true })).toHaveAttribute('placeholder', 'Favorite name (optional)')
  const name = page.getByRole('textbox', { name: 'Favorite name', exact: true })
  const checkAlignment = async (label: string) => {
    await expect.poll(async () => {
      const field = await name.boundingBox()
      const button = await page.getByRole('button', { name: label, exact: true }).boundingBox()
      const run = await page.getByRole('button', { name: 'Run query', exact: true }).boundingBox()
      return field && button && run
        && Math.abs(button.height - run.height) <= 2
        && Math.abs(button.y + button.height / 2 - field.y - field.height / 2) < 1
    }).toBe(true)
  }
  await checkAlignment('Save as favorite')
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()

  // An unchanged name creates a separate copy and switches editing to it.
  await page.getByRole('textbox', { name: 'Search AAS', exact: true }).click()
  await page.getByRole('button', { name: 'Edit Sensors', exact: true }).click()
  await expect(page.getByRole('textbox', { name: 'Favorite name', exact: true })).toHaveValue('Sensors')
  await checkAlignment('Update favorite')
  await checkAlignment('Save as new favorite')
  await page.getByRole('button', { name: 'Save as new favorite', exact: true }).click()
  await expect(name).toHaveValue('Sensors (copy)')
  await name.fill('Sensors')
  await expect(page.locator('.v-messages')).toContainText('already exists for AAS Repository')
  await expect(page.getByRole('button', { name: 'Update favorite', exact: true })).toBeDisabled()
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('basyxQueryFavorites')!).favorites.map((item: { name: string }) => item.name))).toEqual(['Sensors', 'Sensors (copy)'])
})
