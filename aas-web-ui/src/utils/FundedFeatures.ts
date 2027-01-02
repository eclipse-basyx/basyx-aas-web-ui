// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

// Each feature developed in the Railway-X project names itself in a funding.ts in its folder. The name moves with a
// renamed folder and is gone once the folder is deleted.
export const fundedFeatures: string[] = Object.values(import.meta.glob<string>(
  ['@/pages/modules/*/funding.ts', '@/components/Plugins/Submodels/*/funding.ts'],
  { eager: true, import: 'default' },
)).toSorted()
