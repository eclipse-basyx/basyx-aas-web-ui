// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

export type QueryTarget = 'aas-repository' | 'aas-registry' | 'submodel-repository'

export type AasSearchScope = 'registry' | 'repository'

export interface QueryLanguageQuery {
  $condition: Record<string, unknown>
  $filters?: Array<Record<string, unknown>>
  $select?: string
}

export interface QueryFavorite {
  id: string
  name: string
  target: Exclude<QueryTarget, 'submodel-repository'>
  query: QueryLanguageQuery
}

export interface QueryFavoritesStorage {
  version: 1
  favorites: QueryFavorite[]
}

export interface QueryPage<T> {
  items: T[]
  nextCursor?: string
  hasMore: boolean
  success: boolean
}

export type QuerySearchMode = 'quick' | 'filters' | 'advanced'

export type QueryFilterMatchMode = 'all' | 'any'

export type QueryFilterOperator
  = 'contains'
    | 'equals'
    | 'not-equals'
    | 'starts-with'
    | 'ends-with'
    | 'regex'

export type QueryFilterFieldKey
  = 'id'
    | 'idShort'
    | 'assetKind'
    | 'assetType'
    | 'globalAssetId'
    | 'specificAssetId'
    | 'semanticId'
    | 'supplementalSemanticId'
    | 'smId'
    | 'smIdShort'
    | 'smSemanticId'
    | 'smSupplementalSemanticId'
    | 'smeIdShort'
    | 'smeValue'
    | 'smeSemanticId'
    | 'smeSupplementalSemanticId'

export interface QueryFilter {
  id: string
  field: QueryFilterFieldKey
  operator: QueryFilterOperator
  value: string
}

export interface QueryFilterFieldDefinition {
  key: QueryFilterFieldKey
  label: string
  path: string
  operators: QueryFilterOperator[]
  valueOptions?: Array<{ title: string, value: string }>
}

export interface ParsedQuerySearchExpression {
  text: string
  filters: QueryFilter[]
  incompleteField?: QueryFilterFieldKey
}
