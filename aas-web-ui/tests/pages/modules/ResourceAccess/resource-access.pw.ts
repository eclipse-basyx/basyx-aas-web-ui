// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { Page } from '@playwright/test'
import { expect, test } from '@playwright/test'
import { normalizeBasePath, toBaseScopedPath } from '../../../integration/basePath'

const basePath = normalizeBasePath(process.env.IT_BASE_PATH ?? '/ui/')
const profile = 'https://basyx.org/aas/API/3/2/RelationshipBasedAccessControl/1.0'
const issuer = 'https://issuer.example'
const object = { type: 'aas', id: 'urn:aas' }

test.beforeEach(async ({ page }) => {
  await seedSecuredInfrastructure(page)
})

test('does not expose sharing or call access APIs without the profile', async ({ page }) => {
  const accessRequests: string[] = []
  await page.route('**/rebac-api/**', async route => {
    if (route.request().url().includes('/$access')) {
      accessRequests.push(route.request().url())
    }
    await route.fulfill({ json: { profiles: [] } })
  })
  await page.goto(toBaseScopedPath(basePath, 'modules/resourceaccess'), { waitUntil: 'networkidle' })
  await expect(page.getByText(/Sharing is not available on the connected services/)).toBeVisible()
  await expect(page.getByRole('tab', { name: 'Resources' })).toHaveCount(0)
  expect(accessRequests).toEqual([])
})

