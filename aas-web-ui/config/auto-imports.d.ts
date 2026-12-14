// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

interface TypeAutoImport {
  name: string
  type: true
}

export const vueRuntimeAutoImports: string[]
export const vueAutoImportPreset: {
  from: string
  imports: Array<string | TypeAutoImport>
}
