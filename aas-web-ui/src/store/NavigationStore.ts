// SPDX-FileCopyrightText: 2024 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type {
  AutoSyncType,
  ModuleNavigationRoute,
  PlatformType,
  PluginType,
  RegisteredQueryParamType,
  SnackbarType,
  StatusCheckType,
} from '@/types/Application'
import type { LocationQuery } from 'vue-router'
import { defineStore } from 'pinia'
import { checkSemanticId } from '@/utils/AAS/SemanticIdUtils'
import { useEnvStore } from './EnvironmentStore'

type RouterNavigationTarget = {
  name?: string
  path?: string
  query?: LocationQuery
}

type NavigationRouter = {
  currentRoute: {
    value: {
      name: unknown
      query: LocationQuery
    }
  }
  push: (target: RouterNavigationTarget) => unknown
}

type RouteTransition = 'infrastructure-switch'

export const useNavigationStore = defineStore('navigationStore', () => {
  // States
  const drawerState = ref(true)
  const Snackbar = ref<SnackbarType>({} as SnackbarType)
  const autoSync = ref<AutoSyncType>({ state: false, interval: 3000 } as AutoSyncType)
  const statusCheck = ref<StatusCheckType>({ state: false, interval: 10_000 } as StatusCheckType)
  const isMobile = ref(false)
  const platform = ref<PlatformType>({} as PlatformType)
  const plugins = ref<PluginType[]>([])
  const triggerAASListReload = ref(0)
  const clearAASList = ref(0)
  const clearTreeview = ref(0)
  const triggerAASListScroll = ref(0)
  const triggerTreeviewReload = ref(0)
  const urlQuery = ref<LocationQuery>({} as LocationQuery)
  const moduleRoutes = ref<Array<ModuleNavigationRoute>>([])
  const routeTransition = ref<RouteTransition | null>(null)
  const aasListHeightOffset = ref(0) // How far the divider between AAS list and AAS details was dragged down, in px
  const aasListDraggedHeightOffset = ref(0) // As dragged; a smaller window shows less of it, a larger one restores it

  // Core query params that are always allowed (UI framework params)
  const coreQueryParams = [
    'aas',
    'path',
    'fragment',
    'view',
    'aasSearch',
    'aasQuery',
    'aasSearchScope',
    'smSearch',
    'smQuery',
  ]

  // Query params registered by plugins (dynamic, based on active plugin)
  const registeredQueryParams = ref<RegisteredQueryParamType[]>([])

  // Getters
  const getDrawerState = computed(() => drawerState.value)
  const getSnackbar = computed(() => Snackbar.value)
  const getAutoSync = computed(() => autoSync.value)
  const getStatusCheck = computed(() => statusCheck.value)
  const getIsMobile = computed(() => isMobile.value)
  const getPlatform = computed(() => platform.value)
  const getPlugins = computed(() => plugins.value)
  const getTriggerAASListReload = computed(() => triggerAASListReload.value)
  const getClearAASList = computed(() => clearAASList.value)
  const getAasListHeightOffset = computed(() => aasListHeightOffset.value)
  const getAasListDraggedHeightOffset = computed(() => aasListDraggedHeightOffset.value)
  const getClearTreeview = computed(() => clearTreeview.value)
  const getTriggerAASListScroll = computed(() => triggerAASListScroll.value)
  const getTriggerTreeviewReload = computed(() => triggerTreeviewReload.value)
  const getUrlQuery = computed(() => urlQuery.value)
  const getModuleRoutes = computed(() => moduleRoutes.value)
  const getRouteTransition = computed(() => routeTransition.value)
  const getCoreQueryParams = computed(() => coreQueryParams)
  const getRegisteredQueryParams = computed(() => registeredQueryParams.value)

  const envStore = useEnvStore()

  // Actions
  function dispatchDrawerState (dispatchedDrawerState: boolean): void {
    drawerState.value = dispatchedDrawerState
  }

  function dispatchSnackbar (snackbarObj: SnackbarType): void {
    Snackbar.value = snackbarObj
  }

  function dispatchDismissInfrastructureSnackbar (): void {
    if (Snackbar.value.infrastructureId) {
      Snackbar.value = { status: false }
    }
  }

  function dispatchAutoSync (updatedAutoSync: AutoSyncType): void {
    autoSync.value = updatedAutoSync
  }

  function dispatchStatusCheck (updatedStatusCheck: StatusCheckType): void {
    statusCheck.value = updatedStatusCheck
  }

  function dispatchAasListHeightOffset (offset: number): void {
    aasListHeightOffset.value = offset
  }

  function dispatchAasListDraggedHeightOffset (offset: number): void {
    aasListDraggedHeightOffset.value = offset
  }

  function dispatchIsMobile (dispatchedIsMobile: boolean): void {
    isMobile.value = dispatchedIsMobile
  }

  function dispatchPlatform (dispatchedPlatform: PlatformType): void {
    platform.value = dispatchedPlatform
  }

  function dispatchPlugins (dispatchedPlugins: PluginType[]): void {
    plugins.value = dispatchedPlugins
  }

  function dispatchTriggerAASListReload (): void {
    triggerAASListReload.value += 1
  }

  function dispatchClearAASList (): void {
    clearAASList.value += 1
  }

  function dispatchClearTreeview (): void {
    clearTreeview.value += 1
  }

  function dispatchTriggerAASListScroll (): void {
    triggerAASListScroll.value += 1
  }

  function dispatchTriggerTreeviewReload (): void {
    triggerTreeviewReload.value += 1
  }

  function dispatchUrlQuery (query: LocationQuery): void {
    urlQuery.value = query
  }

  function dispatchModuleRoutes (routes: ModuleNavigationRoute[]): void {
    moduleRoutes.value = routes
  }

  function dispatchRouteTransition (transition: RouteTransition | null): void {
    routeTransition.value = transition
  }

  /**
   * Registers a query parameter for a specific plugin (identified by semanticId).
   * This allows the plugin to preserve its query params when active.
   *
   * @param paramName - The name of the query parameter to register
   * @param semanticId - The semanticId of the plugin registering the param
   */
  function registerQueryParam (paramName: string, semanticId: string): void {
    // Avoid duplicates
    const exists = registeredQueryParams.value.some(
      p => p.paramName === paramName && p.semanticId === semanticId,
    )
    if (!exists) {
      registeredQueryParams.value.push({ paramName, semanticId })
    }
  }

  /**
   * Unregisters a query parameter for a specific plugin.
   *
   * @param paramName - The name of the query parameter to unregister
   * @param semanticId - The semanticId of the plugin unregistering the param
   */
  function unregisterQueryParam (paramName: string, semanticId: string): void {
    registeredQueryParams.value = registeredQueryParams.value.filter(
      p => !(p.paramName === paramName && p.semanticId === semanticId),
    )
  }

  /**
   * Unregisters all query parameters for a specific plugin.
   *
   * @param semanticId - The semanticId of the plugin to unregister all params for
   */
  function unregisterAllQueryParamsForPlugin (semanticId: string): void {
    registeredQueryParams.value = registeredQueryParams.value.filter(p => p.semanticId !== semanticId)
  }

  /**
   * Gets all allowed query params for a given node/element.
   * Returns core params plus any params registered by plugins whose semanticId matches the node's semanticId.
   * Uses checkSemanticId for proper semanticId comparison (handles IRI variants, versions, etc.)
   *
   * @param node - The currently selected node/element (optional)
   * @returns Array of allowed query param names
   */
  function getAllowedQueryParams (node?: any): string[] {
    const allowed = [...coreQueryParams]
    if (node) {
      // Use checkSemanticId for proper comparison of semanticIds
      // This handles IRI variants (with/without trailing slash), version matching, EClass IRDI, IEC CDD, etc.
      const pluginParams = registeredQueryParams.value
        .filter(p => checkSemanticId(node, p.semanticId))
        .map(p => p.paramName)
      allowed.push(...pluginParams)
    }
    return allowed
  }

  /**
   * Filters a query object to only include allowed params.
   * Logs a warning for any params that are removed.
   *
   * @param query - The query object to filter
   * @param node - The currently selected node/element (optional)
   * @returns Object with filtered query and array of removed param names
   */
  function filterQueryParams (
    query: LocationQuery,
    node?: any,
  ): { filteredQuery: LocationQuery, removedParams: string[] } {
    const allowedParams = getAllowedQueryParams(node)
    const filteredQuery: LocationQuery = {}
    const removedParams: string[] = []

    for (const key of Object.keys(query)) {
      if (allowedParams.includes(key)) {
        filteredQuery[key] = query[key]
      } else {
        removedParams.push(key)
      }
    }

    if (removedParams.length > 0) {
      console.warn(
        `[NavigationStore] Removed non-core query params: ${removedParams.join(', ')}. `
        + `If these params should be preserved, the plugin should register them using registerQueryParam(). `
        + `Allowed params: ${allowedParams.join(', ')}`,
      )
    }

    return { filteredQuery, removedParams }
  }

  // Navigates from Viewer (Either SMViewer of AASViewer) to the corresponding Editor Mode
  function navigateToEditorMode (router: NavigationRouter): void {
    if (!envStore.getAllowEditing) {
      return
    }
    if (router.currentRoute.value.name === 'AASViewer') {
      router.push({ path: '/aaseditor', query: router.currentRoute.value.query })
    } else if (router.currentRoute.value.name === 'SMViewer') {
      router.push({ path: '/smeditor', query: router.currentRoute.value.query })
    }
  }

  function navigateToViewerMode (router: NavigationRouter): void {
    if (router.currentRoute.value.name === 'AASEditor') {
      router.push({ name: 'AASViewer', query: router.currentRoute.value.query })
    } else if (router.currentRoute.value.name === 'SMEditor') {
      router.push({ path: '/smviewer', query: router.currentRoute.value.query })
    }
  }

  return {
    // Getters
    getDrawerState,
    getSnackbar,
    getAutoSync,
    getStatusCheck,
    getIsMobile,
    getPlatform,
    getPlugins,
    getTriggerAASListReload,
    getClearAASList,
    getAasListHeightOffset,
    getAasListDraggedHeightOffset,
    getClearTreeview,
    getTriggerAASListScroll,
    getTriggerTreeviewReload,
    getUrlQuery,
    getModuleRoutes,
    getRouteTransition,
    getCoreQueryParams,
    getRegisteredQueryParams,

    // Actions
    dispatchDrawerState,
    dispatchSnackbar,
    dispatchDismissInfrastructureSnackbar,
    dispatchAutoSync,
    dispatchStatusCheck,
    dispatchIsMobile,
    dispatchAasListHeightOffset,
    dispatchAasListDraggedHeightOffset,
    dispatchPlatform,
    dispatchPlugins,
    dispatchTriggerAASListReload,
    dispatchClearAASList,
    dispatchClearTreeview,
    dispatchTriggerAASListScroll,
    dispatchTriggerTreeviewReload,
    dispatchUrlQuery,
    dispatchModuleRoutes,
    dispatchRouteTransition,
    navigateToEditorMode,
    navigateToViewerMode,
    registerQueryParam,
    unregisterQueryParam,
    unregisterAllQueryParamsForPlugin,
    getAllowedQueryParams,
    filterQueryParams,
  }
})
