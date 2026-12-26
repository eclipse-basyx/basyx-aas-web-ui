// SPDX-FileCopyrightText: 2025 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { BaSyxComponent, BaSyxComponentKey, ComponentConnectionResult, ComponentConnectionState, ServiceDescription } from '@/types/BaSyx'
import type { InfrastructureConfig } from '@/types/Infrastructure'
import { defineStore } from 'pinia'
import { COMPANY_LOOKUP_ENDPOINT_PATHS } from '@/composables/Client/CompanyLookup/constants/api'
import { watchFeatureControlClaims } from '@/composables/FeatureControl'
import { useInfrastructureAuth } from '@/composables/Infrastructure/useInfrastructureAuth'
import { useInfrastructureStorage } from '@/composables/Infrastructure/useInfrastructureStorage'
import { type RequestSecurityContext, useRequestHandling } from '@/composables/RequestHandling'
import { useEnvStore } from '@/store/EnvironmentStore'
import { useNavigationStore } from '@/store/NavigationStore'
import {
  DPP_API_CONNECTION_CHECK_PATH,
  getFallbackConnectionFailure,
  isDppApiResult,
  isValidConnectionResponse,
  isValidServiceDescription,
} from '@/utils/ComponentConnectionUtils'
import { isValidCustomHeader } from '@/utils/CustomHeaderUtils'
import {
  AAS_DISCOVERY_ENDPOINT_PATH,
  AAS_REGISTRY_ENDPOINT_PATH,
  AAS_REPOSITORY_ENDPOINT_PATH,
  CONCEPT_DESCRIPTION_REPOSITORY_ENDPOINT_PATH,
  SUBMODEL_REGISTRY_ENDPOINT_PATH,
  SUBMODEL_REPOSITORY_ENDPOINT_PATH,
} from '@/utils/EndpointUrls'
import { getActiveComponentKeys, isComponentActiveForTemplate } from '@/utils/InfrastructureUtils'
import { hasResourceAccessProfile } from '@/utils/ResourceAccessProfile'
import { normalizeEndpointUrl } from '@/utils/url'

