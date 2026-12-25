// SPDX-FileCopyrightText: 2024 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { FeatureControlOverrides } from '@/utils/FeatureControl'
import { defineStore } from 'pinia'
import { urlRegex } from '@/composables/UrlUtils'
import { base64Decode } from '@/utils/EncodeDecodeUtils'

const isProduction = import.meta.env.MODE === 'production'

// Helper function for extracting initial URL query parameter
function extractInitialUrlQueryParameter (): any {
  const params = new URLSearchParams(window.location.search)
  return Object.fromEntries(params.entries())
}

// Helper function to parse boolean environment variables
// Handles both quoted ("true") and unquoted (true/True/TRUE) YAML values
function parseBooleanEnv (value: string): boolean {
  return value?.toLowerCase() === 'true'
}

function withProductionPlaceholder (value: string | undefined, placeholder: string): string {
  return value || (isProduction ? placeholder : '')
}

export function decodeProductionBase64 (value: string): string {
  if (value === '' || value.includes('PLACEHOLDER')) {
    return ''
  }
  const decoded = base64Decode(value)
  if (decoded === '') {
    console.warn('[EnvironmentStore] FEATURE_CONTROL_CLAIM_MAPPINGS could not be decoded.')
    return ''
  }
  return decoded
}

export const useEnvStore = defineStore('envStore', () => {
  const initialUrlQueryParameter = ref(extractInitialUrlQueryParameter())

  // States
  const basePath = ref(withProductionPlaceholder(import.meta.env.VITE_BASE_PATH, '/__BASE_PATH_PLACEHOLDER__/'))
  const logoLightPath = ref(withProductionPlaceholder(import.meta.env.VITE_LOGO_LIGHT_PATH, '/__LOGO_LIGHT_PATH_PLACEHOLDER__/'))
  const logoDarkPath = ref(withProductionPlaceholder(import.meta.env.VITE_LOGO_DARK_PATH, '/__LOGO_DARK_PATH_PLACEHOLDER__/'))
  const copyrightName = ref(withProductionPlaceholder(import.meta.env.VITE_COPYRIGHT_NAME, '/__COPYRIGHT_NAME_PLACEHOLDER__/'))
  const legalNoticeUrl = ref(withProductionPlaceholder(import.meta.env.VITE_LEGAL_NOTICE_URL, '/__LEGAL_NOTICE_URL_PLACEHOLDER__/'))
  const privacyPolicyUrl = ref(withProductionPlaceholder(import.meta.env.VITE_PRIVACY_POLICY_URL, '/__PRIVACY_POLICY_URL_PLACEHOLDER__/'))
  const aasDiscoveryPath = ref(withProductionPlaceholder(import.meta.env.VITE_AAS_DISCOVERY_PATH, '/__AAS_DISCOVERY_PATH_PLACEHOLDER__/'))
  const aasRegistryPath = ref(withProductionPlaceholder(import.meta.env.VITE_AAS_REGISTRY_PATH, '/__AAS_REGISTRY_PATH_PLACEHOLDER__/'))
  const submodelRegistryPath = ref(withProductionPlaceholder(import.meta.env.VITE_SUBMODEL_REGISTRY_PATH, '/__SUBMODEL_REGISTRY_PATH_PLACEHOLDER__/'))
  const aasRepoPath = ref(withProductionPlaceholder(import.meta.env.VITE_AAS_REPO_PATH, '/__AAS_REPO_PATH_PLACEHOLDER__/'))
  const submodelRepoPath = ref(withProductionPlaceholder(import.meta.env.VITE_SUBMODEL_REPO_PATH, '/__SUBMODEL_REPO_PATH_PLACEHOLDER__/'))
  const conceptDescriptionRepoPath = ref(withProductionPlaceholder(import.meta.env.VITE_CD_REPO_PATH, '/__CD_REPO_PATH_PLACEHOLDER__/'))
  const companyLookupPath = ref(withProductionPlaceholder(import.meta.env.VITE_COMPANY_LOOKUP_PATH, '/__COMPANY_LOOKUP_PATH_PLACEHOLDER__/'))
  const dppApiPath = ref(withProductionPlaceholder(import.meta.env.VITE_DPP_API_PATH, '/__DPP_API_PATH_PLACEHOLDER__/'))
  const primaryLightColor = ref(withProductionPlaceholder(import.meta.env.VITE_PRIMARY_LIGHT_COLOR, '/__PRIMARY_LIGHT_COLOR_PLACEHOLDER__/'))
  const primaryDarkColor = ref(withProductionPlaceholder(import.meta.env.VITE_PRIMARY_DARK_COLOR, '/__PRIMARY_DARK_COLOR_PLACEHOLDER__/'))
  const influxdbToken = ref(withProductionPlaceholder(import.meta.env.VITE_INFLUXDB_TOKEN, '/__INFLUXDB_TOKEN_PLACEHOLDER__/'))
  const keycloakActive = ref(withProductionPlaceholder(import.meta.env.VITE_KEYCLOAK_ACTIVE, '/__KEYCLOAK_ACTIVE_PLACEHOLDER__/'))
  const keycloakUrl = ref(withProductionPlaceholder(import.meta.env.VITE_KEYCLOAK_URL, '/__KEYCLOAK_URL_PLACEHOLDER__/'))
  const keycloakRealm = ref(withProductionPlaceholder(import.meta.env.VITE_KEYCLOAK_REALM, '/__KEYCLOAK_REALM_PLACEHOLDER__/'))
  const keycloakClientId = ref(withProductionPlaceholder(import.meta.env.VITE_KEYCLOAK_CLIENT_ID, '/__KEYCLOAK_CLIENT_ID_PLACEHOLDER__/'))
  const featureControlClaimMappings = ref(isProduction
    ? decodeProductionBase64('/__FEATURE_CONTROL_CLAIM_MAPPINGS_BASE64_PLACEHOLDER__/')
    : (import.meta.env.VITE_FEATURE_CONTROL_CLAIM_MAPPINGS || ''))
  const oidcActive = ref(withProductionPlaceholder(import.meta.env.VITE_OIDC_ACTIVE, '/__OIDC_ACTIVE_PLACEHOLDER__/'))
  const oidcUrl = ref(withProductionPlaceholder(import.meta.env.VITE_OIDC_URL, '/__OIDC_URL_PLACEHOLDER__/'))
  const oidcScope = ref(withProductionPlaceholder(import.meta.env.VITE_OIDC_SCOPE, '/__OIDC_SCOPE_PLACEHOLDER__/'))
  const oidcClientId = ref(withProductionPlaceholder(import.meta.env.VITE_OIDC_CLIENT_ID, '/__OIDC_CLIENT_ID_PLACEHOLDER__/'))
  const preconfiguredAuth = ref(withProductionPlaceholder(import.meta.env.VITE_PRECONFIGURED_AUTH, '/__PRECONFIGURED_AUTH_PLACEHOLDER__/'))
  const preconfiguredAuthClientSecret = ref(withProductionPlaceholder(import.meta.env.VITE_PRECONFIGURED_AUTH_CLIENT_SECRET, '/__PRECONFIGURED_AUTH_CLIENT_SECRET_PLACEHOLDER__/'))
  const endpointConfigAvailable = ref(withProductionPlaceholder(import.meta.env.VITE_ENDPOINT_CONFIG_AVAILABLE, '/__ENDPOINT_CONFIG_AVAILABLE_PLACEHOLDER__/'))
  const singleAas = ref(withProductionPlaceholder(import.meta.env.VITE_SINGLE_AAS, '/__SINGLE_AAS_PLACEHOLDER__/'))
  const singleAasRedirect = ref(withProductionPlaceholder(import.meta.env.VITE_SINGLE_AAS_REDIRECT, '/__SINGLE_AAS_REDIRECT_PLACEHOLDER__/'))
  const smViewerEditor = ref(withProductionPlaceholder(import.meta.env.VITE_SM_VIEWER_EDITOR, '/__SM_VIEWER_EDITOR_PLACEHOLDER__/'))
  const singleSm = ref(withProductionPlaceholder(import.meta.env.VITE_SINGLE_SM, '/__SINGLE_SM_PLACEHOLDER__/'))
  const singleSmRedirect = ref(withProductionPlaceholder(import.meta.env.VITE_SINGLE_SM_REDIRECT, '/__SINGLE_SM_REDIRECT_PLACEHOLDER__/'))
  const allowEditing = ref(withProductionPlaceholder(import.meta.env.VITE_ALLOW_EDITING, '/__ALLOW_EDITING_PLACEHOLDER__/'))
  const allowUploading = ref(withProductionPlaceholder(import.meta.env.VITE_ALLOW_UPLOADING, '/__ALLOW_UPLOADING_PLACEHOLDER__/'))
  const allowLogout = ref(withProductionPlaceholder(import.meta.env.VITE_ALLOW_LOGOUT, '/__ALLOW_LOGOUT_PLACEHOLDER__/'))
  const basicAuthActive = ref(withProductionPlaceholder(import.meta.env.VITE_BASIC_AUTH_ACTIVE, '/__BASIC_AUTH_ACTIVE_PLACEHOLDER__/'))
  const basicAuthUsername = ref(withProductionPlaceholder(import.meta.env.VITE_BASIC_AUTH_USERNAME, '/__BASIC_AUTH_USERNAME_PLACEHOLDER__/'))
  const basicAuthPassword = ref(withProductionPlaceholder(import.meta.env.VITE_BASIC_AUTH_PASSWORD, '/__BASIC_AUTH_PASSWORD_PLACEHOLDER__/'))
  const editorIdPrefix = ref(withProductionPlaceholder(import.meta.env.VITE_EDITOR_ID_PREFIX, '/__EDITOR_ID_PREFIX_PLACEHOLDER__/'))
  const authorizationPrefix = ref(withProductionPlaceholder(import.meta.env.VITE_AUTHORIZATION_HEADER_PREFIX, '/__AUTHORIZATION_HEADER_PREFIX_PLACEHOLDER__/'))
  const authorizationDescriptionEndpointExemption = ref(withProductionPlaceholder(import.meta.env.VITE_AUTHORIZATION_HEADER_DESCRIPTION_ENDPOINT_EXEMPTION, '/__AUTHORIZATION_HEADER_DESCRIPTION_ENDPOINT_EXEMPTION_PLACEHOLDER__/'))
  const startPageRouteName = ref(withProductionPlaceholder(import.meta.env.VITE_START_PAGE_ROUTE_NAME, '/__START_PAGE_ROUTE_NAME_PLACEHOLDER__/'))
  const featureControlOverrides = ref<FeatureControlOverrides | null>(null)
  const companyLookupDomain = ref(withProductionPlaceholder(import.meta.env.VITE_COMPANY_LOOKUP_DOMAIN, '/__COMPANY_LOOKUP_DOMAIN_PLACEHOLDER__/'))

  // Getters
  const getEnvBasePath = computed(() => basePath.value)
  const getEnvLogoLightPath = computed(() => logoLightPath.value)
  const getEnvLogoDarkPath = computed(() => logoDarkPath.value)
  const getEnvCopyrightName = computed(() => copyrightName.value)
  const getEnvLegalNoticeUrl = computed(() => legalNoticeUrl.value)
  const getEnvPrivacyPolicyUrl = computed(() => privacyPolicyUrl.value)
  const getEnvAASDiscoveryPath = computed(() => aasDiscoveryPath.value)
  const getEnvAASRegistryPath = computed(() => aasRegistryPath.value)
  const getEnvSubmodelRegistryPath = computed(() => submodelRegistryPath.value)
  const getEnvAASRepoPath = computed(() => aasRepoPath.value)
  const getEnvSubmodelRepoPath = computed(() => submodelRepoPath.value)
  const getEnvConceptDescriptionRepoPath = computed(() => conceptDescriptionRepoPath.value)
  const getEnvCompanyLookupPath = computed(() => companyLookupPath.value)
  const getEnvDppApiPath = computed(() => dppApiPath.value)
  const getEnvPrimaryLightColor = computed(() => primaryLightColor.value)
  const getEnvPrimaryDarkColor = computed(() => primaryDarkColor.value)
  const getEnvInfluxdbToken = computed(() => influxdbToken.value)
  const getKeycloakActive = computed(() => parseBooleanEnv(keycloakActive.value))
  const getKeycloakUrl = computed(() => keycloakUrl.value)
  const getKeycloakRealm = computed(() => keycloakRealm.value)
  const getKeycloakClientId = computed(() => keycloakClientId.value)
  const getFeatureControlClaimMappings = computed(() => featureControlClaimMappings.value)
  const getOidcActive = computed(() => parseBooleanEnv(oidcActive.value))
  const getOidcUrl = computed(() => oidcUrl.value)
  const getOidcScope = computed(() => oidcScope.value)
  const getOidcClientId = computed(() => oidcClientId.value)
  const getPreconfiguredAuth = computed(
    () =>
      !Object.hasOwn(initialUrlQueryParameter.value, 'ignorePreConfAuth')
      && parseBooleanEnv(preconfiguredAuth.value),
  )
  const getPreconfiguredAuthClientSecret = computed(() => preconfiguredAuthClientSecret.value)
  const getDeploymentEndpointConfigAvailable = computed(() => parseBooleanEnv(endpointConfigAvailable.value))
  const getEndpointConfigAvailable = computed(() => featureControlOverrides.value?.endpointConfigAvailable ?? getDeploymentEndpointConfigAvailable.value)
  const getSingleAas = computed(() => featureControlOverrides.value?.singleAas ?? parseBooleanEnv(singleAas.value))
  const getSingleAasRedirect = computed(() => {
    if (getSingleAas.value && singleAasRedirect.value) {
      if (urlRegex.test(singleAasRedirect.value)) {
        return singleAasRedirect.value
      }
      return undefined
    }
    return undefined
  })
  const getSmViewerEditor = computed(() => featureControlOverrides.value?.smViewerEditor ?? parseBooleanEnv(smViewerEditor.value))
  const getSingleSm = computed(() => featureControlOverrides.value?.singleSm ?? parseBooleanEnv(singleSm.value))
  const getSingleSmRedirect = computed(() => {
    if (getSingleSm.value && singleSmRedirect.value) {
      if (urlRegex.test(singleSmRedirect.value)) {
        return singleSmRedirect.value
      }
      return undefined
    }
    return undefined
  })
  const getAllowEditing = computed(() => featureControlOverrides.value?.allowEditing ?? parseBooleanEnv(allowEditing.value))
  const getAllowUploading = computed(() => featureControlOverrides.value?.allowUploading ?? parseBooleanEnv(allowUploading.value))
  const getAllowLogout = computed(() => featureControlOverrides.value?.allowLogout ?? parseBooleanEnv(allowLogout.value))
  const getBasicAuthActive = computed(() => parseBooleanEnv(basicAuthActive.value))
  const getBasicAuthUsername = computed(() => basicAuthUsername.value)
  const getBasicAuthPassword = computed(() => basicAuthPassword.value)
  const getEditorIdPrefix = computed(() => {
    editorIdPrefix.value = editorIdPrefix.value.trim()

    // Ensures editorIdPrefix ends with '/'
    if (editorIdPrefix.value !== '' && !editorIdPrefix.value.endsWith('/')) {
      editorIdPrefix.value += '/'
    }
    return editorIdPrefix.value
  })
  const getAuthorizationPrefix = computed(() => authorizationPrefix.value)
  const getAuthorizationDescriptionEndpointExemption = computed(() =>
    parseBooleanEnv(authorizationDescriptionEndpointExemption.value),
  )

  const getStartPageRouteName = computed(() => {
    const value = (startPageRouteName.value || '').trim()
    if (value === '' || value.includes('PLACEHOLDER')) {
      return ''
    }
    return value
  })
  const getCompanyLookupDomain = computed(() => companyLookupDomain.value)

  // Maps env variable names to their corresponding getter, so
  // e.g. `ModuleNavigationRouteMeta.needsEnvVariables` can check readiness generically.
  const envVariableGetters: Record<string, ComputedRef<string | boolean | undefined>> = {
    BASE_PATH: getEnvBasePath,
    LOGO_LIGHT_PATH: getEnvLogoLightPath,
    LOGO_DARK_PATH: getEnvLogoDarkPath,
    COPYRIGHT_NAME: getEnvCopyrightName,
    LEGAL_NOTICE_URL: getEnvLegalNoticeUrl,
    PRIVACY_POLICY_URL: getEnvPrivacyPolicyUrl,
    AAS_DISCOVERY_PATH: getEnvAASDiscoveryPath,
    AAS_REGISTRY_PATH: getEnvAASRegistryPath,
    SUBMODEL_REGISTRY_PATH: getEnvSubmodelRegistryPath,
    AAS_REPO_PATH: getEnvAASRepoPath,
    SUBMODEL_REPO_PATH: getEnvSubmodelRepoPath,
    CD_REPO_PATH: getEnvConceptDescriptionRepoPath,
    COMPANY_LOOKUP_PATH: getEnvCompanyLookupPath,
    DPP_API_PATH: getEnvDppApiPath,
    PRIMARY_LIGHT_COLOR: getEnvPrimaryLightColor,
    PRIMARY_DARK_COLOR: getEnvPrimaryDarkColor,
    INFLUXDB_TOKEN: getEnvInfluxdbToken,
    KEYCLOAK_ACTIVE: getKeycloakActive,
    KEYCLOAK_URL: getKeycloakUrl,
    KEYCLOAK_REALM: getKeycloakRealm,
    KEYCLOAK_CLIENT_ID: getKeycloakClientId,
    FEATURE_CONTROL_CLAIM_MAPPINGS: getFeatureControlClaimMappings,
    OIDC_ACTIVE: getOidcActive,
    OIDC_URL: getOidcUrl,
    OIDC_SCOPE: getOidcScope,
    OIDC_CLIENT_ID: getOidcClientId,
    PRECONFIGURED_AUTH: getPreconfiguredAuth,
    PRECONFIGURED_AUTH_CLIENT_SECRET: getPreconfiguredAuthClientSecret,
    ENDPOINT_CONFIG_AVAILABLE: getEndpointConfigAvailable,
    SINGLE_AAS: getSingleAas,
    SINGLE_AAS_REDIRECT: getSingleAasRedirect,
    SM_VIEWER_EDITOR: getSmViewerEditor,
    SINGLE_SM: getSingleSm,
    SINGLE_SM_REDIRECT: getSingleSmRedirect,
    ALLOW_EDITING: getAllowEditing,
    ALLOW_UPLOADING: getAllowUploading,
    ALLOW_LOGOUT: getAllowLogout,
    BASIC_AUTH_ACTIVE: getBasicAuthActive,
    BASIC_AUTH_USERNAME: getBasicAuthUsername,
    BASIC_AUTH_PASSWORD: getBasicAuthPassword,
    EDITOR_ID_PREFIX: getEditorIdPrefix,
    AUTHORIZATION_HEADER_PREFIX: getAuthorizationPrefix,
    AUTHORIZATION_HEADER_DESCRIPTION_ENDPOINT_EXEMPTION: getAuthorizationDescriptionEndpointExemption,
    START_PAGE_ROUTE_NAME: getStartPageRouteName,
    COMPANY_LOOKUP_DOMAIN: getCompanyLookupDomain,
  }

  // Actions
  function setFeatureControlOverrides (overrides: FeatureControlOverrides | null): void {
    featureControlOverrides.value = overrides
  }

  function isEnvVariableSet (envVariableName: string): boolean {
    const envVariableGetter = envVariableGetters[envVariableName]
    if (!envVariableGetter) {
      return false
    }
    const value = envVariableGetter.value

    // Boolean-flag env variables (e.g. VITE_KEYCLOAK_ACTIVE) are considered "set" per default
    if (typeof value === 'boolean') {
      return true
    }

    const trimmedValue = (value || '').trim()
    return trimmedValue !== '' && !trimmedValue.includes('PLACEHOLDER')
  }

  function setSingleAas (singleAasValue: string): void {
    singleAas.value = singleAasValue
  }

  function setSingleSm (singleSmValue: string): void {
    singleSm.value = singleSmValue
  }

  function setSmViewerEditor (smViewerEditorValue: string): void {
    smViewerEditor.value = smViewerEditorValue
  }

  function setAllowEditing (allowEditingValue: string): void {
    allowEditing.value = allowEditingValue
  }

  function setAllowUploading (allowUploadingValue: string): void {
    allowUploading.value = allowUploadingValue
  }

  function setAllowLogout (allowLogoutValue: string): void {
    allowLogout.value = allowLogoutValue
  }

  function setEndpointConfigAvailable (endpointConfigAvailableValue: string): void {
    endpointConfigAvailable.value = endpointConfigAvailableValue
  }

  return {
    // Getters
    getEnvBasePath,
    getEnvLogoLightPath,
    getEnvLogoDarkPath,
    getEnvCopyrightName,
    getEnvLegalNoticeUrl,
    getEnvPrivacyPolicyUrl,
    getEnvAASDiscoveryPath,
    getEnvAASRegistryPath,
    getEnvSubmodelRegistryPath,
    getEnvAASRepoPath,
    getEnvSubmodelRepoPath,
    getEnvConceptDescriptionRepoPath,
    getEnvCompanyLookupPath,
    getEnvDppApiPath,
    getEnvPrimaryLightColor,
    getEnvPrimaryDarkColor,
    getEnvInfluxdbToken,
    getKeycloakActive,
    getKeycloakUrl,
    getKeycloakRealm,
    getKeycloakClientId,
    getFeatureControlClaimMappings,
    getOidcActive,
    getOidcUrl,
    getOidcScope,
    getOidcClientId,
    getPreconfiguredAuth,
    getPreconfiguredAuthClientSecret,
    getDeploymentEndpointConfigAvailable,
    getEndpointConfigAvailable,
    getSingleAas,
    getSingleAasRedirect,
    getSmViewerEditor,
    getSingleSm,
    getSingleSmRedirect,
    getAllowEditing,
    getAllowUploading,
    getAllowLogout,
    getBasicAuthActive,
    getBasicAuthUsername,
    getBasicAuthPassword,
    getEditorIdPrefix,
    getAuthorizationPrefix,
    getAuthorizationDescriptionEndpointExemption,
    getStartPageRouteName,
    getCompanyLookupDomain,

    // Actions
    setFeatureControlOverrides,
    isEnvVariableSet,
    setSingleAas,
    setSingleSm,
    setSmViewerEditor,
    setAllowEditing,
    setAllowUploading,
    setAllowLogout,
    setEndpointConfigAvailable,
  }
})
