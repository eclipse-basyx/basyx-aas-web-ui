// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

/** ID of an EDC resource, e.g. an asset or a catalog dataset: its `@id`, else its `id` as in compacted catalogs, as the EDC BFF accepts; '' when it has none.
 * Not trimmed: EDC accepts any string as ID, so a request with a trimmed ID would miss the resource */
export function edcResourceId (resource: any): string {
  return [resource?.['@id'], resource?.id].find(id => typeof id === 'string' && id.trim()) ?? ''
}

/** Whether two EDC resources, e.g. assets or catalog datasets, have the same ID; false when either has none */
export function isSameEdcResource (resource: any, other: any): boolean {
  const id = edcResourceId(resource)
  return !!id && id === edcResourceId(other)
}
