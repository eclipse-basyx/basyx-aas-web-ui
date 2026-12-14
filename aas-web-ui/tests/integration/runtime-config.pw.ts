// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { expect, test } from '@playwright/test'
import { getPathCandidates, normalizeBasePath, toBaseScopedPath } from './basePath'

const runtimeTarget = process.env.IT_TARGET ?? 'preview'
const logoMode = process.env.IT_LOGO_MODE ?? 'none'
const basePathInput = process.env.IT_BASE_PATH ?? '/ui/'

const normalizedBasePath = normalizeBasePath(basePathInput)
const pathCandidates = getPathCandidates(basePathInput, normalizedBasePath)

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('theme', 'light')
  })
})

test('ui is reachable under configured base path', async ({ page, request }) => {
  const response = await page.goto(normalizedBasePath, { waitUntil: 'networkidle' })
  expect(response).not.toBeNull()
  expect(response?.ok()).toBeTruthy()

  const pathname = new URL(page.url()).pathname
  const isPathReachable = pathCandidates.some(candidate => pathname === candidate || pathname.startsWith(candidate))
  expect(isPathReachable).toBeTruthy()

  await expect(page.getByAltText('Logo')).toBeVisible({ timeout: 30_000 })

  const footer = page.locator('footer')
  await expect(footer).toBeVisible()
  expect(await footer.evaluate(element => Math.round(element.getBoundingClientRect().height))).toBe(40)
  await expect(footer.getByText(/Eclipse BaSyx™ ©/)).toBeVisible()

  const indexResponse = await request.get(normalizedBasePath)
  expect(indexResponse.ok()).toBeTruthy()
  const indexHtml = await indexResponse.text()

  if (runtimeTarget === 'docker') {
    expect(indexHtml).not.toContain('__BASE_PATH_PLACEHOLDER__')
    expect(indexHtml).not.toContain('__LOGO_LIGHT_PATH_PLACEHOLDER__')
    expect(indexHtml).not.toContain('__COPYRIGHT_NAME_PLACEHOLDER__')
    expect(indexHtml).not.toContain('__LEGAL_NOTICE_URL_PLACEHOLDER__')
    expect(indexHtml).not.toContain('__PRIVACY_POLICY_URL_PLACEHOLDER__')
  }
})

test('unconfigured legal links are not shown in the footer', async ({ page }) => {
  await page.goto(normalizedBasePath, { waitUntil: 'networkidle' })

  await expect(page.getByRole('link', { name: 'Legal notice' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Privacy policy' })).toHaveCount(0)
})

test('the BaSyx copyright is hidden on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(normalizedBasePath, { waitUntil: 'networkidle' })

  await expect(page.getByText(/Eclipse BaSyx™ ©/)).toHaveCount(0)
})

test('deep link route works under configured base path', async ({ page }) => {
  const deepLinkPath = toBaseScopedPath(normalizedBasePath, 'about')
  const response = await page.goto(deepLinkPath, { waitUntil: 'networkidle' })

  expect(response).not.toBeNull()
  expect(response?.ok()).toBeTruthy()

  const pathname = new URL(page.url()).pathname
  expect(pathname.endsWith('/about')).toBeTruthy()
})

test('infrastructure YAML endpoint is reachable under base path', async ({ request }) => {
  const yamlPath = toBaseScopedPath(normalizedBasePath, 'config/basyx-infra.yml')
  const response = await request.get(yamlPath)

  expect(response.ok()).toBeTruthy()
  const yamlBody = await response.text()
  expect(yamlBody).toContain('infrastructures:')
})

test('infrastructure YAML endpoints are loaded into the production UI', async ({ page }) => {
  await page.goto(normalizedBasePath, { waitUntil: 'networkidle' })

  await expect.poll(async () => {
    return page.evaluate(() => {
      const stored = localStorage.getItem('basyxInfrastructures')
      if (!stored) {
        return null
      }

      const infrastructure = JSON.parse(stored).infrastructures?.[0]
      return infrastructure
        ? {
            id: infrastructure.id,
            name: infrastructure.name,
            aasDiscovery: infrastructure.components?.AASDiscovery?.url,
            aasRepository: infrastructure.components?.AASRepo?.url,
            companyLookup: infrastructure.components?.CompanyLookup?.url,
          }
        : null
    })
  }).toEqual({
    id: 'yaml_local',
    name: 'Local BaSyx',
    aasDiscovery: 'http://localhost:9084',
    aasRepository: 'http://localhost:9081',
    companyLookup: 'http://localhost:5080',
  })

  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await expect(page.getByRole('combobox', { name: 'Select Infrastructure' }))
    .toHaveValue('Local BaSyx (Default)')
  await page.getByRole('button', { name: 'Manage Infrastructures' }).click()
  await page.getByRole('button', { name: 'Edit Local BaSyx' }).click()

  await expect(page.getByRole('textbox', { name: 'AAS Discovery Endpoint URL' }))
    .toHaveValue('http://localhost:9084')
  await expect(page.getByRole('textbox', { name: 'AAS Repository Endpoint URL' }))
    .toHaveValue('http://localhost:9081')
  await expect(page.getByRole('textbox', { name: 'Company Lookup Endpoint URL' }))
    .toHaveValue('http://localhost:5080')
})

test('custom logo via LOGO_PATH works under non-root base path', async ({ page, request }) => {
  test.skip(logoMode !== 'env', 'LOGO_PATH scenario only')
  test.skip(normalizedBasePath === '/', 'Custom non-root logo scenario requires a non-root base path')

  await page.goto(normalizedBasePath, { waitUntil: 'networkidle' })
  const logo = page.getByAltText('Logo')
  await expect(logo).toBeVisible({ timeout: 30_000 })

  const src = await logo.getAttribute('src')
  expect(src).toBeTruthy()

  const logoUrl = new URL(src as string, page.url())
  expect(logoUrl.pathname).toBe(toBaseScopedPath(normalizedBasePath, 'Logo/custom-logo.svg'))

  const logoResponse = await request.get(logoUrl.toString())
  expect(logoResponse.ok()).toBeTruthy()
  const logoBody = await logoResponse.text()
  expect(logoBody).toContain('integration-logo-marker')
})

test('custom logo via replaced default logo works under non-root base path', async ({ page, request }) => {
  test.skip(logoMode !== 'replace-default', 'Default logo replacement scenario only')
  test.skip(normalizedBasePath === '/', 'Custom non-root logo scenario requires a non-root base path')

  await page.goto(normalizedBasePath, { waitUntil: 'networkidle' })
  const logo = page.getByAltText('Logo')
  await expect(logo).toBeVisible({ timeout: 30_000 })

  const src = await logo.getAttribute('src')
  expect(src).toBeTruthy()

  const logoUrl = new URL(src as string, page.url())
  expect(logoUrl.pathname).toBe(toBaseScopedPath(normalizedBasePath, 'Logo/Logo_light.svg'))

  const logoResponse = await request.get(logoUrl.toString())
  expect(logoResponse.ok()).toBeTruthy()
  const logoBody = await logoResponse.text()
  expect(logoBody).toContain('integration-logo-marker')
})
