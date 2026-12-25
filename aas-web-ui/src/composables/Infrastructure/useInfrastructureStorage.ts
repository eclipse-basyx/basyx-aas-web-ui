// SPDX-FileCopyrightText: 2025 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type {
  CatenaXAccessMode,
  CatenaXPartner,
  ComponentConfig,
  InfrastructureConfig,
  InfrastructureStorage,
  InfrastructureTemplate,
  OAuth2ConnectionData,
} from '@/types/Infrastructure'
import { authenticateOAuth2ClientCredentials } from '@/composables/Auth/OAuth2Auth'
import { useInfrastructureConfigLoader } from '@/composables/Infrastructure/useInfrastructureConfigLoader'
import { useNavigationStore } from '@/store/NavigationStore'
import {
  createCatenaXPartnerId,
  normalizeCatenaXPartners,
} from '@/utils/CatenaXPartnerUtils'
import { normalizeInfrastructureTemplate } from '@/utils/InfrastructureUtils'

/**
 * Computes a simple hash of infrastructure configuration for change detection
 * Used to detect when YAML configurations have been updated
 */
function computeInfrastructureHash (infra: InfrastructureConfig): string {
  // Create stable string representation of configuration (excluding runtime fields)
  const configForHashing = {
    name: infra.name,
    template: normalizeInfrastructureTemplate(infra.template),
    components: infra.components,
    trustedOrigins: infra.trustedOrigins,
    catenaX: infra.catenaX,
    auth: infra.auth,
    // Exclude: id (stable), token (runtime), isDefault (user preference), yamlConfigOutdated (runtime flag)
  }
  const configString = JSON.stringify(configForHashing)

  // Simple hash function (djb2)
  let hash = 5381
  for (let i = 0; i < configString.length; i++) {
    hash = (hash << 5) + hash + (configString.codePointAt(i) ?? 0) // hash * 33 + c
  }
  return hash.toString(36)
}

/**
 * Composable for managing infrastructure storage operations
 * Handles loading/saving from localStorage, legacy migration, and default infrastructure creation
 */
