import { createHash } from 'node:crypto'

/**
 * Downloads the UNIFE "Fire Certificate Inventory List" template (TGFS.06, revision 06, English) from unife.org
 * at test time. UNIFE's terms of use do not allow redistributing it, so it is not part of this repository.
 * If the template cannot be loaded, the dependent tests are skipped, also in the build, so that an unreachable
 * unife.org does not fail unrelated changes. With `FCIL_TEMPLATE_REQUIRED=1`, as in the separate CI job
 * `fcil-template`, the test run fails instead, so that a moved or changed file does not go unnoticed.
 */

export const FCIL_TEMPLATE_URL
  = 'https://www.unife.org/wp-content/uploads/2025/05/Fire_Certificate_Inventory_List_Template_TGFS_06_English.xlsx'

/** SHA-256 of the template the tests expect; another file at the URL counts as not available */
export const FCIL_TEMPLATE_SHA256 = '0c7de464e46b4841053d82874137d1ddf26a41d7812399a91943481906e2c49b'

let cached: Promise<Uint8Array | null> | undefined

/**
 * The template, or null if it cannot be loaded or is not the expected file; with `FCIL_TEMPLATE_REQUIRED=1`, it fails
 * instead of returning null.
 * Logs a warning on HTTP errors, timeouts, missing network access and another file.
 */
export function downloadFcilTemplate (timeoutMs = 15_000): Promise<Uint8Array | null> {
  cached ??= loadTemplate(timeoutMs)
  return cached.then(bytes => bytes?.slice() ?? null)
}

async function loadTemplate (timeoutMs: number): Promise<Uint8Array | null> {
  const template = await fetchTemplate(timeoutMs)
  if (template instanceof Uint8Array) {
    return template
  }
  const message = `UNIFE FCIL template not available (${template}): ${FCIL_TEMPLATE_URL}`
  if (templateRequired()) {
    throw new Error(`${message}. FCIL_TEMPLATE_REQUIRED is set, so the FCIL tests need it.`)
  }
  console.warn(message)
  return null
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