export const useInfrastructureStore = defineStore('infrastructureStore', () => {
  // Stores
  const envStore = useEnvStore()
  const navigationStore = useNavigationStore()

  // Initialization state
  const isInitialized = ref(false)
  const initializationPromise = ref<Promise<void> | null>(null)

  // Composables
  const { getRequest } = useRequestHandling()
  const infrastructureStorage = useInfrastructureStorage()
  const infrastructureAuth = useInfrastructureAuth()

  // Computed Properties from Environment Store
  const deploymentEndpointConfigAvailable = computed(() => envStore.getDeploymentEndpointConfigAvailable)
  const EnvAASDiscoveryPath = computed(() => envStore.getEnvAASDiscoveryPath)
  const EnvAASRegistryPath = computed(() => envStore.getEnvAASRegistryPath)
  const EnvSubmodelRegistryPath = computed(() => envStore.getEnvSubmodelRegistryPath)
  const EnvAASRepoPath = computed(() => envStore.getEnvAASRepoPath)
  const EnvSubmodelRepoPath = computed(() => envStore.getEnvSubmodelRepoPath)
  const EnvConceptDescriptionRepoPath = computed(() => envStore.getEnvConceptDescriptionRepoPath)
  const EnvCompanyLookupPath = computed(() => envStore.getEnvCompanyLookupPath)
  const EnvDppApiPath = computed(() => envStore.getEnvDppApiPath)
  const EnvKeycloakActive = computed(() => envStore.getKeycloakActive)
  const EnvKeycloakUrl = computed(() => envStore.getKeycloakUrl)
  const EnvKeycloakRealm = computed(() => envStore.getKeycloakRealm)
  const EnvKeycloakClientId = computed(() => envStore.getKeycloakClientId)
  const EnvOidcActive = computed(() => envStore.getOidcActive)
  const EnvOidcUrl = computed(() => envStore.getOidcUrl)
  const EnvOidcScope = computed(() => envStore.getOidcScope)
  const EnvOidcClientId = computed(() => envStore.getOidcClientId)
  const EnvPreconfiguredAuth = computed(() => envStore.getPreconfiguredAuth)
  const EnvPreconfiguredAuthClientSecret = computed(() => envStore.getPreconfiguredAuthClientSecret)

  // Infrastructure States
  const infrastructures = ref<InfrastructureConfig[]>([])
  const selectedInfrastructureId = ref<string | null>(null)
  const isAuthenticating = ref(false)
  const isTestingConnections = ref(false)

  // Component URL States
  // Force reset to empty strings to prevent any stale values from previous sessions
  const AASDiscoveryURL = ref<string>('')
  const AASRegistryURL = ref<string>('')
  const SubmodelRegistryURL = ref<string>('')
  const AASRepoURL = ref<string>('')
  const SubmodelRepoURL = ref<string>('')
  const ConceptDescriptionRepoURL = ref<string>('')
  const CompanyLookupURL = ref<string>('')
  const DppApiURL = ref<string>('')

  // Reactive BaSyx Components Configurations
  const basyxComponents = reactive<Record<BaSyxComponentKey, BaSyxComponent>>({
    AASDiscovery: {
      url: AASDiscoveryURL,
      loading: ref(false),
      connected: ref(null),
      description: ref(null),
      connect: () => connectComponent('AASDiscovery'),
      label: 'AAS Discovery URL',
      pathCheck: AAS_DISCOVERY_ENDPOINT_PATH,
      additionalParams: '?limit=1',
    },
    AASRegistry: {
      url: AASRegistryURL,
      loading: ref(false),
      connected: ref(null),
      description: ref(null),
      connect: () => connectComponent('AASRegistry'),
      label: 'AAS Registry URL',
      pathCheck: AAS_REGISTRY_ENDPOINT_PATH,
      additionalParams: '?limit=1',
    },
    SubmodelRegistry: {
      url: SubmodelRegistryURL,
      loading: ref(false),
      connected: ref(null),
      description: ref(null),
      connect: () => connectComponent('SubmodelRegistry'),
      label: 'Submodel Registry URL',
      pathCheck: SUBMODEL_REGISTRY_ENDPOINT_PATH,
      additionalParams: '?limit=1',
    },
    AASRepo: {
      url: AASRepoURL,
      loading: ref(false),
      connected: ref(null),
      description: ref(null),
      connect: () => connectComponent('AASRepo'),
      label: 'AAS Repository URL',
      pathCheck: AAS_REPOSITORY_ENDPOINT_PATH,
      additionalParams: '?limit=1',
    },
    SubmodelRepo: {
      url: SubmodelRepoURL,
      loading: ref(false),
      connected: ref(null),
      description: ref(null),
      connect: () => connectComponent('SubmodelRepo'),
      label: 'Submodel Repository URL',
      pathCheck: SUBMODEL_REPOSITORY_ENDPOINT_PATH,
      additionalParams: '?limit=1&level=core',
    },
    ConceptDescriptionRepo: {
      url: ConceptDescriptionRepoURL,
      loading: ref(false),
      connected: ref(null),
      description: ref(null),
      connect: () => connectComponent('ConceptDescriptionRepo'),
      label: 'Concept Description Repository URL',
      pathCheck: CONCEPT_DESCRIPTION_REPOSITORY_ENDPOINT_PATH,
      additionalParams: '?limit=1',
    },
    CompanyLookup: {
      url: CompanyLookupURL,
      loading: ref(false),
      connected: ref(null),
      description: ref(null),
      connect: () => connectComponent('CompanyLookup'),
      label: 'Company Lookup URL',
      pathCheck: COMPANY_LOOKUP_ENDPOINT_PATHS.COMPANIES,
      additionalParams: '?limit=1',
    },
    DppApi: {
      url: DppApiURL,
      loading: ref(false),
      connected: ref(null),
      description: ref(null),
      connect: () => connectComponent('DppApi'),
      label: 'DPP API URL',
      pathCheck: DPP_API_CONNECTION_CHECK_PATH,
    },
  })
  const componentConnectionGenerations = new Map<BaSyxComponentKey, number>()
  const componentConnectionResults = reactive<Partial<Record<BaSyxComponentKey, ComponentConnectionResult>>>({})

  // Getters
  const getInfrastructures = computed(() => infrastructures.value)
  const getSelectedInfrastructureId = computed(() => selectedInfrastructureId.value)
  const getSelectedInfrastructure = computed(() => {
    if (!selectedInfrastructureId.value) {
      return null
    }
    return infrastructures.value.find(infra => infra.id === selectedInfrastructureId.value) || null
  })
  watchFeatureControlClaims(
    () => {
      const infrastructure = getSelectedInfrastructure.value
      return infrastructure?.token?.accessToken
        ? {
            accessToken: infrastructure.token.accessToken,
            expiresAt: infrastructure.token.expiresAt,
            isAuthenticated: infrastructure.isAuthenticated,
          }
        : undefined
    },
    () => envStore.getFeatureControlClaimMappings,
    overrides => envStore.setFeatureControlOverrides(overrides),
  )
  function getActiveComponentUrl (componentKey: BaSyxComponentKey, url: string): string {
    const selectedInfra = getSelectedInfrastructure.value
    if (!selectedInfra) {
      return url
    }
    return isComponentActiveForTemplate(selectedInfra, componentKey) ? url : ''
  }

  const getAASDiscoveryURL = computed(() => getActiveComponentUrl('AASDiscovery', AASDiscoveryURL.value))
  const getAASRegistryURL = computed(() => getActiveComponentUrl('AASRegistry', AASRegistryURL.value))
  const getSubmodelRegistryURL = computed(() =>
    getActiveComponentUrl('SubmodelRegistry', SubmodelRegistryURL.value),
  )
  const getAASRepoURL = computed(() => getActiveComponentUrl('AASRepo', AASRepoURL.value))
  const getSubmodelRepoURL = computed(() => getActiveComponentUrl('SubmodelRepo', SubmodelRepoURL.value))
  const getConceptDescriptionRepoURL = computed(() =>
    getActiveComponentUrl('ConceptDescriptionRepo', ConceptDescriptionRepoURL.value),
  )
  const getCompanyLookupURL = computed(() =>
    getActiveComponentUrl('CompanyLookup', CompanyLookupURL.value),
  )
  const getDppApiURL = computed(() => getActiveComponentUrl('DppApi', DppApiURL.value))
  const getBasyxComponents = computed(() => basyxComponents)
  const getComponentConnectionResults = computed(() => componentConnectionResults)
  const getIsAuthenticating = computed(() => isAuthenticating.value)
  const getIsTestingConnections = computed(() => isTestingConnections.value)

  // Maps BaSyx component keys to their corresponding active-URL getter, so
  // e.g. `ModuleNavigationRouteMeta.needsInfrastructureEndpoints` can check readiness generically.
  const basyxComponentUrlGetters: Record<BaSyxComponentKey, ComputedRef<string>> = {
    AASDiscovery: getAASDiscoveryURL,
    AASRegistry: getAASRegistryURL,
    SubmodelRegistry: getSubmodelRegistryURL,
    AASRepo: getAASRepoURL,
    SubmodelRepo: getSubmodelRepoURL,
    ConceptDescriptionRepo: getConceptDescriptionRepoURL,
    CompanyLookup: getCompanyLookupURL,
    DppApi: getDppApiURL,
  }

  const resourceAccessProfiles = ref<Partial<Record<BaSyxComponentKey, { url: string, infrastructureId: string, enabled: boolean, requestId: number }>>>({})

  let nextProfileRequest = 0

  function supportsResourceAccess (key: BaSyxComponentKey, endpoint?: string): boolean {
    const profile = resourceAccessProfiles.value[key]
    const url = normalizeEndpointUrl(basyxComponentUrlGetters[key]?.value)
    const configuredUrl = normalizeEndpointUrl(getSelectedInfrastructure.value?.components[key]?.url)
    return Boolean(profile?.enabled && url && profile.url === url && profile.url === configuredUrl
      && profile.infrastructureId === getSelectedInfrastructure.value?.id
      && (!endpoint || resourceAccessComponent(endpoint) === key))
  }

  function resourceAccessComponent (endpoint: string): BaSyxComponentKey | undefined {
    for (const key of Object.keys(basyxComponentUrlGetters) as BaSyxComponentKey[]) {
      const path = basyxComponents[key].pathCheck
      const url = normalizeEndpointUrl(basyxComponentUrlGetters[key].value)
      if (!url || !path || key === 'CompanyLookup' || key === 'DppApi') {
        continue
      }
      const root = url.endsWith(path) ? url : `${url}${path}`
      if (endpoint.startsWith(`${root}/`)) {
        return key
      }
    }
    return undefined
  }

  function supportsResourceAccessEndpoint (endpoint: string): boolean {
    const key = resourceAccessComponent(endpoint)
    return key !== undefined && supportsResourceAccess(key, endpoint)
  }

  function isEndpointSet (componentKey: BaSyxComponentKey): boolean {
    const activeComponentUrl = basyxComponentUrlGetters[componentKey]?.value
    return !!activeComponentUrl && activeComponentUrl.trim() !== ''
  }

  const getIsLoginAvailable = computed(() => {
    const infra = getSelectedInfrastructure.value
    if (!infra || !infra.auth || infra.auth.securityType === 'No Authentication') {
      return false
    }
    const allowLogout = envStore.getAllowLogout
    const isOAuth2ClientCredentials = infra.auth.oauth2?.authFlow === 'client-credentials'
    const needsReauthentication = Boolean(infra.token?.accessToken) && infra.isAuthenticated === false
    return (allowLogout || needsReauthentication) && !isOAuth2ClientCredentials
  })

  const getHasAuthenticationCredentials = computed(() => {
    const infra = getSelectedInfrastructure.value
    if (!infra || !infra.auth || infra.auth.securityType === 'No Authentication') {
      return false
    }

    switch (infra.auth.securityType) {
      case 'Basic Authentication': {
        return Boolean(
          infra.auth.basicAuth
          && (infra.auth.basicAuth.username.trim() !== '' || infra.auth.basicAuth.password !== ''),
        )
      }
      case 'Bearer Token': {
        return Boolean(infra.auth.bearerToken?.token.trim())
      }
      case 'Custom Header': {
        return isValidCustomHeader(infra.auth.customHeader)
      }
      case 'OAuth2': {
        return Boolean(infra.token?.accessToken) && infra.isAuthenticated !== false
      }
      default: {
        return false
      }
    }
  })

  function getDefaultInfrastructureId (): string {
    // Look for infrastructure marked as default
    const defaultInfra = infrastructures.value.find(infra => infra.isDefault)
    if (defaultInfra) {
      return defaultInfra.id
    }
    return ''
  }

  // Destructure createEmptyInfrastructure directly, others will be wrapped
  const { createEmptyInfrastructure } = infrastructureStorage

  // Wrapper functions that delegate to storage composable
  async function loadInfrastructuresFromStorage (): Promise<void> {
    const envConfig = {
      aasDiscoveryPath: EnvAASDiscoveryPath.value,
      aasRegistryPath: EnvAASRegistryPath.value,
      submodelRegistryPath: EnvSubmodelRegistryPath.value,
      aasRepoPath: EnvAASRepoPath.value,
      submodelRepoPath: EnvSubmodelRepoPath.value,
      conceptDescriptionRepoPath: EnvConceptDescriptionRepoPath.value,
      companyLookupPath: EnvCompanyLookupPath.value,
      dppApiPath: EnvDppApiPath.value,
      keycloakActive: EnvKeycloakActive.value,
      keycloakUrl: EnvKeycloakUrl.value,
      keycloakRealm: EnvKeycloakRealm.value,
      keycloakClientId: EnvKeycloakClientId.value,
      oidcActive: EnvOidcActive.value,
      oidcUrl: EnvOidcUrl.value,
      oidcScope: EnvOidcScope.value,
      oidcClientId: EnvOidcClientId.value,
      preconfiguredAuth: EnvPreconfiguredAuth.value,
      preconfiguredAuthClientSecret: EnvPreconfiguredAuthClientSecret.value,
      endpointConfigAvailable: deploymentEndpointConfigAvailable.value,
    }

    const result = await infrastructureStorage.loadInfrastructuresFromStorage(envConfig)

    // Set the loaded values. A selection that still exists stays, so a reset shows no switch to another
    // infrastructure in between, e.g. to a module that watches the selected infrastructure.
    const previousSelectedId = selectedInfrastructureId.value
    infrastructures.value = result.infrastructures
    selectedInfrastructureId.value = result.infrastructures.some(infra => infra.id === previousSelectedId)
      ? previousSelectedId
      : result.selectedInfrastructureId
  }

  function saveInfrastructuresToStorage (): void {
    infrastructureStorage.saveInfrastructuresToStorage(infrastructures.value, selectedInfrastructureId.value)
  }

  function dispatchSetDefaultInfrastructure (infrastructureId: string): void {
    for (const infra of infrastructures.value) {
      infra.isDefault = infra.id === infrastructureId ? true : false
      saveInfrastructuresToStorage()
    }
  }

  // Initialize infrastructures on store creation
  initializationPromise.value = (async () => {
    await loadInfrastructuresFromStorage()

    // Save to localStorage after loading to persist any newly created infrastructures
    saveInfrastructuresToStorage()

    // Explicitly set URLs from selected infrastructure after loading
    const initialInfra = getSelectedInfrastructure.value
    if (initialInfra) {
      AASDiscoveryURL.value = initialInfra.components.AASDiscovery.url
      AASRegistryURL.value = initialInfra.components.AASRegistry.url
      SubmodelRegistryURL.value = initialInfra.components.SubmodelRegistry.url
      AASRepoURL.value = initialInfra.components.AASRepo.url
      SubmodelRepoURL.value = initialInfra.components.SubmodelRepo.url
      ConceptDescriptionRepoURL.value = initialInfra.components.ConceptDescriptionRepo.url
      CompanyLookupURL.value = initialInfra.components.CompanyLookup.url
      DppApiURL.value = initialInfra.components.DppApi.url
    }

    // Connect components after infrastructure is loaded and synced
    await nextTick() // Ensure watcher has run
    await connectComponents()

    isInitialized.value = true
  })()

  // Watch for changes to selected infrastructure ID (not the infrastructure object itself)
  // This prevents triggering on token refreshes or other infrastructure mutations
  watch(selectedInfrastructureId, newId => {
    const infra = infrastructures.value.find(i => i.id === newId)
    if (infra) {
      AASDiscoveryURL.value = infra.components.AASDiscovery.url
      AASRegistryURL.value = infra.components.AASRegistry.url
      SubmodelRegistryURL.value = infra.components.SubmodelRegistry.url
      AASRepoURL.value = infra.components.AASRepo.url
      SubmodelRepoURL.value = infra.components.SubmodelRepo.url
      ConceptDescriptionRepoURL.value = infra.components.ConceptDescriptionRepo.url
      CompanyLookupURL.value = infra.components.CompanyLookup.url
      DppApiURL.value = infra.components.DppApi.url
    }
  })

  // Actions
  function dispatchComponentURL (componentKey: BaSyxComponentKey, url: string): void {
    switch (componentKey) {
      case 'AASDiscovery': {
        AASDiscoveryURL.value = url
        break
      }
      case 'AASRegistry': {
        AASRegistryURL.value = url
        break
      }
      case 'SubmodelRegistry': {
        SubmodelRegistryURL.value = url
        break
      }
      case 'AASRepo': {
        AASRepoURL.value = url
        break
      }
      case 'SubmodelRepo': {
        SubmodelRepoURL.value = url
        break
      }
      case 'ConceptDescriptionRepo': {
        ConceptDescriptionRepoURL.value = url
        break
      }
      case 'CompanyLookup': {
        CompanyLookupURL.value = url
        break
      }
      case 'DppApi': {
        DppApiURL.value = url
        break
      }
      default: {
        console.warn(`Unknown component key: ${componentKey}`)
        break
      }
    }

    // Update the selected infrastructure
    if (getSelectedInfrastructure.value) {
      getSelectedInfrastructure.value.components[componentKey].url = url
      saveInfrastructuresToStorage()
    }
  }

  // Infrastructure Actions
  async function dispatchSelectInfrastructure (infrastructureId: string, connect = true): Promise<void> {
    if (!infrastructures.value.some(i => i.id === infrastructureId)) {
      console.error(`[InfrastructureStore] Infrastructure with ID ${infrastructureId} not found`)
      return
    }

    if (selectedInfrastructureId.value !== infrastructureId) {
      navigationStore.dispatchDismissInfrastructureSnackbar()
    }
    selectedInfrastructureId.value = infrastructureId

    saveInfrastructuresToStorage()

    // Only clear lists when actually switching infrastructure (connect=true)
    // During initial load (connect=false), lists should not be cleared
    if (connect) {
      navigationStore.dispatchClearAASList()
      navigationStore.dispatchClearTreeview()
      // Trigger connection check for all components
      await connectComponents()
    }
    // Note: AAS list and treeview reload automatically via watchers when component URLs change
  }

  function dispatchIsTestingConnections (state: boolean): void {
    isTestingConnections.value = state
  }

  function dispatchAddInfrastructure (infrastructure: InfrastructureConfig): void {
    // If this infrastructure is marked as default, unmark all others
    if (infrastructure.isDefault) {
      for (const infra of infrastructures.value) {
        infra.isDefault = false
      }
    }

    infrastructures.value.push(infrastructure)
    saveInfrastructuresToStorage()
  }

  async function dispatchUpdateInfrastructure (infrastructure: InfrastructureConfig): Promise<void> {
    const index = infrastructures.value.findIndex(i => i.id === infrastructure.id)
    if (index !== -1) {
      const connectionConfigurationChanged = infrastructures.value[index].template !== infrastructure.template
        || getActiveComponentKeys(infrastructures.value[index]).join(',') !== getActiveComponentKeys(infrastructure).join(',')
        || Object.keys(basyxComponents).some(key => {
          const componentKey = key as BaSyxComponentKey
          return normalizeEndpointUrl(basyxComponents[componentKey].url)
            !== normalizeEndpointUrl(infrastructure.components[componentKey].url)
        })
      // If this infrastructure is marked as default, unmark all others
      if (infrastructure.isDefault) {
        for (const infra of infrastructures.value) {
          if (infra.id !== infrastructure.id) {
            infra.isDefault = false
          }
        }
      }

      infrastructures.value[index] = infrastructure

      if (process.env.NODE_ENV === 'development') {
        console.warn('[InfrastructureStore] Updated infrastructure:', {
          id: infrastructure.id,
          name: infrastructure.name,
          hasToken: !!infrastructure.token?.accessToken,
        })
      }

      saveInfrastructuresToStorage()

      if (selectedInfrastructureId.value === infrastructure.id) {
        AASDiscoveryURL.value = infrastructure.components.AASDiscovery.url
        AASRegistryURL.value = infrastructure.components.AASRegistry.url
        SubmodelRegistryURL.value = infrastructure.components.SubmodelRegistry.url
        AASRepoURL.value = infrastructure.components.AASRepo.url
        SubmodelRepoURL.value = infrastructure.components.SubmodelRepo.url
        ConceptDescriptionRepoURL.value = infrastructure.components.ConceptDescriptionRepo.url
        CompanyLookupURL.value = infrastructure.components.CompanyLookup.url
        DppApiURL.value = infrastructure.components.DppApi.url
        if (connectionConfigurationChanged) {
          await connectComponents()
        }
      }
    }
  }

  async function dispatchDeleteInfrastructure (infrastructureId: string): Promise<void> {
    const index = infrastructures.value.findIndex(i => i.id === infrastructureId)
    if (index !== -1) {
      const wasSelected = selectedInfrastructureId.value === infrastructureId
      infrastructures.value.splice(index, 1)

      // If we deleted the selected infrastructure, select another one
      if (wasSelected) {
        if (infrastructures.value.length > 0) {
          // Switch to first available infrastructure with full connection and reload
          await dispatchSelectInfrastructure(infrastructures.value[0].id)
        } else {
          // Create a new default infrastructure if none exist
          const envConfig = {
            aasDiscoveryPath: EnvAASDiscoveryPath.value,
            aasRegistryPath: EnvAASRegistryPath.value,
            submodelRegistryPath: EnvSubmodelRegistryPath.value,
            aasRepoPath: EnvAASRepoPath.value,
            submodelRepoPath: EnvSubmodelRepoPath.value,
            conceptDescriptionRepoPath: EnvConceptDescriptionRepoPath.value,
            companyLookupPath: EnvCompanyLookupPath.value,
            dppApiPath: EnvDppApiPath.value,
            keycloakActive: EnvKeycloakActive.value,
            keycloakUrl: EnvKeycloakUrl.value,
            keycloakRealm: EnvKeycloakRealm.value,
            keycloakClientId: EnvKeycloakClientId.value,
            preconfiguredAuth: EnvPreconfiguredAuth.value,
            preconfiguredAuthClientSecret: EnvPreconfiguredAuthClientSecret.value,
          }
          const defaultInfra = await infrastructureStorage.createDefaultInfrastructureFromEnv(envConfig)
          infrastructures.value.push(defaultInfra)
          await dispatchSelectInfrastructure(defaultInfra.id)
        }
      } else {
        // Just save if we deleted a non-selected infrastructure
        saveInfrastructuresToStorage()
      }
    }
  }

  function dispatchUpdateInfrastructureAuth (infrastructureId: string, auth: InfrastructureConfig['auth']): void {
    const infrastructure = infrastructures.value.find(i => i.id === infrastructureId)
    if (infrastructure && auth) {
      infrastructure.auth = auth
      saveInfrastructuresToStorage()
    }
  }

  async function dispatchResetToDefaultInfrastructures (): Promise<void> {
    // Store the currently selected infrastructure ID before clearing
    const previousSelectedId = selectedInfrastructureId.value

    // Clear infrastructure data from localStorage
    localStorage.removeItem('basyxInfrastructures')

    // Reload infrastructures from storage - this will recreate from env vars or create empty infrastructure
    await loadInfrastructuresFromStorage()

    // What the AAS list watches, as it has seen it since the load. The list reloads by itself when one of them changes.
    // The load may already have selected another infrastructure, e.g. when the selected one no longer exists.
    const aasListSources = (): Array<string | null> => [selectedInfrastructureId.value, getAASRegistryURL.value, getAASRepoURL.value]
    const previousAasListSources = aasListSources()

    // Determine which infrastructure to select after reset
    let targetInfraId: string | null = null

    // Check if the previously selected infrastructure still exists after reset
    if (previousSelectedId && infrastructures.value.some(infra => infra.id === previousSelectedId)) {
      targetInfraId = previousSelectedId
    } else {
      // Select the preconfigured/default infrastructure
      const defaultInfra = infrastructures.value.find(infra => infra.isDefault)
      if (defaultInfra) {
        targetInfraId = defaultInfra.id
      } else if (infrastructures.value.length > 0) {
        // Fallback: select first available infrastructure
        targetInfraId = infrastructures.value[0].id
      }
    }

    // Update selected infrastructure ID
    if (targetInfraId) {
      selectedInfrastructureId.value = targetInfraId
    }

    // Save the reset state to localStorage
    saveInfrastructuresToStorage()

    // Update URL refs from selected infrastructure
    const selectedInfra = getSelectedInfrastructure.value
    if (selectedInfra) {
      AASDiscoveryURL.value = selectedInfra.components.AASDiscovery.url
      AASRegistryURL.value = selectedInfra.components.AASRegistry.url
      SubmodelRegistryURL.value = selectedInfra.components.SubmodelRegistry.url
      AASRepoURL.value = selectedInfra.components.AASRepo.url
      SubmodelRepoURL.value = selectedInfra.components.SubmodelRepo.url
      ConceptDescriptionRepoURL.value = selectedInfra.components.ConceptDescriptionRepo.url
      CompanyLookupURL.value = selectedInfra.components.CompanyLookup.url
      DppApiURL.value = selectedInfra.components.DppApi.url
    }

    const aasListReloadsItself = aasListSources().some((source, index) => source !== previousAasListSources[index])

    // Clear AAS list and treeview. Reload the list only if it doesn't by itself, a second load would request it twice.
    navigationStore.dispatchClearAASList()
    if (!aasListReloadsItself) {
      navigationStore.dispatchTriggerAASListReload()
    }
    navigationStore.dispatchClearTreeview()

    // Reconnect to all components
    await connectComponents()
  }

  // Wrapper functions that delegate to auth composable
  async function refreshInfrastructureTokens (
    infrastructureId?: string,
  ): Promise<Array<{ infraId: string, infraName: string, error: string }>> {
    const failures = await infrastructureAuth.refreshInfrastructureTokens(infrastructures.value, infrastructureId)

    // Save updated tokens to storage if any were refreshed
    const totalAuthenticatedInfrastructures = infrastructures.value.filter(
      infra => infra.auth?.securityType === 'OAuth2' && infra.token,
    ).length

    if (failures.length < totalAuthenticatedInfrastructures) {
      saveInfrastructuresToStorage()
    }

    return failures
  }

  function setAuthenticationStatusForInfrastructure (infrastructureId: string, state: boolean): void {
    infrastructureAuth.setAuthenticationStatusForInfrastructure(infrastructures.value, infrastructureId, state)
  }

  /**
   * Wait for the store to finish initializing
   * Used by router to ensure infrastructures are loaded before processing OAuth2 callbacks
   */
  async function waitForInitialization (): Promise<void> {
    if (isInitialized.value) {
      return
    }
    if (initializationPromise.value) {
      await initializationPromise.value
    }
  }

  async function connectComponents (): Promise<void> {
    // Ensure that Object.keys returns RepositoryKey[]
    const keys = Object.keys(basyxComponents) as BaSyxComponentKey[]

    const connectionPromises: Promise<void>[] = []

    // Get the current selected infrastructure
    const selectedInfra = getSelectedInfrastructure.value

    if (!selectedInfra) {
      console.warn('[InfrastructureStore] No infrastructure selected for connection')
      return
    }

    const activeKeys = getActiveComponentKeys(selectedInfra)

    for (const repoKey of keys) {
      if (!activeKeys.includes(repoKey)) {
        invalidateComponentConnection(repoKey)
        delete componentConnectionResults[repoKey]
        basyxComponents[repoKey].connected = null
        basyxComponents[repoKey].loading = false
        basyxComponents[repoKey].description = null
        continue
      }

      // Use URL from the selected infrastructure
      const infraUrl = selectedInfra.components[repoKey]?.url || ''

      if (infraUrl.trim() === '') {
        invalidateComponentConnection(repoKey)
        // If infrastructure has no URL for this component, mark as not connected
        basyxComponents[repoKey].connected = false
        basyxComponents[repoKey].loading = false
        basyxComponents[repoKey].description = null
        componentConnectionResults[repoKey] = {
          state: 'not-configured', infrastructureId: selectedInfra.id, url: '',
        }
      } else {
        // Only set URL if it has actually changed to avoid triggering watchers unnecessarily
        if (normalizeEndpointUrl(basyxComponents[repoKey].url) !== normalizeEndpointUrl(infraUrl)) {
          basyxComponents[repoKey].url = infraUrl
        }
        connectionPromises.push(connectComponent(repoKey))
      }
    }

    await Promise.all(connectionPromises)
  }

  function invalidateComponentConnection (componentKey: BaSyxComponentKey): number {
    const generation = (componentConnectionGenerations.get(componentKey) ?? 0) + 1
    componentConnectionGenerations.set(componentKey, generation)
    return generation
  }

  function isCurrentComponentConnection (
    componentKey: BaSyxComponentKey,
    generation: number,
    infrastructureId: string | null,
    requestedUrl: string,
  ): boolean {
    return componentConnectionGenerations.get(componentKey) === generation
      && selectedInfrastructureId.value === infrastructureId
      && normalizeEndpointUrl(basyxComponents[componentKey].url) === requestedUrl
  }

  async function checkComponentConnection (
    componentKey: BaSyxComponentKey,
    url: string,
    securityContext?: RequestSecurityContext,
    isCurrent: () => boolean = () => true,
  ): Promise<{ state: ComponentConnectionState, description?: ServiceDescription, invalidResponse?: true } | undefined> {
    const component = basyxComponents[componentKey]
    const base = normalizeEndpointUrl(url)
    if (!base) {
      return { state: 'not-configured' }
    }

    const suffix = component.pathCheck ?? ''
    const root = suffix && base.endsWith(suffix) ? base.slice(0, -suffix.length) : base
    const context = `Connecting to ${component.label}`
    const options = securityContext ? {} : { connectionCheck: componentKey }
    const description = await getRequest(
      `${root}/description`, context, true, new Headers(), options, 'auto', securityContext,
    )
    if (!isCurrent()) {
      return
    }
    if (description.success && isValidServiceDescription(description.data)) {
      return { state: 'connected', description: { profiles: [...description.data.profiles] } }
    }

    // A 404 Result for the unknown DPP shows that the DPP API answers
    const isDppApi = componentKey === 'DppApi'
    const fallback = await getRequest(
      `${root}${suffix}${component.additionalParams ?? ''}`, context, false, new Headers(),
      isDppApi ? { ...options, suppressStatuses: [404] } : options, 'auto', securityContext,
    )
    if (!isCurrent()) {
      return
    }
    if (fallback.success && isValidConnectionResponse(componentKey, fallback.data)) {
      return { state: 'connected' }
    }
    if (isDppApi && fallback.status === 404 && isDppApiResult(fallback.data)) {
      return { state: 'connected' }
    }
    return {
      state: getFallbackConnectionFailure(description, fallback),
      ...(fallback.success ? { invalidResponse: true as const } : {}),
    }
  }

  function showInvalidConnectionResponse (componentKey: BaSyxComponentKey, infrastructureId: string | null): void {
    if (infrastructureId !== selectedInfrastructureId.value) {
      return
    }
    navigationStore.dispatchSnackbar({
      status: true,
      timeout: 8000,
      color: 'error',
      btnColor: 'buttonText',
      baseError: 'Unexpected AAS server response',
      extendedError: `${basyxComponents[componentKey].label} did not return the expected AAS API response. Check the configured endpoint.`,
      infrastructureId: infrastructureId ?? undefined,
    })
  }

  // Draft probes return their local result without changing saved URLs, generations,
  // descriptions, access profiles, loading flags, or connection outcomes.
  async function probeComponentConnection (
    componentKey: BaSyxComponentKey,
    url: string,
    infrastructure: InfrastructureConfig | null = getSelectedInfrastructure.value,
  ): Promise<boolean> {
    const securityContext = infrastructure
      ? {
          infrastructure: {
            ...infrastructure,
            components: {
              ...infrastructure.components,
              [componentKey]: { ...infrastructure.components[componentKey], url },
            },
          },
          isolateAuthenticationFailures: true,
        }
      : undefined
    try {
      const result = await checkComponentConnection(componentKey, url, securityContext)
      if (result?.invalidResponse) {
        showInvalidConnectionResponse(componentKey, infrastructure?.id ?? null)
      }
      return result?.state === 'connected'
    } catch {
      return false
    }
  }

  async function connectComponent (componentKey: BaSyxComponentKey): Promise<void> {
    const component = basyxComponents[componentKey]
    const url = normalizeEndpointUrl(component.url)
    const infrastructureId = selectedInfrastructureId.value
    const generation = invalidateComponentConnection(componentKey)
    const isCurrent = () => isCurrentComponentConnection(componentKey, generation, infrastructureId, url)
    const profile = { url, infrastructureId: infrastructureId ?? '', enabled: false, requestId: ++nextProfileRequest }
    resourceAccessProfiles.value[componentKey] = profile
    component.description = null
    component.loading = true
    componentConnectionResults[componentKey] = { state: 'checking', infrastructureId, url }

    try {
      const result = await checkComponentConnection(componentKey, url, undefined, isCurrent)
      if (!result || !isCurrent()) {
        return
      }
      component.loading = false
      component.connected = result.state === 'connected'
      component.description = result.description ?? null
      componentConnectionResults[componentKey] = { state: result.state, infrastructureId, url }
      if (url && !component.connected && deploymentEndpointConfigAvailable.value) {
        localStorage.removeItem(componentKey + 'URL')
      }
      profile.enabled = hasResourceAccessProfile(result.description)
      resourceAccessProfiles.value[componentKey] = { ...profile }
      if (result.invalidResponse) {
        showInvalidConnectionResponse(componentKey, infrastructureId)
      }
    } catch (error) {
      if (!isCurrent()) {
        return
      }
      component.loading = false
      component.connected = false
      componentConnectionResults[componentKey] = { state: 'configuration-error', infrastructureId, url }
      console.error(`Error connecting to ${component.label}:`, error)
    }
  }

  return {
    // Getters
    getInfrastructures,
    getSelectedInfrastructureId,
    getSelectedInfrastructure,
    isInitialized,
    getAASDiscoveryURL,
    getAASRegistryURL,
    getSubmodelRegistryURL,
    getAASRepoURL,
    getSubmodelRepoURL,
    getConceptDescriptionRepoURL,
    getCompanyLookupURL,
    getDppApiURL,
    getBasyxComponents,
    getComponentConnectionResults,
    getDefaultInfrastructureId,
    getIsAuthenticating,
    getIsTestingConnections,
    getIsLoginAvailable,
    getHasAuthenticationCredentials,

    // Actions
    isEndpointSet,
    dispatchComponentURL,
    dispatchSelectInfrastructure,
    dispatchAddInfrastructure,
    dispatchUpdateInfrastructure,
    dispatchDeleteInfrastructure,
    dispatchUpdateInfrastructureAuth,
    dispatchSetDefaultInfrastructure,
    dispatchResetToDefaultInfrastructures,
    createEmptyInfrastructure,
    refreshInfrastructureTokens,
    setAuthenticationStatusForInfrastructure,
    waitForInitialization,
    connectComponents,
    connectComponent,
    probeComponentConnection,
    supportsResourceAccess,
    resourceAccessComponent,
    supportsResourceAccessEndpoint,
    dispatchIsTestingConnections,
  }
})
