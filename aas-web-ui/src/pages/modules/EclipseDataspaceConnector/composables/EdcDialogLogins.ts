// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

const storageKey = 'edcDialogLogins'

/**
 * Remembers the infrastructures logged in to from an EDC dialog, so a dialog clears only its own logins
 * and a login from the app stays. Kept in the session storage, as the authorization code flow
 * reloads the page on its redirect to the identity provider and back.
 */
export function useEdcDialogLogins () {
  function read (): Set<string> {
    try {
      const ids = JSON.parse(sessionStorage.getItem(storageKey) ?? '[]')
      return new Set(Array.isArray(ids) ? ids.filter(id => typeof id === 'string') : [])
    } catch {
      return new Set()
    }
  }

  function write (ids: Set<string>): void {
    try {
      if (ids.size === 0) {
        sessionStorage.removeItem(storageKey)
      } else {
        sessionStorage.setItem(storageKey, JSON.stringify([...ids]))
      }
    } catch {
      // Without a session storage a login from a dialog is kept like one from the app
    }
  }

  function isDialogLogin (infrastructureId: string): boolean {
    return read().has(infrastructureId)
  }

  function setDialogLogin (infrastructureId: string, loggedInFromDialog: boolean): void {
    const ids = read()
    if (loggedInFromDialog) {
      ids.add(infrastructureId)
    } else {
      ids.delete(infrastructureId)
    }
    write(ids)
  }

  return { isDialogLogin, setDialogLogin }
}
