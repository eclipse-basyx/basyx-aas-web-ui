// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { expect, test } from '@playwright/test'
import { normalizeBasePath } from './basePath'

test('authenticating a service account requests a token without logging out at the provider', async ({ page }) => {
  await page.route('**/config/basyx-infra.yml', route => route.fulfill({
    contentType: 'text/yaml',
    body: `infrastructures:
  default: service
  service:
    name: Service
    components: {}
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
  await page.getByRole('button', { name: /Security Configuration/ }).click()
  const authenticate = page.getByRole('button', { name: 'Authenticated', exact: true })
  await expect(authenticate).toBeEnabled()
  await secret.clear()
  await expect(authenticate).toBeDisabled()
  expect(await storedService()).toMatchObject(authenticated)
})
