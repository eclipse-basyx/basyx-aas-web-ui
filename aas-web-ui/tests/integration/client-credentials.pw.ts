// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { expect, test } from '@playwright/test'
import { normalizeBasePath } from './basePath'

test('a service account can authenticate without provider logout and test connections after switching to Direct', async ({ page }) => {
  await page.route('**/config/basyx-infra.yml', route => route.fulfill({
    contentType: 'text/yaml',
    body: `infrastructures:
  default: service
  service:
    name: Service
    template: catena-x
    catenaX:
      accessMode: edc
      edc:
        proxyId: example
    trustedOrigins: [https://extra.example]
    security:
      type: oauth2
      config:
        flow: client_credentials
        issuer: https://idp.example
        clientId: 12345
`,
  }))
  await page.route('https://idp.example/.well-known/openid-configuration', route => route.fulfill({
    json: {
      token_endpoint: 'https://idp.example/token',
      end_session_endpoint: 'https://idp.example/logout',
    },
  }))
  const requests: string[] = []
  await page.route('https://idp.example/logout**', route => {
    requests.push('logout')
    return route.fulfill({ status: 400, body: 'Invalid redirect uri' })
  })
  await page.route('https://idp.example/token', route => {
    const params = route.request().postDataJSON()
    expect(params.client_id).toBe('12345')
    requests.push(params.grant_type)
    return route.fulfill({ json: { access_token: 'service-token', token_type: 'Bearer' } })
  })

  await page.goto(normalizeBasePath(process.env.IT_BASE_PATH ?? '/ui/'))
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await page.getByRole('button', { name: 'Manage Infrastructures' }).click()
  await page.getByRole('button', { name: 'Edit Service' }).click()
  await page.getByRole('button', { name: /Security Configuration/ }).click()
  const secret = page.getByLabel('Client Secret', { exact: true })
  await secret.fill('test-secret')
  await page.getByRole('button', { name: 'Authenticate', exact: true }).click()

  await expect.poll(() => requests).toEqual(['client_credentials'])
  const storedService = () => page.evaluate(() => {
    const stored = JSON.parse(localStorage.getItem('basyxInfrastructures')!)
    return stored.infrastructures[0]
  })
  const authenticated = { isAuthenticated: true, token: { accessToken: 'service-token' } }
  await expect.poll(storedService).toMatchObject(authenticated)

  await page.getByRole('button', { name: 'Edit Service' }).click()
  await expect(page.getByLabel('Additional Trusted Origins')).toHaveValue('https://extra.example')
  await page.getByRole('button', { name: 'Direct', exact: true }).click()
  await page.getByLabel('Submodel Service Endpoint URL').fill('https://draft.example')
  await page.route('https://draft.example/**', route => route.fulfill({ json: { profiles: ['test'] } }))
  const probe = page.waitForRequest('https://draft.example/description', { timeout: 10_000 })
  await page.getByRole('button', { name: 'Test all connections' }).click()
  await probe

  await page.getByRole('button', { name: /Security Configuration/ }).click()
  const authenticate = page.getByRole('button', { name: 'Authenticated', exact: true })
  await expect(authenticate).toBeEnabled()
  await secret.clear()
  await expect(authenticate).toBeDisabled()
  expect(await storedService()).toMatchObject(authenticated)
})