for (const width of [1280, 390]) {
  test(`shares an individual AAS at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    let revision = 1
    let grants: Array<Record<string, unknown>> = [{ relation: 'owner', subjectType: 'user', issuer, subject: 'admin' }]
    let rejectNextChange = false

    await page.route('**/rebac-api/**', async route => {
      const request = route.request()
      const path = new URL(request.url()).pathname
      if (path.endsWith('/description')) {
        return route.fulfill({ json: { profiles: [profile] } })
      }
      if (!path.includes('/$access')) {
        return route.fulfill({ json: {} })
      }
      expect(path).toContain('/shells/dXJuOmFhcw/$access')
      expect(request.headers().authorization).toMatch(/ test-token$/)
      if (path.endsWith('/$access/effective')) {
        return route.fulfill({ json: { object, rights: [{ action: 'read', source: 'rebac' }, { action: 'manage', source: 'rebac' }] } })
      }
      if (path.endsWith('/$access/invitations')) {
        return route.fulfill({ json: { invitations: [] } })
      }
      if (request.method() === 'GET') {
        return route.fulfill({ json: { object, revision, grants }, headers: { ETag: `"${revision}"` } })
      }
      expect(path.endsWith('/$access/grants') && request.method() === 'PUT').toBe(true)
      expect(request.headers()['if-match']).toBe(`"${revision}"`)
      if (rejectNextChange) {
        rejectNextChange = false
        revision++
        return route.fulfill({ status: 412, json: [{ code: '412', text: 'stale access revision' }] })
      }
      grants = request.postDataJSON().grants
      revision++
      return route.fulfill({ json: { object, revision, grants }, headers: { ETag: `"${revision}"` } })
    })

    await page.goto(toBaseScopedPath(basePath, 'modules/resourceaccess'), { waitUntil: 'networkidle' })
    await expect(page.getByRole('main').getByText('Access Management', { exact: true })).toBeVisible()
    await page.getByRole('textbox', { name: 'AAS ID', exact: true }).fill('urn:aas')
    await page.getByRole('button', { name: 'Share', exact: true }).click()

    const dialog = page.getByRole('dialog').last()
    await expect(dialog.getByText('Share Asset Administration Shell')).toBeVisible()
    await expect(dialog.getByText('Manage access', { exact: true })).toBeVisible()
    await expect(dialog.getByText('admin', { exact: true })).toBeVisible()

    await dialog.getByRole('textbox', { name: 'Identity provider (issuer)' }).fill(issuer)
    await dialog.getByRole('textbox', { name: 'User ID', exact: true }).fill('reader')
    await dialog.getByRole('button', { name: 'Share', exact: true }).click()
    await expect(page.getByText('Shared with reader.', { exact: true })).toBeVisible()
    expect(grants).toContainEqual({ relation: 'viewer', subjectType: 'user', issuer, subject: 'reader' })

    await dialog.getByRole('button', { name: 'Group', exact: true }).click()
    await dialog.getByRole('textbox', { name: 'Group name', exact: true }).fill('engineering')
    await dialog.getByRole('button', { name: 'Share', exact: true }).click()
    await expect(dialog.getByText('engineering', { exact: true })).toBeVisible()
    expect(grants).toContainEqual({ relation: 'viewer', subjectType: 'group', issuer, subject: 'engineering' })

    await dialog.getByRole('button', { name: 'Remove access of engineering', exact: true }).click()
    const confirmation = page.getByRole('dialog').last()
    await expect(confirmation.getByText(/engineering will lose the viewer role/)).toBeVisible()
    await confirmation.getByRole('button', { name: 'Remove', exact: true }).click()
    await expect(page.getByText('Access removed.', { exact: true })).toBeVisible()
    expect(grants.some(grant => grant.subject === 'engineering')).toBe(false)

    rejectNextChange = true
    await dialog.getByRole('button', { name: 'Remove access of reader', exact: true }).click()
    await page.getByRole('dialog').last().getByRole('button', { name: 'Remove', exact: true }).click()
    await expect(dialog.getByText(/changed by someone else/)).toBeVisible()
    await expect(dialog.getByText('reader', { exact: true })).toBeVisible()
  })

  test(`creates, revokes and accepts an invitation at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    const token = 'a'.repeat(43)
    let invitations: Array<Record<string, unknown>> = []
    let accepted = false
    await page.route('**/rebac-api/**', async route => {
      const request = route.request()
      const path = new URL(request.url()).pathname
      if (path.endsWith('/description')) {
        return route.fulfill({ json: { profiles: [profile] } })
      }
      if (path.endsWith('/security/rebac/invitations/accept')) {
        expect(request.method()).toBe('POST')
        expect(request.postDataJSON()).toEqual({ token })
        expect(request.headers().authorization).toMatch(/ test-token$/)
        accepted = true
        return route.fulfill({ json: { object, relation: 'viewer' } })
      }
      if (path.endsWith('/$access/effective')) {
        return route.fulfill({ json: { object, rights: [{ action: 'manage', source: 'rebac' }] } })
      }
      if (path.endsWith('/$access')) {
        return route.fulfill({ json: { object, revision: 1, grants: [] }, headers: { ETag: '"1"' } })
      }
      if (path.endsWith('/$access/invitations') && request.method() === 'GET') {
        return route.fulfill({ json: { invitations } })
      }
      if (path.endsWith('/$access/invitations') && request.method() === 'POST') {
        const body = request.postDataJSON()
        expect(body).toMatchObject({ relation: 'viewer', maxUses: 1 })
        expect(Date.parse(body.expiresAt)).toBeGreaterThan(Date.now())
        const invitation = { id: 'invitation-id', relation: 'viewer', expiresAt: body.expiresAt, maxUses: 1, usedCount: 0, restricted: false }
        invitations = [invitation]
        return route.fulfill({ status: 201, json: { ...invitation, token } })
      }
      if (path.endsWith('/$access/invitations/invitation-id') && request.method() === 'DELETE') {
        invitations = []
        return route.fulfill({ status: 204 })
      }
      if (!path.includes('/$access')) {
        return route.fulfill({ json: {} })
      }
      throw new Error(`Unexpected access operation ${request.method()} ${path}`)
    })

    await page.goto(toBaseScopedPath(basePath, 'modules/resourceaccess'), { waitUntil: 'networkidle' })
    await page.getByRole('textbox', { name: 'AAS ID', exact: true }).fill('urn:aas')
    await page.getByRole('button', { name: 'Share', exact: true }).click()
    const dialog = page.getByRole('dialog').last()
    await dialog.getByRole('tab', { name: 'Invitation links', exact: true }).click()
    await dialog.getByRole('button', { name: 'Create link', exact: true }).click()
    const field = dialog.locator('input[readonly]')
    await expect(field).toHaveValue(/#\/share-access\?token=/)
    await expect(dialog.getByText(/used 0 of 1/)).toBeVisible()
    const link = await field.inputValue()
    await dialog.getByRole('button', { name: 'Revoke invitation' }).click()
    await expect(page.getByText('Invitation revoked.', { exact: true })).toBeVisible()
    await expect(dialog.getByText('There are no open invitations.')).toBeVisible()

    const requestsWithSecrets: string[] = []
    page.on('request', request => {
      if (request.url().includes(token)) {
        requestsWithSecrets.push(request.url())
      }
    })
    await page.goto(link, { waitUntil: 'networkidle' })
    const accept = page.getByRole('main').getByRole('button', { name: 'Accept invitation', exact: true })
    await expect(accept).toBeEnabled()
    expect(page.url()).not.toContain(token)
    expect(accepted).toBe(false)
    await accept.click()
    await expect(page.getByText(/You are now viewer of the shell/)).toBeVisible()
    await expect(page.getByRole('link', { name: 'Open', exact: true })).toHaveAttribute('href', /aasviewer\?aas=/)
    expect(accepted).toBe(true)
    expect(requestsWithSecrets).toEqual([])
    expect(await page.evaluate(() => sessionStorage.getItem('pending-share-invitation'))).toBeNull()
  })
}

async function seedSecuredInfrastructure (page: Page): Promise<void> {
  await page.addInitScript(() => {
    const component = (url: string) => ({ url })
    localStorage.setItem('theme', 'light')
    localStorage.setItem('basyxInfrastructures', JSON.stringify({
      selectedInfrastructureId: 'rebac-test',
      infrastructures: [{
        id: 'rebac-test',
        name: 'ReBAC test',
        template: 'full',
        isDefault: true,
        auth: { securityType: 'Bearer Token', bearerToken: { token: 'test-token' } },
        components: {
          AASDiscovery: component(`${location.origin}/rebac-api`),
          AASRegistry: component(`${location.origin}/rebac-api`),
          SubmodelRegistry: component(`${location.origin}/rebac-api`),
          AASRepo: component(`${location.origin}/rebac-api`),
          SubmodelRepo: component(`${location.origin}/rebac-api`),
          ConceptDescriptionRepo: component(`${location.origin}/rebac-api`),
          CompanyLookup: component(''),
        },
      }],
    }))
  })
}
