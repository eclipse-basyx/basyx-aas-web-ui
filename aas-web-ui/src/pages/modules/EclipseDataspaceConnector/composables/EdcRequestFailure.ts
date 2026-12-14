// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { CatenaXEdcFailure } from '@/composables/Client/CatenaXEdcClient'
import { useNavigationStore } from '@/store/NavigationStore'
import { capitalizeFirstLetter, withIndefiniteArticle } from '@/utils/StringUtils'

export type EdcRequestAction = 'create' | 'update' | 'delete'

/**
 * Describes why the EDC did not create, update or delete a resource, e.g. `Asset` or `Policy`.
 * Otherwise the error details of the EDC are used, e.g. the reference preventing a deletion (409).
 */
export function edcRequestFailureText (failure: CatenaXEdcFailure, resourceLabel: string, action: EdcRequestAction): string {
  if (action === 'create' && failure.status === 409) {
    return `${capitalizeFirstLetter(withIndefiniteArticle(resourceLabel))} with this ID already exists.`
  }
  if (action !== 'create' && failure.status === 404) {
    return `The ${resourceLabel} does not exist (anymore).`
  }
  if (failure.details) {
    return failure.details
  }
  return failure.status ? `The EDC responded with HTTP ${failure.status}.` : 'The EDC could not be reached.'
}

/**
 * Describes why the EDC BFF did not fetch or push data, e.g. the failed step of the contract negotiation.
 */
export function edcBffFailureText (failure: CatenaXEdcFailure): string {
  if (failure.details) {
    return failure.details
  }
  return failure.status ? `The EDC BFF responded with HTTP ${failure.status}.` : 'The EDC BFF could not be reached.'
}

/**
 * Describes why the EDC BFF did not push data. After a timeout (504) the data may still have reached the partner:
 * the BFF stops a push when the client is gone, but not one already posted to the data plane.
 */
export function edcBffPushFailureText (failure: CatenaXEdcFailure): string {
  const text = edcBffFailureText(failure)
  return failure.status === 504
    ? `${text} The data may still have reached the partner, so check with them before sending it again.`
    : text
}

export function useEdcRequestFailureMessage () {
  // Stores
  const navigationStore = useNavigationStore()

  /**
   * Shows the error message of a failed request, unless the request handling already shows a login or
   * access denied message, which offers the next step.
   */
  function showFailureMessage (baseError: string, extendedError: string, color = 'error'): void {
    const snackbar = navigationStore.getSnackbar
    if (snackbar.status && (snackbar.kind === 'authentication-required' || snackbar.kind === 'access-denied')) {
      return
    }

    navigationStore.dispatchSnackbar({
      status: true,
      timeout: 60_000,
      color,
      btnColor: 'buttonText',
      baseError,
      extendedError,
    })
  }

  return {
    showFailureMessage,
  }
}
