// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { BaSyxComponentKey } from '@/types/BaSyx'
import type {
  CatenaXAccessMode,
  CatenaXPartner,
  InfrastructureAuth,
  InfrastructureConfig,
  ParsedInfrastructureConfig,
  YamlComponentConfig,
  YamlInfrastructureConfig,
  YamlInfrastructuresConfig,
  YamlSecurityConfig,
} from '@/types/Infrastructure'
import { createCatenaXPartnerId } from '@/utils/CatenaXPartnerUtils'
import { isValidCustomHeader } from '@/utils/CustomHeaderUtils'
import {
  getEndpointFieldsForTemplate,
  normalizeInfrastructureTemplate,
} from '@/utils/InfrastructureUtils'
import { parseTrustedOrigin } from '@/utils/TrustedOriginUtils'

/**
 * Composable for parsing YAML infrastructure configuration
 * Converts YAML format (camelCase, baseUrl) to internal format (PascalCase, url)
 */
export function useInfrastructureYamlParser (): {
  parseYamlConfig: (yamlConfig: YamlInfrastructuresConfig) => ParsedInfrastructureConfig
  validateYamlConfig: (config: unknown) => config is YamlInfrastructuresConfig
  generateYamlInfrastructureId: (yamlKey: string) => string
} {
  /**
   * Maps YAML component keys (camelCase) to internal BaSyx component keys (PascalCase)
   */
  const componentKeyMap: Record<string, BaSyxComponentKey> = {
    aasDiscovery: 'AASDiscovery',
    aasRegistry: 'AASRegistry',
    submodelRegistry: 'SubmodelRegistry',
    aasRepository: 'AASRepo',
    submodelRepository: 'SubmodelRepo',
    conceptDescriptionRepository: 'ConceptDescriptionRepo',
    companyLookup: 'CompanyLookup',
    dppApi: 'DppApi',
  }

  /**
   * Maps YAML security type to internal security type
   */
  function mapSecurityType (yamlType: string): InfrastructureAuth['securityType'] {
    switch (yamlType) {
      case 'none': {
        return 'No Authentication'
      }
      case 'basic': {
        return 'Basic Authentication'
      }
      case 'bearer': {
        return 'Bearer Token'
      }
      case 'oauth2': {
        return 'OAuth2'
      }
      case 'custom-header': {
        return 'Custom Header'
      }
      default: {
        console.warn(`Unknown security type: ${yamlType}, defaulting to 'No Authentication'`)
        return 'No Authentication'
      }
    }
  }

  /**
   * Maps YAML OAuth2 flow to internal format
   */
  function mapOAuth2Flow (yamlFlow: string): 'auth-code' | 'client-credentials' {
    switch (yamlFlow) {
      case 'auth_code': {
        return 'auth-code'
      }
      case 'client_credentials': {
        return 'client-credentials'
      }
      default: {
        console.warn(`Unknown OAuth2 flow: ${yamlFlow}, defaulting to 'auth-code'`)
        return 'auth-code'
      }
    }
  }

  /**
   * Converts YAML security configuration to internal auth configuration
   */
  function parseSecurityConfig (yamlSecurity: YamlSecurityConfig): InfrastructureAuth {
    const auth: InfrastructureAuth = {
      securityType: mapSecurityType(yamlSecurity.type),
    }

    if (!yamlSecurity.config) {
      return auth
    }

    const config = yamlSecurity.config

    switch (yamlSecurity.type) {
      case 'basic': {
        if (config.username && config.password) {
          auth.basicAuth = {
            username: config.username,
            password: config.password,
          }
        } else {
          console.warn('Basic authentication requires username and password')
        }
        break
      }

      case 'bearer': {
        if (config.token) {
          auth.bearerToken = {
            token: config.token,
          }
        } else {
          console.warn('Bearer token authentication requires a token')
        }
        break
      }

      case 'oauth2': {
        if (config.issuer && config.clientId) {
          auth.oauth2 = {
            host: config.issuer,
            clientId: config.clientId,
            authFlow: config.flow ? mapOAuth2Flow(config.flow) : 'auth-code',
            scope: config.scope || '',
          }

          if (config.clientSecret) {
            auth.oauth2.clientSecret = config.clientSecret
          }
        } else {
          console.warn('OAuth2 authentication requires issuer and clientId')
        }
        break
      }

      case 'custom-header': {
        const customHeader = { name: config.headerName, value: config.headerValue }
        if (isValidCustomHeader(customHeader)) {
          auth.customHeader = { ...customHeader, name: customHeader.name.trim() }
        } else {
          console.warn('Custom header authentication requires a valid headerName and headerValue as non-empty strings')
        }
        break
      }
    }

    return auth
  }

  /**
   * Generates a stable infrastructure ID based on YAML key
   */
  function generateYamlInfrastructureId (yamlKey: string): string {
    return `yaml_${yamlKey}`
  }

  function parseCatenaXConfig (yamlConfig: YamlInfrastructureConfig): InfrastructureConfig['catenaX'] {
    if (normalizeInfrastructureTemplate(yamlConfig.template) !== 'catena-x') {
      return undefined
    }

    const accessMode = normalizeCatenaXAccessMode(yamlConfig.catenaX?.accessMode)
    const proxyId = yamlConfig.catenaX?.edc?.proxyId?.trim()
    const dspEndpoint = yamlConfig.catenaX?.edc?.dspEndpoint?.trim()
    const dataplaneUrl = yamlConfig.catenaX?.edc?.dataplaneUrl?.trim()
    const uniquePartners = parseCatenaXPartners(yamlConfig)
    const requestedDefaultPartnerId = yamlConfig.catenaX?.edc?.defaultPartnerId?.trim()
    const defaultPartner = uniquePartners.find(partner => partner.id === requestedDefaultPartnerId)
      ?? uniquePartners[0]

    if (accessMode === 'direct') {
      return { accessMode }
    }

    if (!proxyId) {
      return accessMode === 'edc' ? { accessMode: 'edc' } : undefined
    }

    return {
      accessMode: 'edc',
      edc: {
        proxyId,
        ...(dspEndpoint && { dspEndpoint }),
        ...(dataplaneUrl && { dataplaneUrl }),
        defaultCounterPartyId: defaultPartner?.counterPartyId,
        defaultCounterPartyAddress: defaultPartner?.counterPartyAddress,
        defaultPartnerId: defaultPartner?.id,
        partners: uniquePartners.length > 0 ? uniquePartners : undefined,
      },
    }
  }

  function normalizeCatenaXAccessMode (value: unknown): CatenaXAccessMode | undefined {
    return value === 'direct' || value === 'edc' ? value : undefined
  }

  function parseCatenaXPartners (yamlConfig: YamlInfrastructureConfig): CatenaXPartner[] {
    const partners = yamlConfig.catenaX?.edc?.partners
      ?.map(partner => ({
        id: partner.id?.trim() || createCatenaXPartnerId(partner.counterPartyId ?? '', partner.counterPartyAddress ?? ''),
        name: partner.name?.trim() || undefined,
        counterPartyId: partner.counterPartyId?.trim() ?? '',
        counterPartyAddress: partner.counterPartyAddress?.trim() ?? '',
      }))
      .filter(partner => partner.id !== '' && partner.counterPartyId !== '' && partner.counterPartyAddress !== '')

    const legacyDefaultPartner = createLegacyDefaultPartner(
      yamlConfig.catenaX?.edc?.defaultCounterPartyId,
      yamlConfig.catenaX?.edc?.defaultCounterPartyAddress,
    )

    return Array.from(
      new Map([
        ...(legacyDefaultPartner ? [legacyDefaultPartner] : []),
        ...(partners ?? []),
      ].map(partner => [`${partner.counterPartyId}::${partner.counterPartyAddress}`, partner])).values(),
    )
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
   * Parses a single YAML infrastructure configuration
   */
  function parseInfrastructure (
    yamlKey: string,
    yamlConfig: YamlInfrastructureConfig,
    isDefault = false,
  ): InfrastructureConfig {
    const template = normalizeInfrastructureTemplate(yamlConfig.template)
    const infrastructure: InfrastructureConfig = {
      id: generateYamlInfrastructureId(yamlKey),
      name: yamlConfig.name || yamlKey,
      template,
      isDefault,
      auth: parseSecurityConfig(yamlConfig.security),
      components: {
        AASDiscovery: { url: '' },
        AASRegistry: { url: '' },
        SubmodelRegistry: { url: '' },
        AASRepo: { url: '' },
        SubmodelRepo: { url: '' },
        ConceptDescriptionRepo: { url: '' },
        CompanyLookup: { url: '' },
        DppApi: { url: '' },
      },
    }

    if (Array.isArray(yamlConfig.trustedOrigins)) {
      const trustedOrigins = yamlConfig.trustedOrigins.flatMap(value => {
        const origin = parseTrustedOrigin(value)
        if (!origin) {
          console.warn(`Ignoring invalid trusted origin: ${String(value)}`)
        }
        return origin ? [origin] : []
      })
      if (trustedOrigins.length > 0) {
        infrastructure.trustedOrigins = trustedOrigins
      }
    }

    const catenaX = parseCatenaXConfig(yamlConfig)
    if (catenaX) {
      infrastructure.catenaX = catenaX
    }

    function applyYamlComponentToKeys (
      yamlComponent: YamlComponentConfig | undefined,
      componentKeys: BaSyxComponentKey[],
    ): void {
      if (!yamlComponent?.baseUrl) {
        return
      }

      for (const componentKey of componentKeys) {
        infrastructure.components[componentKey].url = yamlComponent.baseUrl

        if (
          yamlComponent.hasRegistryIntegration !== undefined
          && (componentKey === 'AASRepo' || componentKey === 'SubmodelRepo')
        ) {
          infrastructure.components[componentKey].hasRegistryIntegration
            = yamlComponent.hasRegistryIntegration
        }

        if (yamlComponent.hasDiscoveryIntegration !== undefined && componentKey === 'AASRegistry') {
          infrastructure.components[componentKey].hasDiscoveryIntegration
            = yamlComponent.hasDiscoveryIntegration
        }
      }
    }

    // `components` is optional in YAML (e.g. pure Catena-X EDC configs only need `catenaX`).
    const yamlComponents = yamlConfig.components ?? {}

    // Map YAML component configurations to internal structure
    for (const [yamlKey, internalKey] of Object.entries(componentKeyMap)) {
      const yamlComponent = yamlComponents[yamlKey as keyof typeof yamlComponents]
      applyYamlComponentToKeys(yamlComponent, [internalKey])
    }

    // Map grouped endpoint configurations for templates such as mono-repo and Catena-X.
    for (const endpointField of getEndpointFieldsForTemplate(template)) {
      const yamlComponent = yamlComponents[
        endpointField.yamlKey as keyof typeof yamlComponents
      ]
      applyYamlComponentToKeys(yamlComponent, endpointField.componentKeys)
    }

    return infrastructure
  }

  /**
   * Parses the complete YAML configuration
   */
  function parseYamlConfig (yamlConfig: YamlInfrastructuresConfig): ParsedInfrastructureConfig {
    const infrastructures: InfrastructureConfig[] = []
    let defaultInfrastructureId: string | null = null

    if (!yamlConfig.infrastructures) {
      console.warn('No infrastructures found in YAML configuration')
      return { infrastructures, defaultInfrastructureId }
    }

    const defaultKey = yamlConfig.infrastructures.default

    // Parse each infrastructure
    for (const [key, value] of Object.entries(yamlConfig.infrastructures)) {
      // Skip the 'default' key
      if (key === 'default' || typeof value === 'string') {
        continue
      }

      const yamlInfra = value as YamlInfrastructureConfig
      const isDefault = key === defaultKey
      const infrastructure = parseInfrastructure(key, yamlInfra, isDefault)

      infrastructures.push(infrastructure)

      if (isDefault) {
        defaultInfrastructureId = infrastructure.id
      }
    }

    // If no default was set, use the first infrastructure
    if (!defaultInfrastructureId && infrastructures.length > 0) {
      infrastructures[0].isDefault = true
      defaultInfrastructureId = infrastructures[0].id
    }

    return { infrastructures, defaultInfrastructureId }
  }

  /**
   * Validates YAML configuration structure
   */
  function validateYamlConfig (config: unknown): config is YamlInfrastructuresConfig {
    if (!config || typeof config !== 'object') {
      console.error('Invalid YAML configuration: not an object')
      return false
    }

    const configObj = config as Record<string, unknown>
    if (!configObj.infrastructures || typeof configObj.infrastructures !== 'object') {
      console.error('Invalid YAML configuration: missing or invalid infrastructures')
      return false
    }

    return true
  }

  return {
    parseYamlConfig,
    validateYamlConfig,
    generateYamlInfrastructureId,
  }
}
