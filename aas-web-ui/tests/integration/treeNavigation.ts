// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { Page } from '@playwright/test'
import { expect } from '@playwright/test'

function escapeRegExp (value: string): string {
  return value.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`)
}

// Selects a tree node and waits until its details are shown. A click made while an earlier
// selection is still loading can be overridden when that earlier selection completes.
export async function selectTreeNode (page: Page, idShort: string): Promise<void> {
  await page.getByText(idShort, { exact: true }).first().click()
  const details = page.getByRole('main').getByRole('listitem').filter({ hasText: new RegExp(String.raw`^ID short:\s*${escapeRegExp(idShort)}$`) })
  await expect(details).toBeVisible({ timeout: 30_000 })
}

export async function openTimeSeriesElement (page: Page, idShort: string): Promise<void> {
  await page.goto('/', { waitUntil: 'networkidle' })
  await page.getByText('SensorExampleAAS', { exact: true }).first().click()
  await selectTreeNode(page, 'TimeSeries')
  await selectTreeNode(page, idShort)
}
