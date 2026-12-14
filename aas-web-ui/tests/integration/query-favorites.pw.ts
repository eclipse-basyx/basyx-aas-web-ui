// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { expect, test } from '@playwright/test'
import { normalizeBasePath } from './basePath'

const basePath = normalizeBasePath(process.env.IT_BASE_PATH ?? '/ui/')

test.beforeEach(async ({ page }) => {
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
  await page.getByRole('button', { name: 'Edit All assets', exact: true }).click()
  await expect(page.getByRole('textbox', { name: 'Favorite name', exact: true })).toHaveValue('All assets')
  await page.getByRole('textbox', { name: 'Favorite name', exact: true }).fill('Renamed assets')
  await page.getByRole('button', { name: 'Update favorite', exact: true }).click()
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('basyxQueryFavorites')!).favorites[0].name)).toBe('Renamed assets')
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await page.getByRole('textbox', { name: 'Search AAS', exact: true }).click()
  await page.getByRole('button', { name: 'Delete Renamed assets', exact: true }).click()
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
  await expect(entry.getByRole('button', { name: 'Edit Unavailable query', exact: true })).toBeVisible()
  await expect(entry.getByRole('button', { name: 'Delete Unavailable query', exact: true })).toBeVisible()
})
