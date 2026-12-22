// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { ModuleNavigationRoute } from '@/types/Application'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, nextTick, reactive, ref } from 'vue'
import { buildModuleRouteMeta, buildValidatedModuleChildRoutes } from '@/utils/ModuleRouteUtils'

function createModuleRoute (route: {
  path: string
  name: string
  meta: ModuleNavigationRoute['meta']
  children?: ModuleNavigationRoute['children']
}): ModuleNavigationRoute {
  return route
}

const mockState = {
  route: reactive({
    path: '/aaseditor',
    name: 'AASEditor',
    query: {} as Record<string, string>,
  }),
  urlQuery: ref<Record<string, string>>({}),
  isMobile: ref(false),
  moduleRoutes: ref<Array<ModuleNavigationRoute>>([]),
  selectedAas: ref<Record<string, unknown> | null>(null),
  selectedNode: ref<Record<string, unknown> | null>(null),
  selectedInfrastructure: ref<{ template: string, catenaX?: { accessMode: string } } | null>({ template: 'full' }),
  setEnvVariables: ref<Array<string>>([]),
  setInfrastructureEndpoints: ref<Array<string>>([]),
  hasAuthenticationCredentials: ref(false),
  resourceAccessComponents: ref<Array<string>>([]),
}

async function importUseModuleHandling () {
  vi.doMock('vue-router', async () => {
    const actual = await vi.importActual('vue-router')
    return {
      ...actual,
      useRoute: () => mockState.route,
    }
  })

  vi.doMock('@/store/NavigationStore', () => ({
    useNavigationStore: () => ({
      get getIsMobile () {
        return mockState.isMobile.value
      },
      get getModuleRoutes () {
        return mockState.moduleRoutes.value
      },
      get getUrlQuery () {
        return mockState.urlQuery.value
      },
    }),
  }))

  vi.doMock('@/store/AASDataStore', () => ({
    useAASStore: () => ({
      get getSelectedAAS () {
        return mockState.selectedAas.value
      },
      get getSelectedNode () {
        return mockState.selectedNode.value
      },
    }),
  }))

  vi.doMock('@/store/InfrastructureStore', () => ({
    useInfrastructureStore: () => ({
      get getSelectedInfrastructure () {
        return mockState.selectedInfrastructure.value
      },
      isEndpointSet: (componentKey: string) => mockState.setInfrastructureEndpoints.value.includes(componentKey),
      get getHasAuthenticationCredentials () {
        return mockState.hasAuthenticationCredentials.value
      },
      supportsResourceAccess: (componentKey: string) => mockState.resourceAccessComponents.value.includes(componentKey),
    }),
  }))

  vi.doMock('@/store/EnvironmentStore', () => ({
    useEnvStore: () => ({
      isEnvVariableSet: (envVariableName: string) => mockState.setEnvVariables.value.includes(envVariableName),
    }),
  }))

  return import('@/composables/ModuleHandling')
}

