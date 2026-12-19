// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

// The module files the router turns into routes. Kept apart from the router, so tests can replace them.
export const moduleFileRecords = import.meta.glob('@/pages/modules/*.vue')
export const moduleFolderIndexFileRecords = import.meta.glob('@/pages/modules/*/index.vue')
export const moduleManifestFileRecords = import.meta.glob('@/pages/modules/*.routes.ts', { eager: true })
export const moduleFolderManifestFileRecords = import.meta.glob('@/pages/modules/*/routes.ts', { eager: true })
