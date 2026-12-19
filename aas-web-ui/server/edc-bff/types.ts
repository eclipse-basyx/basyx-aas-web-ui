// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

export type EdcBffAuthMode = 'jwt' | 'none'

export interface EdcProxyConfig {
  id: string
  managementUrl: string
  apiKey: string
  apiKeyHeader: string
  participantId?: string
  dspEndpoint?: string
  dataPlaneProxyUrl?: string
  allowedCounterPartyAddresses: string[]
  allowedDataPlaneAddresses: string[]
  allowInsecureCounterPartyAddresses: boolean
  /** With auth mode `jwt`, every request to this proxy needs one of these roles. Empty: every user who passes the token checks. */
  readRoles: string[]
  allowManagementWrites: boolean
  /** With auth mode `jwt`, a management write needs one of these roles in addition to `allowManagementWrites` */
  managementWriteRoles: string[]
  allowDataPush: boolean
  /** With auth mode `jwt`, a push needs one of these roles in addition to `allowDataPush` */
  dataPushRoles: string[]
  requestTimeoutMs: number
  edrPollingAttempts: number
  edrPollingIntervalMs: number
}

export interface RedactedEdcProxyConfig {
  id: string
  configured: boolean
  managementUrlConfigured: boolean
  apiKeyConfigured: boolean
  participantId?: string
  dspEndpointConfigured: boolean
  dataPlaneProxyUrlConfigured: boolean
  allowedCounterPartyAddressCount: number
  allowedDataPlaneAddressCount: number
  allowInsecureCounterPartyAddresses: boolean
  managementWritesAllowed: boolean
  dataPushAllowed: boolean
}

export interface EdcBffAuthConfig {
  mode: EdcBffAuthMode
  issuer?: string
  audience?: string
  clientId?: string // Its roles in `resource_access` count as roles of the user
  jwksUrl?: string
  requiredRoles: string[]
}

/** The roles of the user who sent a request, from the JWT. Auth mode `none` has no user and no principal. */
export interface EdcBffPrincipal {
  roles: Set<string>
}

export interface EdcBffRuntimeConfig {
  port: number
  auth: EdcBffAuthConfig
  proxies: Map<string, EdcProxyConfig>
}

export interface EdcDiscoveryRequest {
  mode?: 'connectors' | 'dspversionparams'
  counterPartyId?: string
  counterPartyAddress?: string
}

export interface EdcCatalogRequest {
  counterPartyId?: string
  counterPartyAddress?: string
  querySpec?: EdcQuerySpec
  assetId?: string // Requests only the dataset of this asset, instead of the `querySpec`
}

export interface EdcQuerySpec extends Record<string, unknown> {
  '@context'?: string | Record<string, unknown> | Array<string | Record<string, unknown>>
  '@type'?: string
  'offset'?: number
  'limit'?: number
  'sortField'?: string
  'sortOrder'?: 'ASC' | 'DESC'
  'filterExpression'?: Record<string, unknown> | Array<Record<string, unknown>>
}

export interface EdcQuerySpecRequest {
  querySpec?: EdcQuerySpec
}

export interface EdcDtrDescriptorRequest {
  counterPartyId?: string
  counterPartyAddress?: string
  transferProcessId?: string
  dtrAssetId?: string // Negotiates this Digital Twin Registry asset instead of the first one in the catalog
  assetIds?: Array<{ name?: string, value?: string }>
  cursor?: string
  limit?: number
}

export interface EdcDtrDescriptorByIdRequest {
  counterPartyId?: string
  counterPartyAddress?: string
  transferProcessId?: string
  dtrAssetId?: string // Negotiates this Digital Twin Registry asset instead of the first one in the catalog
  descriptorId?: string
}

export interface EdcDataFetchRequest {
  counterPartyId?: string
  counterPartyAddress?: string
  assetId?: string
}

export interface EdcDataPushRequest extends EdcDataFetchRequest {
  data?: unknown
}

export interface EdcSubmodelFetchRequest {
  counterPartyId?: string
  counterPartyAddress?: string
  transferProcessId?: string
  submodelDescriptor?: unknown
  href?: string
  subprotocolBody?: string
}
