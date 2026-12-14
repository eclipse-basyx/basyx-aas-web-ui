// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

export function getLocalStorageItem (key: string): string | null {
  if (typeof window === 'undefined') {
    return null
  }
  return window.localStorage.getItem(key)
}

export function setLocalStorageItem (key: string, value: string): void {
  if (typeof window === 'undefined') {
    return
  }
  window.localStorage.setItem(key, value)
}

export function removeLocalStorageItem (key: string): void {
  if (typeof window === 'undefined') {
    return
  }
  window.localStorage.removeItem(key)
}
