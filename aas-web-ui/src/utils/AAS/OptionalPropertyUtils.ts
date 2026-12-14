// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

export function clearOptionalIdShort (element: object): void {
  // AAS core classes treat optional text fields as nullable. Using delete can produce
  // undefined values that break verification in some cases.
  (element as Record<string, unknown>).idShort = null
}
