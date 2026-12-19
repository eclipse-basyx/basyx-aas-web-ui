// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { Page } from '@playwright/test'
import { expect, test } from '@playwright/test'
import { normalizeBasePath, toBaseScopedPath } from './basePath'

const basePath = normalizeBasePath(process.env.IT_BASE_PATH ?? '/ui/')
const profile = 'https://basyx.org/aas/API/3/2/RelationshipBasedAccessControl/1.0'
const token = 'a'.repeat(43)

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('basyxInfrastructures', JSON.stringify({
      selectedInfrastructureId: 'invitation-test',
      infrastructures: [{
        id: 'invitation-test', name: 'Invitation test', template: 'full', isDefault: true,
        auth: { securityType: 'Bearer Token', bearerToken: { token: 'test-token' } },
        components: Object.fromEntries(['AASDiscovery', 'AASRegistry', 'SubmodelRegistry', 'AASRepo', 'SubmodelRepo', 'ConceptDescriptionRepo', 'CompanyLookup']
          .map(key => [key, { url: key === 'CompanyLookup' ? '' : location.origin + '/invitation-api' }])),
      }],
    }))
  })
})

test('keeps unavailable invitations generic and blocks unconfigured services', async ({ page }) => {
  let acceptRequests = 0
  await page.route('**/invitation-api/**', async route => {
    if (route.request().url().endsWith('/description')) {
      return route.fulfill({ json: { profiles: [profile] } })
    }
    if (route.request().url().endsWith('/invitations/accept')) {
      acceptRequests++
      return route.fulfill({ status: 404, json: [{ text: 'hidden-resource wrong-recipient' }] })
    }
    return route.fulfill({ json: {} })
  })
  await page.goto(toBaseScopedPath(basePath, 'share-access'), { waitUntil: 'networkidle' })
  await openInvitation(page, 'https://unconfigured.invalid')
  await expect(page.getByRole('main').getByRole('button', { name: 'Accept invitation', exact: true })).toBeDisabled()
  expect(acceptRequests).toBe(0)
  await openInvitation(page, new URL(page.url()).origin + '/invitation-api')
  await page.getByRole('main').getByRole('button', { name: 'Accept invitation', exact: true }).click()
  await expect(page.getByText('This invitation is invalid, expired or already used. Ask the sender for a new link.')).toBeVisible()
  await expect(page.getByText(/hidden-resource|wrong-recipient/)).toHaveCount(0)
})

async function openInvitation (page: Page, service: string): Promise<void> {
  const link = new URL(toBaseScopedPath(basePath, ''), page.url())
  link.hash = '/share-access?' + new URLSearchParams({ token, service, component: 'AASRepo' })
  await page.goto(link.href, { waitUntil: 'networkidle' })
}
