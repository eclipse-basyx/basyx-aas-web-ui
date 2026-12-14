// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  edcBffPushFailureText,
  edcRequestFailureText,
  useEdcRequestFailureMessage,
} from '@/pages/modules/EclipseDataspaceConnector/composables/EdcRequestFailure'

const mocks = vi.hoisted(() => ({
  dispatchSnackbar: vi.fn(),
  snackbar: { status: false } as Record<string, unknown>,
}))

vi.mock('@/store/NavigationStore', () => ({
  useNavigationStore: () => ({
    get getSnackbar () {
      return mocks.snackbar
    },
    dispatchSnackbar: mocks.dispatchSnackbar,
  }),
}))

describe('EdcRequestFailure', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.snackbar = { status: false }
  })

  it('describes a conflict on creation as an existing resource', () => {
    expect(edcRequestFailureText(
      { success: false, status: 409, details: 'Asset with ID a already exists' },
      'Asset',
      'create',
    )).toBe('An Asset with this ID already exists.')
    expect(edcRequestFailureText({ success: false, status: 409 }, 'Policy', 'create')).toBe('A Policy with this ID already exists.')
  })

  it('uses the reference of the EDC for a conflict on deletion', () => {
    const details = 'PolicyDefinition p cannot be deleted as it is referenced by at least one contract'

    expect(edcRequestFailureText({ success: false, status: 409, details }, 'Policy', 'delete')).toBe(details)
  })

  it.each(['update', 'delete'] as const)('describes a missing resource on %s', action => {
    expect(edcRequestFailureText(
      { success: false, status: 404, details: 'Object of type ContractDefinition with ID=null was not found' },
      'Contract',
      action,
    )).toBe('The Contract does not exist (anymore).')
  })

  it('uses the error details of the EDC and falls back to the status', () => {
    expect(edcRequestFailureText({ success: false, status: 400, details: 'mandatory value is missing' }, 'Policy', 'update'))
      .toBe('mandatory value is missing')
    expect(edcRequestFailureText({ success: false, status: 405 }, 'Policy', 'update')).toBe('The EDC responded with HTTP 405.')
    expect(edcRequestFailureText({ success: false }, 'Policy', 'create')).toBe('The EDC could not be reached.')
  })

  it('says that a push without an answer in time may still have reached the partner', () => {
    expect(edcBffPushFailureText({ success: false, status: 504 }))
      .toBe('The EDC BFF responded with HTTP 504. The data may still have reached the partner, so check with them before sending it again.')
    expect(edcBffPushFailureText({ success: false, status: 403, details: 'Data push is disabled' })).toBe('Data push is disabled')
  })

  it('shows the failure with its details', () => {
    useEdcRequestFailureMessage().showFailureMessage('Failed to delete Asset.', 'details', 'warning')

    expect(mocks.dispatchSnackbar).toHaveBeenCalledWith(expect.objectContaining({
      status: true,
      color: 'warning',
      baseError: 'Failed to delete Asset.',
      extendedError: 'details',
    }))
  })

  it.each(['authentication-required', 'access-denied'])('keeps a shown %s message', kind => {
    mocks.snackbar = { status: true, kind }

    useEdcRequestFailureMessage().showFailureMessage('Failed to delete Asset.', 'details')

    expect(mocks.dispatchSnackbar).not.toHaveBeenCalled()
  })
})
