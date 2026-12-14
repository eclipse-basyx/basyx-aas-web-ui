// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

type JsonRecord = Record<string, unknown>

/**
 * Returns a deep copy of an AAS, Submodel or environment without its empty lists, e.g. `submodelElements: []`.
 * The AAS metamodel allows an optional list only with at least one item, and leaving it out means the same.
 */
export function withoutEmptyLists<T = unknown> (value: T): T {
  return cloneWithoutEmptyLists(value) as T
}

function cloneWithoutEmptyLists (value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(item => cloneWithoutEmptyLists(item))
  }

  if (!value || typeof value !== 'object') {
    return value
  }

  const result: JsonRecord = {}
  for (const [key, item] of Object.entries(value as JsonRecord)) {
    if (Array.isArray(item) && item.length === 0) {
      continue
    }
    result[key] = cloneWithoutEmptyLists(item)
  }
  return result
}