export function useInfrastructureStorage (): {
  generateInfrastructureId: () => string
  createEmptyInfrastructure: (name?: string, template?: InfrastructureTemplate) => InfrastructureConfig
  createDefaultInfrastructureFromEnv: (
    envConfig: {
      aasDiscoveryPath?: string
      aasRegistryPath?: string
      submodelRegistryPath?: string
      aasRepoPath?: string
      submodelRepoPath?: string
      conceptDescriptionRepoPath?: string
      companyLookupPath?: string
      dppApiPath?: string
      keycloakActive?: boolean
      keycloakUrl?: string
      keycloakRealm?: string
      keycloakClientId?: string
      oidcActive?: boolean
      oidcUrl?: string
      oidcScope?: string
      oidcClientId?: string
      preconfiguredAuth?: boolean
      preconfiguredAuthClientSecret?: string
    },
    refreshTokensCallback?: (infrastructureId: string) => Promise<void>,
  ) => Promise<InfrastructureConfig>
  createInfrastructureFromLegacyStorage: () => InfrastructureConfig
  loadInfrastructuresFromStorage: (
    envConfig: {
      aasDiscoveryPath?: string
      aasRegistryPath?: string
      submodelRegistryPath?: string
      aasRepoPath?: string
      submodelRepoPath?: string
      conceptDescriptionRepoPath?: string
      companyLookupPath?: string
      dppApiPath?: string
      keycloakActive?: boolean
      keycloakUrl?: string
      keycloakRealm?: string
      keycloakClientId?: string
      oidcActive?: boolean
      oidcUrl?: string
      oidcScope?: string
      oidcClientId?: string
      preconfiguredAuth?: boolean
      preconfiguredAuthClientSecret?: string
      endpointConfigAvailable?: boolean
    },
    refreshTokensCallback?: (infrastructureId: string) => Promise<void>,
  ) => Promise<{ infrastructures: InfrastructureConfig[], selectedInfrastructureId: string | null }>
  saveInfrastructuresToStorage: (
    infrastructures: InfrastructureConfig[],
    selectedInfrastructureId: string | null,
  ) => void
} {
  /**
   * Generates a unique infrastructure ID
   */
  function generateInfrastructureId (): string {
    return 'infra_' + Date.now() + '_' + Math.random().toString(36).slice(2, 9)
  }

  /**
   * Generates a deterministic infrastructure ID based on configuration
   * Used when endpointConfigAvailable=false to ensure stable IDs across reloads
   */
  function generateDeterministicInfrastructureId (envConfig: {
    aasDiscoveryPath?: string
    aasRegistryPath?: string
    submodelRegistryPath?: string
    aasRepoPath?: string
    submodelRepoPath?: string
    conceptDescriptionRepoPath?: string
    companyLookupPath?: string
    dppApiPath?: string
    keycloakUrl?: string
    keycloakRealm?: string
    keycloakClientId?: string
    oidcUrl?: string
    oidcScope?: string
    oidcClientId?: string
  }): string {
    // Create a stable hash from the configuration
    const configString = JSON.stringify({
      aasDiscovery: envConfig.aasDiscoveryPath || '',
      aasRegistry: envConfig.aasRegistryPath || '',
      submodelRegistry: envConfig.submodelRegistryPath || '',
      aasRepo: envConfig.aasRepoPath || '',
      submodelRepo: envConfig.submodelRepoPath || '',
      cdRepo: envConfig.conceptDescriptionRepoPath || '',
      companyLookup: envConfig.companyLookupPath || '',
      // Only when set, so the IDs of existing env-configured infrastructures stay stable
      ...(envConfig.dppApiPath && { dppApi: envConfig.dppApiPath }),
      keycloakUrl: envConfig.keycloakUrl || '',
      keycloakRealm: envConfig.keycloakRealm || '',
      keycloakClientId: envConfig.keycloakClientId || '',
      oidcUrl: envConfig.oidcUrl || '',
      oidcScope: envConfig.oidcScope || '',
      oidcClientId: envConfig.oidcClientId || '',
    })

    // Simple hash function to create a deterministic ID
    let hash = 0
    for (let i = 0; i < configString.length; i++) {
      const char = configString.codePointAt(i) ?? 0
      hash = (hash << 5) - hash + char
      hash = Math.trunc(hash) // Convert to 32-bit integer
    }

    return 'infra_env_' + Math.abs(hash).toString(36)
  }

  function createDefaultComponents (): Record<keyof InfrastructureConfig['components'], ComponentConfig> {
    return {
      AASDiscovery: {
        url: '',
      },
      AASRegistry: {
        url: '',
        hasDiscoveryIntegration: true,
      },
      SubmodelRegistry: {
        url: '',
      },
      AASRepo: {
        url: '',
        hasRegistryIntegration: true,
      },
      SubmodelRepo: {
        url: '',
        hasRegistryIntegration: true,
      },
      ConceptDescriptionRepo: {
        url: '',
      },
      CompanyLookup: {
        url: '',
      },
      DppApi: {
        url: '',
      },
    }
  }

  function normalizeInfrastructureConfig (infrastructure: InfrastructureConfig): InfrastructureConfig {
    const normalized = infrastructure
    normalized.template = normalizeInfrastructureTemplate(normalized.template)
    normalized.auth ??= { securityType: 'No Authentication' }
    normalizeCatenaXConfig(normalized)

    const defaultComponents = createDefaultComponents()
    const existingComponents = (normalized as Partial<InfrastructureConfig>).components
    normalized.components = {
      ...defaultComponents,
      ...existingComponents,
    }

    for (const [key, defaultComponent] of Object.entries(defaultComponents)) {
      const componentKey = key as keyof InfrastructureConfig['components']
      normalized.components[componentKey] = {
        ...defaultComponent,
        ...normalized.components[componentKey],
      }
    }

    return normalized
  }

  function normalizeCatenaXConfig (infrastructure: InfrastructureConfig): void {
    if (infrastructure.template !== 'catena-x') {
      delete infrastructure.catenaX
      return
    }

    const edc = infrastructure.catenaX?.edc
    const accessMode = getNormalizedCatenaXAccessMode(infrastructure)

    if (accessMode === 'direct') {
      infrastructure.catenaX = { accessMode: 'direct' }
      return
    }

    const proxyId = edc?.proxyId?.trim() ?? ''

    if (proxyId === '') {
      infrastructure.catenaX = { accessMode: 'edc' }
      return
    }

    const dspEndpoint = edc?.dspEndpoint?.trim()
    const dataplaneUrl = edc?.dataplaneUrl?.trim()
    const legacyDefaultPartner = createLegacyDefaultPartner(edc?.defaultCounterPartyId, edc?.defaultCounterPartyAddress)
    const partners = normalizeCatenaXPartners([
      ...(legacyDefaultPartner ? [legacyDefaultPartner] : []),
      ...(edc?.partners ?? []),
    ])
    const defaultPartnerId = edc?.defaultPartnerId?.trim() || partners[0]?.id?.trim()
    const defaultPartner = partners.find(partner => partner.id === defaultPartnerId) ?? partners[0]

    infrastructure.catenaX = {
      accessMode: 'edc',
      edc: {
        proxyId,
        ...(dspEndpoint && { dspEndpoint }),
        ...(dataplaneUrl && { dataplaneUrl }),
        defaultCounterPartyId: defaultPartner?.counterPartyId,
        defaultCounterPartyAddress: defaultPartner?.counterPartyAddress,
        defaultPartnerId: defaultPartner?.id,
        partners: partners.length > 0 ? partners : undefined,
      },
    }
  }

  function getNormalizedCatenaXAccessMode (infrastructure: InfrastructureConfig): CatenaXAccessMode {
    const accessMode = infrastructure.catenaX?.accessMode
    if (accessMode === 'direct' || accessMode === 'edc') {
      return accessMode
    }

    return infrastructure.catenaX?.edc?.proxyId?.trim() ? 'edc' : 'direct'
  }

  function createLegacyDefaultPartner (
    counterPartyId: string | undefined,
    counterPartyAddress: string | undefined,
  ): CatenaXPartner | undefined {
    const normalizedCounterPartyId = counterPartyId?.trim() ?? ''
    const normalizedCounterPartyAddress = counterPartyAddress?.trim() ?? ''
    if (normalizedCounterPartyId === '' || normalizedCounterPartyAddress === '') {
      return undefined
    }

    return {
      id: createCatenaXPartnerId(normalizedCounterPartyId, normalizedCounterPartyAddress),
      counterPartyId: normalizedCounterPartyId,
      counterPartyAddress: normalizedCounterPartyAddress,
    }
  }

  /**
   * Authenticates using OAuth2 client credentials flow and updates infrastructure token
   */
  async function authenticateAndSetToken (
    infrastructure: InfrastructureConfig,
    oauth2Config: OAuth2ConnectionData,
    refreshTokensCallback?: (infrastructureId: string) => Promise<void>,
  ): Promise<void> {
    // Trigger client-credentials flow
    if (refreshTokensCallback) {
      await refreshTokensCallback(infrastructure.id)
    }
    const result = await authenticateOAuth2ClientCredentials(oauth2Config)
    infrastructure.token = {
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
      expiresAt: result.expiresAt,
      idToken: result.idToken,
    }
  }

  /**
   * Creates an empty infrastructure configuration with default values
   */
  function createEmptyInfrastructure (
    name = 'New Infrastructure',
    template: InfrastructureTemplate = 'full',
  ): InfrastructureConfig {
    return {
      id: generateInfrastructureId(),
      name,
      template,
      auth: { securityType: 'No Authentication' },
      components: createDefaultComponents(),
    }
  }

  /**
   * Creates a default infrastructure from environment variables
   * @param envConfig Environment configuration object containing endpoint paths and identity provider settings
   * @param refreshTokensCallback Optional callback to refresh tokens for the created infrastructure
   */
  async function createDefaultInfrastructureFromEnv (
    envConfig: {
      aasDiscoveryPath?: string
      aasRegistryPath?: string
      submodelRegistryPath?: string
      aasRepoPath?: string
      submodelRepoPath?: string
      conceptDescriptionRepoPath?: string
      companyLookupPath?: string
      dppApiPath?: string
      keycloakActive?: boolean
      keycloakUrl?: string
      keycloakRealm?: string
      keycloakClientId?: string
      oidcActive?: boolean
      oidcUrl?: string
      oidcScope?: string
      oidcClientId?: string
      preconfiguredAuth?: boolean
      preconfiguredAuthClientSecret?: string
    },
    refreshTokensCallback?: (infrastructureId: string) => Promise<void>,
  ): Promise<InfrastructureConfig> {
    const infrastructure = createEmptyInfrastructure('Default Infrastructure')
    infrastructure.isDefault = true

    // Use deterministic ID based on configuration for stability across reloads
    infrastructure.id = generateDeterministicInfrastructureId(envConfig)

    // Populate from environment variables
    if (envConfig.aasDiscoveryPath) {
      infrastructure.components.AASDiscovery.url = envConfig.aasDiscoveryPath
    }
    if (envConfig.aasRegistryPath) {
      infrastructure.components.AASRegistry.url = envConfig.aasRegistryPath
    }
    if (envConfig.submodelRegistryPath) {
      infrastructure.components.SubmodelRegistry.url = envConfig.submodelRegistryPath
    }
    if (envConfig.aasRepoPath) {
      infrastructure.components.AASRepo.url = envConfig.aasRepoPath
    }
    if (envConfig.submodelRepoPath) {
      infrastructure.components.SubmodelRepo.url = envConfig.submodelRepoPath
    }
    if (envConfig.conceptDescriptionRepoPath) {
      infrastructure.components.ConceptDescriptionRepo.url = envConfig.conceptDescriptionRepoPath
    }
    if (envConfig.companyLookupPath) {
      infrastructure.components.CompanyLookup.url = envConfig.companyLookupPath
    }
    if (envConfig.dppApiPath) {
      infrastructure.components.DppApi.url = envConfig.dppApiPath
    }

    // Precedence logic: Keycloak takes precedence over generic OIDC if both are configured
    const hasKeycloakConfig
      = envConfig.keycloakActive
        || (envConfig.keycloakUrl && envConfig.keycloakRealm && envConfig.keycloakClientId)
    const hasOidcConfig = envConfig.oidcActive || (envConfig.oidcUrl && envConfig.oidcClientId)

    if (hasKeycloakConfig) {
      // Use Keycloak configuration (takes precedence)
      const oauth2Config: OAuth2ConnectionData = {
        host: envConfig.keycloakUrl! + '/realms/' + envConfig.keycloakRealm!,
        clientId: envConfig.keycloakClientId!,
        authFlow: 'auth-code',
      }

      if (envConfig.preconfiguredAuth) {
        oauth2Config.clientSecret = envConfig.preconfiguredAuthClientSecret
        oauth2Config.authFlow = 'client-credentials'
      }

      infrastructure.auth = {
        securityType: 'OAuth2',
        oauth2: oauth2Config,
      }

      if (envConfig.preconfiguredAuth && oauth2Config) {
        await authenticateAndSetToken(infrastructure, oauth2Config, refreshTokensCallback)
      }
    } else if (hasOidcConfig) {
      // Use generic OIDC configuration (only if Keycloak is not configured)
      const oauth2Config: OAuth2ConnectionData = {
        host: envConfig.oidcUrl!,
        clientId: envConfig.oidcClientId!,
        authFlow: 'auth-code',
      }

      // Store scope for potential use in OAuth2 flow
      if (envConfig.oidcScope) {
        oauth2Config.scope = envConfig.oidcScope
      }

      if (envConfig.preconfiguredAuth) {
        oauth2Config.clientSecret = envConfig.preconfiguredAuthClientSecret
        oauth2Config.authFlow = 'client-credentials'
      }

      infrastructure.auth = {
        securityType: 'OAuth2',
        oauth2: oauth2Config,
      }

      if (envConfig.preconfiguredAuth && oauth2Config) {
        await authenticateAndSetToken(infrastructure, oauth2Config, refreshTokensCallback)
      }
    }

    return infrastructure
  }

  /**
   * Creates an infrastructure from legacy localStorage keys
   * Migrates data from old storage format to new infrastructure format
   */
  function createInfrastructureFromLegacyStorage (): InfrastructureConfig {
    const infrastructure = createEmptyInfrastructure('Legacy Infrastructure')

    // Try to load from old localStorage keys
    const legacyAASDiscoveryURL = window.localStorage.getItem('AASDiscoveryURL')
    const legacyAASRegistryURL = window.localStorage.getItem('AASRegistryURL')
    const legacySubmodelRegistryURL = window.localStorage.getItem('SubmodelRegistryURL')
    const legacyAASRepoURL = window.localStorage.getItem('AASRepoURL')
    const legacySubmodelRepoURL = window.localStorage.getItem('SubmodelRepoURL')
    const legacyConceptDescriptionRepoURL = window.localStorage.getItem('ConceptDescriptionRepoURL')

    if (legacyAASDiscoveryURL) {
      infrastructure.components.AASDiscovery.url = legacyAASDiscoveryURL
    }
    if (legacyAASRegistryURL) {
      infrastructure.components.AASRegistry.url = legacyAASRegistryURL
    }
    if (legacySubmodelRegistryURL) {
      infrastructure.components.SubmodelRegistry.url = legacySubmodelRegistryURL
    }
    if (legacyAASRepoURL) {
      infrastructure.components.AASRepo.url = legacyAASRepoURL
    }
    if (legacySubmodelRepoURL) {
      infrastructure.components.SubmodelRepo.url = legacySubmodelRepoURL
    }
    if (legacyConceptDescriptionRepoURL) {
      infrastructure.components.ConceptDescriptionRepo.url = legacyConceptDescriptionRepoURL
    }

    return normalizeInfrastructureConfig(infrastructure)
  }

  type MatchingEnvConfig = {
    aasDiscoveryPath?: string
    aasRegistryPath?: string
    submodelRegistryPath?: string
    aasRepoPath?: string
    submodelRepoPath?: string
    conceptDescriptionRepoPath?: string
    companyLookupPath?: string
    dppApiPath?: string
    keycloakActive?: boolean
    keycloakUrl?: string
    keycloakRealm?: string
    keycloakClientId?: string
    oidcActive?: boolean
    oidcUrl?: string
    oidcScope?: string
    oidcClientId?: string
    preconfiguredAuth?: boolean
  }

  function isNonEmptyUrl (value?: string): value is string {
    return typeof value === 'string' && value.trim().length > 0
  }

  function hasAnyEnvUrl (envConfig: MatchingEnvConfig): boolean {
    return isNonEmptyUrl(envConfig.aasDiscoveryPath)
      || isNonEmptyUrl(envConfig.aasRegistryPath)
      || isNonEmptyUrl(envConfig.submodelRegistryPath)
      || isNonEmptyUrl(envConfig.aasRepoPath)
      || isNonEmptyUrl(envConfig.submodelRepoPath)
      || isNonEmptyUrl(envConfig.conceptDescriptionRepoPath)
      || isNonEmptyUrl(envConfig.companyLookupPath)
      || isNonEmptyUrl(envConfig.dppApiPath)
  }

  function matchesConfiguredUrl (expected?: string, actual?: string): boolean {
    return !isNonEmptyUrl(expected) || actual === expected
  }

  function matchesInfrastructureUrls (infra: InfrastructureConfig, envConfig: MatchingEnvConfig): boolean {
    return matchesConfiguredUrl(envConfig.aasDiscoveryPath, infra.components.AASDiscovery.url)
      && matchesConfiguredUrl(envConfig.aasRegistryPath, infra.components.AASRegistry.url)
      && matchesConfiguredUrl(envConfig.submodelRegistryPath, infra.components.SubmodelRegistry.url)
      && matchesConfiguredUrl(envConfig.aasRepoPath, infra.components.AASRepo.url)
      && matchesConfiguredUrl(envConfig.submodelRepoPath, infra.components.SubmodelRepo.url)
      && matchesConfiguredUrl(
        envConfig.conceptDescriptionRepoPath,
        infra.components.ConceptDescriptionRepo.url,
      )
      && matchesConfiguredUrl(envConfig.companyLookupPath, infra.components.CompanyLookup.url)
      && matchesConfiguredUrl(envConfig.dppApiPath, infra.components.DppApi.url)
  }

  function hasKeycloakConfig (envConfig: MatchingEnvConfig): boolean {
    return !!envConfig.keycloakActive
      && isNonEmptyUrl(envConfig.keycloakUrl)
      && isNonEmptyUrl(envConfig.keycloakRealm)
      && isNonEmptyUrl(envConfig.keycloakClientId)
  }

  function hasOidcConfig (envConfig: MatchingEnvConfig): boolean {
    const hasOidcUrlAndClientId = isNonEmptyUrl(envConfig.oidcUrl) && isNonEmptyUrl(envConfig.oidcClientId)
    return !hasKeycloakConfig(envConfig) && (!!envConfig.oidcActive || hasOidcUrlAndClientId) && hasOidcUrlAndClientId
  }

  function matchesInfrastructureAuth (infra: InfrastructureConfig, envConfig: MatchingEnvConfig): boolean {
    const expectedAuthFlow = envConfig.preconfiguredAuth ? 'client-credentials' : 'auth-code'
    if (hasKeycloakConfig(envConfig)) {
      const expectedHost = `${envConfig.keycloakUrl}/realms/${envConfig.keycloakRealm}`
      return infra.auth?.securityType === 'OAuth2'
        && infra.auth.oauth2?.host === expectedHost
        && infra.auth.oauth2?.clientId === envConfig.keycloakClientId
        && infra.auth.oauth2?.authFlow === expectedAuthFlow
    }

    if (hasOidcConfig(envConfig)) {
      return infra.auth?.securityType === 'OAuth2'
        && infra.auth.oauth2?.host === envConfig.oidcUrl
        && infra.auth.oauth2?.clientId === envConfig.oidcClientId
        && infra.auth.oauth2?.authFlow === expectedAuthFlow
        && (!envConfig.oidcScope || infra.auth.oauth2?.scope === envConfig.oidcScope)
    }

    return !infra.auth || infra.auth.securityType === 'No Authentication'
  }

  function findMatchingInfrastructure (
    infrastructures: InfrastructureConfig[],
    envConfig: MatchingEnvConfig,
  ): InfrastructureConfig | null {
    if (!hasAnyEnvUrl(envConfig)) {
      return null
    }

    for (const infra of infrastructures) {
      if (matchesInfrastructureUrls(infra, envConfig) && matchesInfrastructureAuth(infra, envConfig)) {
        return infra
      }
    }

    return null
  }

  async function authenticateClientCredentialsInfrastructures (
    infrastructures: InfrastructureConfig[],
    refreshTokensCallback?: (infrastructureId: string) => Promise<void>,
  ): Promise<void> {
    for (const infra of infrastructures) {
      normalizeInfrastructureConfig(infra)
      if (
        infra.auth?.securityType === 'OAuth2'
        && infra.auth.oauth2?.authFlow === 'client-credentials'
        && infra.auth.oauth2.clientSecret
        && !infra.token
      ) {
        await authenticateAndSetToken(infra, infra.auth.oauth2, refreshTokensCallback)
      }
    }
  }

  function ensureDefaultInfrastructure (
    infrastructures: InfrastructureConfig[],
    selectedId: string | null,
  ): void {
    const hasDefault = infrastructures.some(infra => infra.isDefault)
    if (!hasDefault && infrastructures.length > 0) {
      const selectedInfra = infrastructures.find(infra => infra.id === selectedId)
      if (selectedInfra) {
        selectedInfra.isDefault = true
      } else {
        infrastructures[0].isDefault = true
      }
    }
  }

  async function handleLockedYamlConfiguration (
    yamlConfig: { infrastructures: InfrastructureConfig[], defaultInfrastructureId: string | null },
    refreshTokensCallback?: (infrastructureId: string) => Promise<void>,
  ): Promise<{ infrastructures: InfrastructureConfig[], selectedInfrastructureId: string | null }> {
    let selectedId: string | null = yamlConfig.defaultInfrastructureId || yamlConfig.infrastructures[0]?.id || null
    const stored = window.localStorage.getItem('basyxInfrastructures')

    if (stored) {
      try {
        const storage: InfrastructureStorage = JSON.parse(stored)
        storage.infrastructures = storage.infrastructures.map(infra => normalizeInfrastructureConfig(infra))

        for (const yamlInfra of yamlConfig.infrastructures) {
          normalizeInfrastructureConfig(yamlInfra)
          const storedInfra = storage.infrastructures.find(infra => infra.id === yamlInfra.id)
          if (storedInfra) {
            if (storedInfra.token) {
              const candidateToken: unknown = storedInfra.token
              if (
                candidateToken
                && typeof candidateToken === 'object'
                && typeof (candidateToken as any).accessToken === 'string'
              ) {
                yamlInfra.token = candidateToken as typeof yamlInfra.token
              } else {
                console.warn(
                  'Ignoring invalid token data from localStorage for infrastructure:',
                  yamlInfra.id,
                )
              }
            }

            if (storedInfra.isAuthenticated !== undefined) {
              yamlInfra.isAuthenticated = storedInfra.isAuthenticated
            }
          }
        }

        const storedDefaultInfrastructureId
          = storage.defaultInfrastructureId === undefined
            ? storage.infrastructures.find(infra => infra.isDefault)?.id ?? null
            : storage.defaultInfrastructureId
        const defaultInfrastructureUnchanged
          = storedDefaultInfrastructureId === yamlConfig.defaultInfrastructureId

        if (
          defaultInfrastructureUnchanged
          && storage.selectedInfrastructureId
          && yamlConfig.infrastructures.some(infra => infra.id === storage.selectedInfrastructureId)
        ) {
          selectedId = storage.selectedInfrastructureId
        }
      } catch (error) {
        console.warn('Failed to parse localStorage for infrastructure data:', error)
      }
    }

    await authenticateClientCredentialsInfrastructures(yamlConfig.infrastructures, refreshTokensCallback)

    return {
      infrastructures: yamlConfig.infrastructures,
      selectedInfrastructureId: selectedId,
    }
  }

  async function handleEditableYamlConfiguration (
    yamlConfig: { infrastructures: InfrastructureConfig[], defaultInfrastructureId: string | null },
    refreshTokensCallback?: (infrastructureId: string) => Promise<void>,
  ): Promise<{ infrastructures: InfrastructureConfig[], selectedInfrastructureId: string | null }> {
    const stored = window.localStorage.getItem('basyxInfrastructures')
    const yamlInfraMap = new Map(yamlConfig.infrastructures.map(infra => [infra.id, infra]))
    const mergedInfrastructures: InfrastructureConfig[] = []
    const fallbackSelectedId = yamlConfig.defaultInfrastructureId || yamlConfig.infrastructures[0]?.id || null
    let selectedId: string | null = fallbackSelectedId
    const navigationStore = useNavigationStore()

    if (stored) {
      try {
        const storage: InfrastructureStorage = JSON.parse(stored)
        storage.infrastructures = storage.infrastructures.map(infra => normalizeInfrastructureConfig(infra))

        for (const yamlInfra of yamlConfig.infrastructures) {
          normalizeInfrastructureConfig(yamlInfra)
          const storedInfra = storage.infrastructures.find(infra => infra.id === yamlInfra.id)
          if (storedInfra) {
            const currentYamlHash = computeInfrastructureHash(yamlInfra)
            const storedYamlHash = storedInfra.yamlHash

            if (storedYamlHash && storedYamlHash !== currentYamlHash) {
              storedInfra.yamlConfigOutdated = true
              navigationStore.dispatchSnackbar({
                status: true,
                timeout: 8000,
                color: 'warning',
                btnColor: 'buttonText',
                text: `YAML configuration for "${storedInfra.name}" has been updated, but your local edits take precedence. Review changes in Infrastructure Management.`,
              })
            }

            mergedInfrastructures.push(storedInfra)
          } else {
            yamlInfra.yamlHash = computeInfrastructureHash(yamlInfra)
            mergedInfrastructures.push(yamlInfra)
          }
        }

        for (const storedInfra of storage.infrastructures) {
          if (!yamlInfraMap.has(storedInfra.id)) {
            mergedInfrastructures.push(storedInfra)
          }
        }

        selectedId = (
          storage.selectedInfrastructureId
          && mergedInfrastructures.some(infra => infra.id === storage.selectedInfrastructureId)
        )
          ? storage.selectedInfrastructureId
          : fallbackSelectedId
      } catch (error) {
        console.warn('Failed to parse localStorage, using YAML config only:', error)
        mergedInfrastructures.push(...yamlConfig.infrastructures.map(infra => normalizeInfrastructureConfig(infra)))
        selectedId = fallbackSelectedId
      }
    } else {
      mergedInfrastructures.push(...yamlConfig.infrastructures.map(infra => normalizeInfrastructureConfig(infra)))
    }

    await authenticateClientCredentialsInfrastructures(mergedInfrastructures, refreshTokensCallback)
    ensureDefaultInfrastructure(mergedInfrastructures, selectedId)

    return {
      infrastructures: mergedInfrastructures,
      selectedInfrastructureId: selectedId,
    }
  }

  /**
   * Handles YAML configuration merge with localStorage
   * Implements precedence rules based on ENDPOINT_CONFIG_AVAILABLE
   */
  async function handleYamlConfigurationMerge (
    yamlConfig: { infrastructures: InfrastructureConfig[], defaultInfrastructureId: string | null },
    envConfig: { endpointConfigAvailable?: boolean },
    refreshTokensCallback?: (infrastructureId: string) => Promise<void>,
  ): Promise<{ infrastructures: InfrastructureConfig[], selectedInfrastructureId: string | null }> {
    if (envConfig.endpointConfigAvailable === false) {
      return handleLockedYamlConfiguration(yamlConfig, refreshTokensCallback)
    }

    return handleEditableYamlConfiguration(yamlConfig, refreshTokensCallback)
  }

  /**
   * Handles traditional configuration (env vars and localStorage) without YAML
   */
  async function handleTraditionalConfiguration (
    envConfig: {
      aasDiscoveryPath?: string
      aasRegistryPath?: string
      submodelRegistryPath?: string
      aasRepoPath?: string
      submodelRepoPath?: string
      conceptDescriptionRepoPath?: string
      companyLookupPath?: string
      dppApiPath?: string
      keycloakActive?: boolean
      keycloakUrl?: string
      keycloakRealm?: string
      keycloakClientId?: string
      oidcActive?: boolean
      oidcUrl?: string
      oidcScope?: string
      oidcClientId?: string
      preconfiguredAuth?: boolean
      preconfiguredAuthClientSecret?: string
      endpointConfigAvailable?: boolean
    },
    refreshTokensCallback?: (infrastructureId: string) => Promise<void>,
  ): Promise<{ infrastructures: InfrastructureConfig[], selectedInfrastructureId: string | null }> {
    // If endpointConfigAvailable is false, use environment config but preserve existing infrastructure
    // Strategy: When endpoint configuration is locked (e.g., in production), we need to:
    // 1. Always use URLs and auth settings from environment variables (non-editable by users)
    // 2. BUT preserve the infrastructure ID and token from localStorage if a match exists
    // 3. This ensures OAuth2 flows work correctly (state parameter contains stable infrastructure ID)
    // 4. And user authentication persists across page reloads (token is preserved)
    if (envConfig.endpointConfigAvailable === false) {
      const stored = window.localStorage.getItem('basyxInfrastructures')
      let matchingInfra: InfrastructureConfig | null = null

      if (stored) {
        try {
          const storage: InfrastructureStorage = JSON.parse(stored)
          storage.infrastructures = storage.infrastructures.map(infra => normalizeInfrastructureConfig(infra))
          matchingInfra = findMatchingInfrastructure(storage.infrastructures, envConfig)
        } catch (error) {
          console.warn('Failed to load infrastructure from storage:', error)
        }
      }

      // Matching infrastructure found: reuse it to preserve token and stable ID
      // This is critical for OAuth2 flows - the ID must remain constant across page reloads
      // so the OAuth2 state parameter matches after redirect from identity provider
      if (matchingInfra) {
        matchingInfra.isDefault = true
        return {
          infrastructures: [matchingInfra],
          selectedInfrastructureId: matchingInfra.id,
        }
      }

      // No matching infrastructure found: create new one from environment variables
      // This happens on first load or when env config changes significantly
      // A deterministic ID is generated based on env config (see generateDeterministicInfrastructureId)
      const defaultInfra = await createDefaultInfrastructureFromEnv(envConfig, refreshTokensCallback)
      return {
        infrastructures: [defaultInfra],
        selectedInfrastructureId: defaultInfra.id,
      }
    }

    const stored = window.localStorage.getItem('basyxInfrastructures')
    if (stored) {
      const storage: InfrastructureStorage = JSON.parse(stored)
      storage.infrastructures = storage.infrastructures.map(infra => normalizeInfrastructureConfig(infra))

      // Determine which infrastructure should be selected
      let targetInfraId: string | null = null
      if (
        storage.selectedInfrastructureId
        && storage.infrastructures.some(infra => infra.id === storage.selectedInfrastructureId)
      ) {
        targetInfraId = storage.selectedInfrastructureId
      } else if (storage.infrastructures.length > 0) {
        // Fallback: select default infrastructure or first available one
        const defaultInfra = storage.infrastructures.find(infra => infra.isDefault)
        targetInfraId = defaultInfra ? defaultInfra.id : storage.infrastructures[0].id
      }

      // Ensure at least one infrastructure is marked as default
      const hasDefault = storage.infrastructures.some(infra => infra.isDefault)
      if (!hasDefault && storage.infrastructures.length > 0) {
        storage.infrastructures[0].isDefault = true
      }

      return {
        infrastructures: storage.infrastructures,
        selectedInfrastructureId: targetInfraId,
      }
    } else {
      // Migration from legacy storage
      const legacyInfra = createInfrastructureFromLegacyStorage()
      normalizeInfrastructureConfig(legacyInfra)

      // Check if any legacy URLs exist
      const hasLegacyData = Object.values(legacyInfra.components).some(comp => comp.url.trim() !== '')

      if (hasLegacyData) {
        return {
          infrastructures: [legacyInfra],
          selectedInfrastructureId: legacyInfra.id,
        }
      } else {
        // Create default from environment
        const defaultInfra = await createDefaultInfrastructureFromEnv(envConfig, refreshTokensCallback)
        return {
          infrastructures: [defaultInfra],
          selectedInfrastructureId: defaultInfra.id,
        }
      }
    }
  }

  /**
   * Loads infrastructures from localStorage
   * @param envConfig Environment configuration for creating default infrastructure
   * @param refreshTokensCallback Optional callback to refresh tokens
   * @returns Object containing loaded infrastructures and selected infrastructure ID
   */
  async function loadInfrastructuresFromStorage (
    envConfig: {
      aasDiscoveryPath?: string
      aasRegistryPath?: string
      submodelRegistryPath?: string
      aasRepoPath?: string
      submodelRepoPath?: string
      conceptDescriptionRepoPath?: string
      companyLookupPath?: string
      dppApiPath?: string
      keycloakActive?: boolean
      keycloakUrl?: string
      keycloakRealm?: string
      keycloakClientId?: string
      oidcActive?: boolean
      oidcUrl?: string
      oidcScope?: string
      oidcClientId?: string
      preconfiguredAuth?: boolean
      preconfiguredAuthClientSecret?: string
      endpointConfigAvailable?: boolean
    },
    refreshTokensCallback?: (infrastructureId: string) => Promise<void>,
  ): Promise<{ infrastructures: InfrastructureConfig[], selectedInfrastructureId: string | null }> {
    try {
      // Check if environment variables are configured (backwards compatibility)
      // Environment variables take precedence over YAML to avoid breaking existing deployments
      function isConfiguredString (value: unknown): value is string {
        if (typeof value !== 'string') {
          return false
        }

        const trimmedValue = value.trim()
        return trimmedValue.length > 0
          && !/^\/?__[A-Z0-9_]+_PLACEHOLDER__\/?$/.test(trimmedValue)
      }

      const hasEnvVars
        = isConfiguredString(envConfig.aasDiscoveryPath)
          || isConfiguredString(envConfig.aasRegistryPath)
          || isConfiguredString(envConfig.submodelRegistryPath)
          || isConfiguredString(envConfig.aasRepoPath)
          || isConfiguredString(envConfig.submodelRepoPath)
          || isConfiguredString(envConfig.conceptDescriptionRepoPath)
          || isConfiguredString(envConfig.companyLookupPath)
          || isConfiguredString(envConfig.dppApiPath)
          || envConfig.keycloakActive === true
          || (isConfiguredString(envConfig.keycloakUrl)
            && isConfiguredString(envConfig.keycloakRealm)
            && isConfiguredString(envConfig.keycloakClientId))
          || envConfig.oidcActive === true
          || (isConfiguredString(envConfig.oidcUrl) && isConfiguredString(envConfig.oidcClientId))
      // If environment variables are configured, use traditional configuration (backwards compatibility)
      if (hasEnvVars) {
        return await handleTraditionalConfiguration(envConfig, refreshTokensCallback)
      }

      // No environment variables - try loading YAML configuration
      const { loadInfrastructureConfig } = useInfrastructureConfigLoader()
      const yamlConfig = await loadInfrastructureConfig()

      // If YAML config is available, merge it with localStorage
      if (yamlConfig && yamlConfig.infrastructures.length > 0) {
        return await handleYamlConfigurationMerge(yamlConfig, envConfig, refreshTokensCallback)
      }

      // No env vars and no YAML - proceed with localStorage only
      return await handleTraditionalConfiguration(envConfig, refreshTokensCallback)
    } catch (error) {
      console.error('Error loading infrastructures from storage:', error)
      // Fallback to default
      const defaultInfra = await createDefaultInfrastructureFromEnv(envConfig, refreshTokensCallback)
      return {
        infrastructures: [defaultInfra],
        selectedInfrastructureId: defaultInfra.id,
      }
    }
  }

  /**
   * Saves infrastructures to localStorage
   */
  function saveInfrastructuresToStorage (
    infrastructures: InfrastructureConfig[],
    selectedInfrastructureId: string | null,
  ): void {
    try {
      const storage: InfrastructureStorage = {
        infrastructures: infrastructures.map(infra => normalizeInfrastructureConfig(infra)),
        selectedInfrastructureId,
        defaultInfrastructureId: infrastructures.find(infra => infra.isDefault)?.id ?? null,
      }

      localStorage.setItem('basyxInfrastructures', JSON.stringify(storage))
    } catch (error) {
      console.error('Error saving infrastructures to storage:', error)
    }
  }

  return {
    generateInfrastructureId,
    createEmptyInfrastructure,
    createDefaultInfrastructureFromEnv,
    createInfrastructureFromLegacyStorage,
    loadInfrastructuresFromStorage,
    saveInfrastructuresToStorage,
  }
}
