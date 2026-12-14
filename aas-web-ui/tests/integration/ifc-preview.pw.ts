// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { unzipSync } from 'fflate'
import { normalizeBasePath, toBaseScopedPath } from './basePath'

const basePath = normalizeBasePath(process.env.IT_BASE_PATH ?? '/ui/')

test.use({ viewport: { width: 1280, height: 720 } })

test('IFC preview keeps fonts and icons local when viewing element properties', async ({ page, baseURL }) => {
  const archive = readFileSync(new URL('../../../examples/CombinedExample/Infrastructure2/aas/IFCShell.aasx', import.meta.url))
  const [name, model] = Object.entries(unzipSync(archive, { filter: entry => entry.name.endsWith('.ifc') }))[0]
  const file = { modelType: 'File', idShort: 'IFCFile', contentType: 'application/x-step', value: '/' + name }
  const path = '/ifc-api/submodels/dXJuOnNt/submodel-elements/IFCFile'
  const externalRequests: string[] = []

  await page.addInitScript(() => {
    localStorage.setItem('basyxInfrastructures', JSON.stringify({
      selectedInfrastructureId: 'ifc',
      infrastructures: [{
        id: 'ifc', name: 'IFC', template: 'full', isDefault: true,
        components: Object.fromEntries(['AASDiscovery', 'AASRegistry', 'SubmodelRegistry', 'AASRepo', 'SubmodelRepo', 'ConceptDescriptionRepo', 'CompanyLookup']
          .map(key => [key, { url: location.origin + '/ifc-api' }])),
      }],
    }))
  })

  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin !== baseURL) {
      externalRequests.push(url.href)
      return route.abort()
    }
    if (url.pathname === path) {
      return route.fulfill({ json: file })
    }
    if (url.pathname === path + '/attachment') {
      return route.fulfill({ contentType: file.contentType, body: Buffer.from(model) })
    }
    if (url.pathname.startsWith('/ifc-api/')) {
      return route.fulfill({ json: { profiles: [], result: [] } })
    }
    return route.continue()
  })

  await page.goto(toBaseScopedPath(basePath, 'visu?path=' + encodeURIComponent(baseURL + path)))
  await expect(page.locator('bim-view-cube')).toBeAttached({ timeout: 30_000 })

  // Select a pier on the larger bridge once the model has rendered.
  await expect(async () => {
    await page.locator('#ifcContainer canvas').click({ position: { x: 790, y: 272 } })
    await expect(page.getByText('Selected: Element ID: IFCFile')).toBeVisible({ timeout: 1000 })
  }).toPass({ timeout: 15_000 })
  await expect(page.locator('bim-table iconify-icon')).toBeAttached()

  await page.evaluate(async () => {
    const iconify = customElements.get('iconify-icon') as CustomElementConstructor & {
      loadIcon: (name: string) => Promise<unknown>
    }
    await iconify.loadIcon('mdi:missing-icon').catch(() => undefined)
  })
  expect(externalRequests).toEqual([])
  await expect(page.locator('bim-table iconify-icon svg')).toBeAttached()
  await expect(page.getByLabel('That Open Company')).toBeHidden()
})
