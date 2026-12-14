// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { createHash } from 'node:crypto'

/**
 * Downloads the UNIFE "Fire Certificate Inventory List" template (TGFS.06, revision 06, English) from unife.org
 * at test time. UNIFE's terms of use do not allow redistributing it, so it is not part of this repository.
 * It is downloaded only with `FCIL_TEMPLATE_REQUIRED=1`, as in the workflow `fcil-template.yml`, and the test run fails
 * if it cannot be loaded, so that a moved or changed file does not go unnoticed. Without it, nothing is downloaded and
 * the dependent tests are skipped, locally and in the build, so that neither depends on unife.org.
 */

export const FCIL_TEMPLATE_URL
  = 'https://www.unife.org/wp-content/uploads/2025/05/Fire_Certificate_Inventory_List_Template_TGFS_06_English.xlsx'

/** SHA-256 of the template the tests expect; another file at the URL counts as not available */
export const FCIL_TEMPLATE_SHA256 = '0c7de464e46b4841053d82874137d1ddf26a41d7812399a91943481906e2c49b'

let cached: Promise<Uint8Array> | undefined

/**
 * The template with `FCIL_TEMPLATE_REQUIRED=1`; it fails on HTTP errors, timeouts, missing network access and another
 * file. Without it, null, and nothing is downloaded.
 */
export function downloadFcilTemplate (timeoutMs = 15_000): Promise<Uint8Array | null> {
  if (!templateRequired()) {
    return Promise.resolve(null)
  }
  cached ??= loadTemplate(timeoutMs)
  return cached.then(bytes => bytes.slice())
}

async function loadTemplate (timeoutMs: number): Promise<Uint8Array> {
  const template = await fetchTemplate(timeoutMs)
  if (template instanceof Uint8Array) {
    return template
  }
  throw new Error(`UNIFE FCIL template not available (${template}): ${FCIL_TEMPLATE_URL}. `
    + 'FCIL_TEMPLATE_REQUIRED is set, so the FCIL tests need it.')
}

/** The template, or why it is not available */
async function fetchTemplate (timeoutMs: number): Promise<Uint8Array | string> {
  let bytes: Uint8Array
  try {
    const response = await fetch(FCIL_TEMPLATE_URL, { signal: AbortSignal.timeout(timeoutMs) })
    if (!response.ok) {
      return `HTTP ${response.status}`
    }
    bytes = new Uint8Array(await response.arrayBuffer())
  } catch (error) {
    return (error as Error).message
  }
  const hash = createHash('sha256').update(bytes).digest('hex')
  return hash === FCIL_TEMPLATE_SHA256
    ? bytes
    : `another file, SHA-256 ${hash} instead of ${FCIL_TEMPLATE_SHA256}; check it and update FCIL_TEMPLATE_SHA256`
}

/** `FCIL_TEMPLATE_REQUIRED` is set to "1" or "true" */
function templateRequired (): boolean {
  const value = process.env.FCIL_TEMPLATE_REQUIRED?.trim().toLowerCase()
  return value === '1' || value === 'true'
}