describe('ModuleHandling.ts', () => {
  beforeEach(() => {
    vi.resetModules()

    mockState.route.path = '/aaseditor'
    mockState.route.name = 'AASEditor'
    mockState.route.query = {}
    mockState.urlQuery.value = {}
    mockState.isMobile.value = false
    mockState.selectedAas.value = null
    mockState.selectedNode.value = null
    mockState.selectedInfrastructure.value = { template: 'full' }
    mockState.setEnvVariables.value = []
    mockState.setInfrastructureEndpoints.value = []
    mockState.hasAuthenticationCredentials.value = false
    mockState.resourceAccessComponents.value = []
    mockState.moduleRoutes.value = [
      createModuleRoute({
        path: '/modules/test-module',
        name: 'TestModule',
        meta: {
          isDesktopModule: true,
          isMobileModule: true,
          isVisibleModule: true,
        },
      }),
    ]
  })

  it('includes a module when current route is allowed by visibleOnRoutes', async () => {
    mockState.moduleRoutes.value = [
      createModuleRoute({
        path: '/modules/allowed',
        name: 'AllowedModule',
        meta: {
          isDesktopModule: true,
          isMobileModule: true,
          isVisibleModule: true,
          visibleOnRoutes: ['AASEditor', 'SMEditor'],
        },
      }),
    ]

    const { useModuleHandling } = await importUseModuleHandling()
    const { determineFilteredAndOrderedModuleRoutes } = useModuleHandling()
    const filteredRoutes = determineFilteredAndOrderedModuleRoutes()

    expect(filteredRoutes).toHaveLength(1)
    expect(filteredRoutes[0].name).toBe('AllowedModule')
  })

  it('excludes a module when current route is not in visibleOnRoutes', async () => {
    mockState.moduleRoutes.value = [
      createModuleRoute({
        path: '/modules/restricted',
        name: 'RestrictedModule',
        meta: {
          isDesktopModule: true,
          isMobileModule: true,
          isVisibleModule: true,
          visibleOnRoutes: ['SMEditor'],
        },
      }),
    ]

    const { useModuleHandling } = await importUseModuleHandling()
    const { determineFilteredAndOrderedModuleRoutes } = useModuleHandling()
    const filteredRoutes = determineFilteredAndOrderedModuleRoutes()

    expect(filteredRoutes).toHaveLength(0)
  })

  it('includes modules without explicit infrastructure template restrictions', async () => {
    mockState.selectedInfrastructure.value = { template: 'catena-x' }
    mockState.moduleRoutes.value = [
      createModuleRoute({
        path: '/modules/default-all',
        name: 'DefaultAllModule',
        meta: {
          isDesktopModule: true,
          isMobileModule: true,
          isVisibleModule: true,
        },
      }),
    ]

    const { useModuleHandling } = await importUseModuleHandling()
    const { determineFilteredAndOrderedModuleRoutes } = useModuleHandling()
    const filteredRoutes = determineFilteredAndOrderedModuleRoutes()

    expect(filteredRoutes).toHaveLength(1)
    expect(filteredRoutes[0].name).toBe('DefaultAllModule')
  })

  it('excludes a module when selected infrastructure template is unsupported', async () => {
    mockState.selectedInfrastructure.value = { template: 'catena-x' }
    mockState.moduleRoutes.value = [
      createModuleRoute({
        path: '/modules/write-heavy',
        name: 'WriteHeavyModule',
        meta: {
          isDesktopModule: true,
          isMobileModule: true,
          isVisibleModule: true,
          supportedInfrastructureTemplates: ['full', 'mono-all'],
        },
      }),
    ]

    const { useModuleHandling } = await importUseModuleHandling()
    const { determineFilteredAndOrderedModuleRoutes } = useModuleHandling()
    const filteredRoutes = determineFilteredAndOrderedModuleRoutes()

    expect(filteredRoutes).toHaveLength(0)
  })

  it('includes a module when selected infrastructure template is supported', async () => {
    mockState.selectedInfrastructure.value = { template: 'mono-all' }
    mockState.moduleRoutes.value = [
      createModuleRoute({
        path: '/modules/write-heavy',
        name: 'WriteHeavyModule',
        meta: {
          isDesktopModule: true,
          isMobileModule: true,
          isVisibleModule: true,
          supportedInfrastructureTemplates: ['full', 'mono-all'],
        },
      }),
    ]

    const { useModuleHandling } = await importUseModuleHandling()
    const { determineFilteredAndOrderedModuleRoutes } = useModuleHandling()
    const filteredRoutes = determineFilteredAndOrderedModuleRoutes()

    expect(filteredRoutes).toHaveLength(1)
    expect(filteredRoutes[0].name).toBe('WriteHeavyModule')
  })

  it('excludes a module when a required env variable is not set', async () => {
    mockState.setEnvVariables.value = []
    mockState.moduleRoutes.value = [
      createModuleRoute({
        path: '/modules/env',
        name: 'EnvModule',
        meta: {
          isDesktopModule: true,
          isMobileModule: true,
          isVisibleModule: true,
          needsEnvVariables: ['ENV_VARIABLE_NAME'],
        },
      }),
    ]

    const { useModuleHandling } = await importUseModuleHandling()
    const { determineFilteredAndOrderedModuleRoutes } = useModuleHandling()
    const filteredRoutes = determineFilteredAndOrderedModuleRoutes()

    expect(filteredRoutes).toHaveLength(0)
  })

  it('excludes a module when a required module does not exist', async () => {
    mockState.moduleRoutes.value = [
      createModuleRoute({
        path: '/modules/dependent',
        name: 'DependentModule',
        meta: {
          isDesktopModule: true,
          isMobileModule: true,
          isVisibleModule: true,
          needsModules: ['RequiredModule'],
        },
      }),
    ]

    const { useModuleHandling } = await importUseModuleHandling()
    const { determineFilteredAndOrderedModuleRoutes } = useModuleHandling()
    const filteredRoutes = determineFilteredAndOrderedModuleRoutes()

    expect(filteredRoutes).toHaveLength(0)
  })

  it('includes a module when a required module exists, even if it is not available', async () => {
    mockState.moduleRoutes.value = [
      createModuleRoute({
        path: '/modules/dependent',
        name: 'DependentModule',
        meta: {
          isDesktopModule: true,
          isMobileModule: true,
          isVisibleModule: true,
          needsModules: ['RequiredModule'],
        },
      }),
      createModuleRoute({
        path: '/modules/required',
        name: 'RequiredModule',
        meta: {
          isDesktopModule: true,
          isMobileModule: true,
          isVisibleModule: true,
          supportedInfrastructureTemplates: ['catena-x'],
        },
      }),
    ]

    const { useModuleHandling } = await importUseModuleHandling()
    const { determineFilteredAndOrderedModuleRoutes } = useModuleHandling()
    const filteredRoutes = determineFilteredAndOrderedModuleRoutes()

    expect(filteredRoutes.map(route => route.name)).toEqual(['DependentModule'])
  })

  it('includes a module when all required env variables are set', async () => {
    mockState.setEnvVariables.value = ['ENV_VARIABLE_NAME']
    mockState.moduleRoutes.value = [
      createModuleRoute({
        path: '/modules/env',
        name: 'EnvModule',
        meta: {
          isDesktopModule: true,
          isMobileModule: true,
          isVisibleModule: true,
          needsEnvVariables: ['ENV_VARIABLE_NAME'],
        },
      }),
    ]

    const { useModuleHandling } = await importUseModuleHandling()
    const { determineFilteredAndOrderedModuleRoutes } = useModuleHandling()
    const filteredRoutes = determineFilteredAndOrderedModuleRoutes()

    expect(filteredRoutes).toHaveLength(1)
    expect(filteredRoutes[0].name).toBe('EnvModule')
  })

  it('excludes a module when a required infrastructure endpoint is not set', async () => {
    mockState.setInfrastructureEndpoints.value = []
    mockState.moduleRoutes.value = [
      createModuleRoute({
        path: '/modules/basyx-component-endpoint',
        name: 'BaSyxComponentEndpointModule',
        meta: {
          isDesktopModule: true,
          isMobileModule: true,
          isVisibleModule: true,
          needsInfrastructureEndpoints: ['AASRepo'],
        },
      }),
    ]

    const { useModuleHandling } = await importUseModuleHandling()
    const { determineFilteredAndOrderedModuleRoutes } = useModuleHandling()
    const filteredRoutes = determineFilteredAndOrderedModuleRoutes()

    expect(filteredRoutes).toHaveLength(0)
  })

  it('includes a module when all required infrastructure endpoints are set', async () => {
    mockState.setInfrastructureEndpoints.value = ['AASRepo']
    mockState.moduleRoutes.value = [
      createModuleRoute({
        path: '/modules/basyx-component-endpoint',
        name: 'BaSyxComponentEndpointModule',
        meta: {
          isDesktopModule: true,
          isMobileModule: true,
          isVisibleModule: true,
          needsInfrastructureEndpoints: ['AASRepo'],
        },
      }),
    ]

    const { useModuleHandling } = await importUseModuleHandling()
    const { determineFilteredAndOrderedModuleRoutes } = useModuleHandling()
    const filteredRoutes = determineFilteredAndOrderedModuleRoutes()

    expect(filteredRoutes).toHaveLength(1)
    expect(filteredRoutes[0].name).toBe('BaSyxComponentEndpointModule')
  })

  it('excludes a module when needsAuthentication is true and user is not authenticated', async () => {
    mockState.hasAuthenticationCredentials.value = false
    mockState.moduleRoutes.value = [
      createModuleRoute({
        path: '/modules/needs-auth',
        name: 'NeedsAuthModule',
        meta: {
          isDesktopModule: true,
          isMobileModule: true,
          isVisibleModule: true,
          needsAuthentication: true,
        },
      }),
    ]

    const { useModuleHandling } = await importUseModuleHandling()
    const { determineFilteredAndOrderedModuleRoutes } = useModuleHandling()
    const filteredRoutes = determineFilteredAndOrderedModuleRoutes()

    expect(filteredRoutes).toHaveLength(0)
  })

  it('includes a module when needsAuthentication is true and user is authenticated', async () => {
    mockState.hasAuthenticationCredentials.value = true
    mockState.moduleRoutes.value = [
      createModuleRoute({
        path: '/modules/needs-auth',
        name: 'NeedsAuthModule',
        meta: {
          isDesktopModule: true,
          isMobileModule: true,
          isVisibleModule: true,
          needsAuthentication: true,
        },
      }),
    ]

    const { useModuleHandling } = await importUseModuleHandling()
    const { determineFilteredAndOrderedModuleRoutes } = useModuleHandling()
    const filteredRoutes = determineFilteredAndOrderedModuleRoutes()

    expect(filteredRoutes).toHaveLength(1)
    expect(filteredRoutes[0].name).toBe('NeedsAuthModule')
  })

  it('includes a module when needsAuthentication is not set regardless of authentication state', async () => {
    mockState.hasAuthenticationCredentials.value = false
    mockState.moduleRoutes.value = [
      createModuleRoute({
        path: '/modules/no-auth-requirement',
        name: 'NoAuthRequirementModule',
        meta: {
          isDesktopModule: true,
          isMobileModule: true,
          isVisibleModule: true,
        },
      }),
    ]

    const { useModuleHandling } = await importUseModuleHandling()
    const { determineFilteredAndOrderedModuleRoutes } = useModuleHandling()
    const filteredRoutes = determineFilteredAndOrderedModuleRoutes()

    expect(filteredRoutes).toHaveLength(1)
    expect(filteredRoutes[0].name).toBe('NoAuthRequirementModule')
  })

  it('reacts to route name and store changes when wrapped in computed by callers', async () => {
    mockState.moduleRoutes.value = [
      createModuleRoute({
        path: '/modules/reactive',
        name: 'ReactiveModule',
        meta: {
          isDesktopModule: true,
          isMobileModule: false,
          isVisibleModule: true,
          isOnlyVisibleWithSelectedAas: true,
          visibleOnRoutes: ['AASEditor'],
        },
      }),
    ]

    const { useModuleHandling } = await importUseModuleHandling()
    const { determineFilteredAndOrderedModuleRoutes } = useModuleHandling()
    const filteredRoutes = computed(() => determineFilteredAndOrderedModuleRoutes())

    expect(filteredRoutes.value).toHaveLength(0)

    mockState.selectedAas.value = { id: 'aas-1' }
    await nextTick()
    expect(filteredRoutes.value).toHaveLength(1)

    mockState.route.name = 'SMEditor'
    await nextTick()
    expect(filteredRoutes.value).toHaveLength(0)

    mockState.route.name = 'AASEditor'
    mockState.isMobile.value = true
    await nextTick()
    expect(filteredRoutes.value).toHaveLength(0)

    mockState.isMobile.value = false
    await nextTick()
    expect(filteredRoutes.value).toHaveLength(1)
  })
  describe('isModuleAvailable / isModuleVisible', () => {
    it('returns false for both checks when the module does not exist', async () => {
      const { useModuleHandling } = await importUseModuleHandling()
      const { isModuleAvailable, isModuleVisible } = useModuleHandling()

      expect(isModuleAvailable('UnknownModule')).toBe(false)
      expect(isModuleVisible('UnknownModule')).toBe(false)
    })

    it('returns true for both checks when the module has no restrictions', async () => {
      const { useModuleHandling } = await importUseModuleHandling()
      const { isModuleAvailable, isModuleVisible } = useModuleHandling()

      expect(isModuleAvailable('TestModule')).toBe(true)
      expect(isModuleVisible('TestModule')).toBe(true)
    })

    it('treats a hidden module as available but not visible', async () => {
      mockState.moduleRoutes.value = [
        createModuleRoute({
          path: '/modules/hidden',
          name: 'HiddenModule',
          meta: {
            isDesktopModule: true,
            isMobileModule: true,
            isVisibleModule: false,
          },
        }),
      ]

      const { useModuleHandling } = await importUseModuleHandling()
      const { isModuleAvailable, isModuleVisible } = useModuleHandling()

      expect(isModuleAvailable('HiddenModule')).toBe(true)
      expect(isModuleVisible('HiddenModule')).toBe(false)
    })

    it('treats a module restricted by visibleOnRoutes as available but not visible on other routes', async () => {
      mockState.moduleRoutes.value = [
        createModuleRoute({
          path: '/modules/restricted',
          name: 'RestrictedModule',
          meta: {
            isDesktopModule: true,
            isMobileModule: true,
            isVisibleModule: true,
            visibleOnRoutes: ['SMEditor'],
          },
        }),
      ]

      const { useModuleHandling } = await importUseModuleHandling()
      const { isModuleAvailable, isModuleVisible } = useModuleHandling()

      expect(isModuleAvailable('RestrictedModule')).toBe(true)
      expect(isModuleVisible('RestrictedModule')).toBe(false)
    })

    it.each([
      ['device', { isMobileModule: true, isDesktopModule: false }],
      ['infrastructure template', { supportedInfrastructureTemplates: ['catena-x'] }],
      ['selected AAS', { isOnlyVisibleWithSelectedAas: true }],
      ['selected node', { isOnlyVisibleWithSelectedNode: true }],
      ['env variable', { needsEnvVariables: ['ENV_VARIABLE_NAME'] }],
      ['required module', { needsModules: ['MissingModule'] }],
      ['infrastructure endpoint', { needsInfrastructureEndpoints: ['AASRepo'] }],
      ['authentication', { needsAuthentication: true }],
    ])('returns false for both checks when the %s requirement is not met', async (_requirement, meta) => {
      mockState.moduleRoutes.value = [
        createModuleRoute({
          path: '/modules/target',
          name: 'TargetModule',
          meta: {
            isDesktopModule: true,
            isMobileModule: true,
            isVisibleModule: true,
            ...meta,
          } as ModuleNavigationRoute['meta'],
        }),
      ]

      const { useModuleHandling } = await importUseModuleHandling()
      const { isModuleAvailable, isModuleVisible } = useModuleHandling()

      expect(isModuleAvailable('TargetModule')).toBe(false)
      expect(isModuleVisible('TargetModule')).toBe(false)
    })

    it.each([
      ['edc', true],
      ['direct', false],
    ])('checks an EDC-only module and its child routes for Catena-X access mode %s', async (accessMode, expected) => {
      mockState.selectedInfrastructure.value = { template: 'catena-x', catenaX: { accessMode } }
      const meta = buildModuleRouteMeta('EdcModule', {
        supportedInfrastructureTemplates: ['catena-x'],
        supportedCatenaXAccessModes: ['edc'],
      })
      const children = buildValidatedModuleChildRoutes('EdcModule', '/modules/edcmodule', meta, {
        children: [{ path: 'assets', name: 'Assets', component: { template: '<div />' } }],
      }) as Array<ModuleNavigationRoute>
      mockState.moduleRoutes.value = [
        createModuleRoute({ path: '/modules/edcmodule', name: 'EdcModule', meta, children }),
      ]

      const { useModuleHandling } = await importUseModuleHandling()
      const { isModuleVisible } = useModuleHandling()

      expect(isModuleVisible('EdcModule')).toBe(expected)
      expect(isModuleVisible('EdcModule__Assets')).toBe(expected)
    })

    it.each([
      ['/modules/resourceaccess', [], false],
      ['/modules/resourceaccess', ['AASRepo'], true],
      ['/modules/resourceaccess/rules', [], false],
      ['/modules/resourceaccess/rules', ['AASRepo'], true],
      ['/modules/resourceaccessfoo', [], true],
    ])('checks resource access for %s with components %j', async (path, resourceAccessComponents, expected) => {
      mockState.resourceAccessComponents.value = resourceAccessComponents
      mockState.moduleRoutes.value = [
        createModuleRoute({
          path,
          name: 'TargetModule',
          meta: {
            isDesktopModule: true,
            isMobileModule: true,
            isVisibleModule: true,
          },
        }),
      ]

      const { useModuleHandling } = await importUseModuleHandling()
      const { isModuleAvailable } = useModuleHandling()

      expect(isModuleAvailable('TargetModule')).toBe(expected)
    })

    it('reacts to store changes when wrapped in computed by callers', async () => {
      mockState.moduleRoutes.value = [
        createModuleRoute({
          path: '/modules/target',
          name: 'TargetModule',
          meta: {
            isDesktopModule: true,
            isMobileModule: true,
            isVisibleModule: true,
            isOnlyVisibleWithSelectedAas: true,
          },
        }),
      ]

      const { useModuleHandling } = await importUseModuleHandling()
      const { isModuleAvailable } = useModuleHandling()
      const canLinkToTargetModule = computed(() => isModuleAvailable('TargetModule'))

      expect(canLinkToTargetModule.value).toBe(false)

      mockState.selectedAas.value = { id: 'aas-1' }
      await nextTick()
      expect(canLinkToTargetModule.value).toBe(true)
    })
  })

  describe('child routes', () => {
    beforeEach(() => {
      // Built like the router does, so child routes get the requirements of their module
      const parentMeta = buildModuleRouteMeta('Parent', { isMobileModule: true, needsAuthentication: true })
      const component = { template: '<div />' }
      const children = buildValidatedModuleChildRoutes('Parent', '/modules/parent', parentMeta, {
        children: [
          { path: 'inherited', name: 'Inherited', component },
          { path: 'full-only', name: 'FullOnly', component, meta: { supportedInfrastructureTemplates: ['full'] } },
          { path: 'with-query', name: 'WithQuery', component, meta: { preserveRouteQuery: true } },
        ],
      }) as Array<ModuleNavigationRoute>

      mockState.moduleRoutes.value = [
        createModuleRoute({ path: '/modules/parent', name: 'Parent', meta: parentMeta, children }),
      ]
    })

    it('checks a child route against the requirements of its module', async () => {
      const { useModuleHandling } = await importUseModuleHandling()
      const { isModuleAvailable, isModuleVisible } = useModuleHandling()

      expect(isModuleAvailable('Parent__Inherited')).toBe(false)
      expect(isModuleVisible('Parent__Inherited')).toBe(false)

      mockState.hasAuthenticationCredentials.value = true

      expect(isModuleAvailable('Parent__Inherited')).toBe(true)
      expect(isModuleVisible('Parent__Inherited')).toBe(true)
    })

    it('checks a child route against its own supported infrastructure templates', async () => {
      mockState.hasAuthenticationCredentials.value = true

      const { useModuleHandling } = await importUseModuleHandling()
      const { isModuleAvailable } = useModuleHandling()

      expect(isModuleAvailable('Parent__FullOnly')).toBe(true)

      mockState.selectedInfrastructure.value = { template: 'catena-x' }

      expect(isModuleAvailable('Parent__FullOnly')).toBe(false)
      expect(isModuleAvailable('Parent__Inherited')).toBe(true)
      expect(isModuleAvailable('Parent')).toBe(true)
    })

    it('builds the full path of a child route and uses its own preserveRouteQuery', async () => {
      mockState.hasAuthenticationCredentials.value = true
      mockState.route.query = { aas: 'https://example.com/shells/current' }

      const { useModuleHandling } = await importUseModuleHandling()
      const { getModuleRouteLocation } = useModuleHandling()

      expect(getModuleRouteLocation('Parent__Inherited')).toEqual({ path: '/modules/parent/inherited' })
      expect(getModuleRouteLocation('Parent__WithQuery')).toEqual({
        path: '/modules/parent/with-query',
        query: { aas: 'https://example.com/shells/current' },
      })
    })

    it('does not find a child route by its unprefixed name', async () => {
      const { useModuleHandling } = await importUseModuleHandling()
      const { isModuleAvailable } = useModuleHandling()

      expect(isModuleAvailable('Inherited')).toBe(false)
    })
  })

  describe('getModuleRouteLocation', () => {
    it('returns undefined when the module does not exist', async () => {
      const { useModuleHandling } = await importUseModuleHandling()
      const { getModuleRouteLocation } = useModuleHandling()

      expect(getModuleRouteLocation('UnknownModule')).toBeUndefined()
    })

    it('returns undefined when the module is not available', async () => {
      mockState.moduleRoutes.value = [
        createModuleRoute({
          path: '/modules/needs-auth',
          name: 'NeedsAuthModule',
          meta: {
            isDesktopModule: true,
            isMobileModule: true,
            isVisibleModule: true,
            needsAuthentication: true,
          },
        }),
      ]

      const { useModuleHandling } = await importUseModuleHandling()
      const { getModuleRouteLocation } = useModuleHandling()

      expect(getModuleRouteLocation('NeedsAuthModule')).toBeUndefined()
    })

    it('returns the path without query for modules without preserveRouteQuery', async () => {
      mockState.route.query = { aas: 'https://example.com/shells/current' }

      const { useModuleHandling } = await importUseModuleHandling()
      const { getModuleRouteLocation } = useModuleHandling()

      expect(getModuleRouteLocation('TestModule')).toEqual({ path: '/modules/test-module' })
    })

    it('carries the current URL query for modules with preserveRouteQuery', async () => {
      mockState.selectedAas.value = { id: 'aas-1' }
      mockState.route.query = { aas: 'https://example.com/shells/current', view: 'table' }
      mockState.moduleRoutes.value = [
        createModuleRoute({
          path: '/modules/with-aas',
          name: 'WithAasModule',
          meta: {
            isDesktopModule: true,
            isMobileModule: true,
            isVisibleModule: true,
            isOnlyVisibleWithSelectedAas: true,
            preserveRouteQuery: true,
          },
        }),
      ]

      const { useModuleHandling } = await importUseModuleHandling()
      const { getModuleRouteLocation } = useModuleHandling()

      expect(getModuleRouteLocation('WithAasModule')).toEqual({
        path: '/modules/with-aas',
        query: { aas: 'https://example.com/shells/current', view: 'table' },
      })
    })

    it('does not add the aas or path the router remembered from earlier routes', async () => {
      // e.g. AASViewer?aas=X&path=P, then SMViewer?path=Y: a remembered aas=X would not contain Y
      mockState.route.query = { path: 'https://example.com/submodels/current' }
      mockState.urlQuery.value = {
        aas: 'https://example.com/shells/remembered',
        path: 'https://example.com/submodels/remembered',
      }
      mockState.moduleRoutes.value = [
        createModuleRoute({
          path: '/modules/preserve',
          name: 'PreserveModule',
          meta: {
            isDesktopModule: true,
            isMobileModule: true,
            isVisibleModule: true,
            preserveRouteQuery: true,
          },
        }),
      ]

      const { useModuleHandling } = await importUseModuleHandling()
      const { getModuleRouteLocation } = useModuleHandling()

      expect(getModuleRouteLocation('PreserveModule')).toEqual({
        path: '/modules/preserve',
        query: { path: 'https://example.com/submodels/current' },
      })
    })
  })
})
