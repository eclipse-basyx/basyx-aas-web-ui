// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { Page, Route } from '@playwright/test'

export const TEST_BACKEND = 'http://localhost:8081'

export const testInfrastructureYaml = `infrastructures:
  default: test
  test:
    name: Integration test
    template: mono-all
    security:
      type: none
    components:
      aasEnvironment:
        baseUrl: "${TEST_BACKEND}"
`

/**
 * Intercepts backend API calls only. Matching the pathname of fetch/XHR requests
 * prevents a mock from also replacing the UI document, whose query string may
 * contain the same element path.
 */
export async function routeBackend (
  page: Page,
  matches: (pathname: string) => boolean,
  handler: (route: Route) => Promise<void> | void,
): Promise<void> {
  await page.route(url => url.origin === TEST_BACKEND && matches(url.pathname), async route => {
    if (!['fetch', 'xhr'].includes(route.request().resourceType())) {
      await route.fallback()
      return
    }
    await handler(route)
  })
}

export async function useTestInfrastructure (page: Page): Promise<void> {
  await page.route(url => url.pathname.endsWith('/config/basyx-infra.yml'), route => route.fulfill({
    contentType: 'text/yaml',
    body: testInfrastructureYaml,
  }))
}

export function isSubmodel (pathname: string): boolean {
  return /^\/submodels\/[^/]+$/.test(pathname)
}

export function isElement (idShort: string, suffix = ''): (pathname: string) => boolean {
  return pathname => pathname.endsWith(`/submodel-elements/${idShort}${suffix}`)
}
