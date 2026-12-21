<!--
SPDX-FileCopyrightText: 2025 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

# AAS Web UI Modules

This directory contains extension modules for the AAS Web UI.

Vue components added here will be automatically registered with the AAS Web UI and provided as own page via the AAS Web UI navigation.  
Modules can reference/use vue components that are located in the [components](../../components/) directory.  
This way, you can create reusable components that can be used in multiple modules.

## Removing a Module

Delete the files for the module and rebuild the UI. For a module named `MyModule`, remove the following files if present.

- Delete `src/pages/modules/MyModule/` and `tests/pages/modules/MyModule/`. Keep module-specific Vitest
  (`*.test.ts`) and Playwright (`*.pw.ts`) tests in that test directory.
- For a top-level entry, also delete `src/pages/modules/MyModule.vue`, its optional sibling
  `MyModule.routes.ts` and the matching flat test `tests/pages/modules/MyModule.test.ts`.

The ESLint rule `basyx/no-cross-module-imports` checks static paths in alias (`@/`) and relative imports,
dynamic imports and re-exports. Only the module and its tests may import its code. A flat test may import
the matching top-level entry or manifest. Put shared code in `src/components/` or `src/composables/`.

## Module Visibility

Modules can limit themselves to specific infrastructure templates by adding
`supportedInfrastructureTemplates` to `defineOptions`. This setting is optional; when it is omitted or
empty, the module is available for all infrastructure templates.

```ts
defineOptions({
    moduleTitle: 'My Module',
    supportedInfrastructureTemplates: ['full', 'mono-repo', 'mono-all'],
});
```

Modules can further limit Catena-X infrastructures to specific access modes (`direct`, `edc`) with
`supportedCatenaXAccessModes`. When it is omitted or empty, all access modes are supported. It does not affect other
infrastructure templates. Child routes inherit this list.

```ts
defineOptions({
    moduleTitle: 'My EDC Module',
    supportedInfrastructureTemplates: ['catena-x'],
    supportedCatenaXAccessModes: ['edc'],
});
```

List required modules by their case-sensitive route names in `needsModules`. Child routes inherit this list.
The check only requires the routes to exist. Their current visibility and availability do not matter.
If a required module is missing, the dependent module disappears from the menu. Opening its URL or
configuring it as the start page falls back to the AAS Viewer.

```ts
defineOptions({
    moduleTitle: 'Company Data',
    needsModules: ['CompanyLookup'],
});
```

## Linking to Other Modules

Before a module offers a link to another module, it can check that module with `useModuleHandling()`:

- `isModuleAvailable(moduleName)`: the module exists and all its requirements are met in the current state
  (device, infrastructure template, Catena-X access mode, selected AAS or node, env variables, required modules,
  infrastructure endpoints, resource access, authentication). The router does not enforce all of these requirements,
  so a module that is not available may still be reachable by its URL. Hidden modules (`isVisibleModule: false`) and
  modules restricted by `visibleOnRoutes` count as available, because their route can be opened.
- `isModuleVisible(moduleName)`: the module is available and listed in the module navigation on the current route.
- `getModuleRouteLocation(moduleName)`: the route location for a link to the module, or `undefined` if the module is
  not available. For modules with `preserveRouteQuery`, it carries the current URL query, like the module navigation.

`moduleName` is the module's file or folder name in this directory, or `<ModuleName>__<ChildName>` for one of its
nested routes (see below). Wrap the calls in `computed` to keep them up to date:

```ts
const { getModuleRouteLocation } = useModuleHandling();
const catenaXplorerLink = computed(() => getModuleRouteLocation('CatenaXplorer'));
```

```vue
<v-btn v-if="catenaXplorerLink" :to="catenaXplorerLink">Open CatenaXplorer</v-btn>
```

The `ModuleCheck` module lists the availability and visibility of all `Test*` modules and their
child routes; `TestChildRoutes` shows a child route with its own requirements.

## Optional Nested Module Routes

Recommended structure for modules with nested routes:

- Module entry: `src/pages/modules/MyModule/index.vue`
- Route manifest: `src/pages/modules/MyModule/routes.ts`

Backward compatible fallback (still supported):

- Module entry: `src/pages/modules/MyModule.vue`
- Route manifest: `src/pages/modules/MyModule.routes.ts`

Example manifest:

```ts
export default {
    children: [
        {
            path: 'technical-data',
            name: 'TechnicalData',
            component: () => import('@/pages/modules/MyModule/TechnicalData.vue'),
        },
    ],
};
```

Rules:

- Child paths must be relative (no leading `/`) and stay inside `/modules/<module-name>/**`.
- Child route names are automatically prefixed with `<ModuleName>__` to avoid collisions.
- Child routes inherit module visibility/platform/query meta by default.
- Existing modules without a `.routes.ts` file continue to work unchanged.
