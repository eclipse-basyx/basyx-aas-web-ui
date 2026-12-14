// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

export type ValidationIssue = {
  path: string
  idShort: string
  message: string
}

export type ValidationResult = {
  isValid: boolean
  issues: ValidationIssue[]
}
