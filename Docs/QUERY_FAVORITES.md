<!-- SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors -->
<!-- SPDX-License-Identifier: MIT -->

# Named AAS query favorites

Favorites save advanced AAS search definitions, not individual assets or results.

## Usage

Open the advanced AAS query editor, enter a valid query and a name, and select
**Save as favorite**. Run saved queries from the search menu. Edit a favorite to
update it or save a separate copy. Deletion requires confirmation.

## Architecture

`AASList.vue` integrates the menu and editor. `QueryFavoritesMenu.vue` handles
listing/availability/deletion; `QueryFavoriteActions.vue` handles naming and
saving. `QueryFavoritesStore.ts` persists a version-1 envelope under
`basyxQueryFavorites` in localStorage. Queries use the existing validation and
query client. No new backend API is required.

## Limitations

- Desktop-only search-menu/editor integration.
- Browser-origin storage: not per-user or per-infrastructure, not encrypted,
  and not synchronized between devices. Do not save secrets in query contents.
- Targets are AAS Registry or AAS Repository; execution uses the current
  infrastructure, with unavailable targets explained in the menu.
- Cross-tab storage refresh is supported, but writes are not transactional.
- No dedicated import/export or team-sharing workflow.

## Validation

The upstream-synchronized candidate passed lint, 2,503 whole-branch tests,
typecheck, and production build. Store and component tests cover persistence,
validation, errors, run/edit/copy/delete, and stale transitions. Standalone
browser acceptance is still pending; these counts are not feature coverage.
