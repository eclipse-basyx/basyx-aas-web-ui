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

To remove a module, delete its folder in this directory (e.g. `src/pages/modules/MyModule/`) and its test folder
(e.g. `tests/pages/modules/MyModule/`). For a single-file module, delete `MyModule.vue`, its `MyModule.routes.ts`
if there is one, and its test `tests/pages/modules/MyModule.test.ts`. The router finds modules at build time, so no
other file needs a change.

To keep it that way, the ESLint rule `basyx/no-cross-module-imports` allows imports from a module only within that
module and its test folder. Code shared by several modules or used by the core belongs outside `src/pages/modules/`,
e.g. in `src/components/` or `src/composables/`.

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

A module that relies on another module, e.g. to redirect to it, names that module in `needsModules`. It is then
only available while the other module exists, so removing that module hides it as well. Only the existence counts,
not whether the other module is available in the current state.

```ts
defineOptions({
    moduleTitle: 'Company Data',
    needsModules: ['CompanyLookup'],
});
```

## Linking to Other Modules

Before a module offers a link to another module, it can check that module with `useModuleHandling()`:

- `isModuleAvailable(moduleName)`: the module exists and all its requirements are met in the current state
  (device, infrastructure template, selected AAS or node, env variables, required modules, infrastructure endpoints,
  resource access, authentication). The router does not enforce all of these requirements, so a module that is not
  available may still be reachable by its URL. Hidden modules (`isVisibleModule: false`) and modules restricted by
  `visibleOnRoutes` count as available, because their route can be opened.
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

The [Module Check](ModuleCheck.vue) module lists the availability and visibility of all `Test*` modules and their
child routes; [TestChildRoutes](TestChildRoutes/routes.ts) shows a child route with its own requirements.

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
