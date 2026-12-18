<!-- SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors -->
<!-- SPDX-License-Identifier: MIT -->

# Named AAS query favorites

Favorites save advanced AAS search definitions, not individual assets or results.

## Usage

In the advanced AAS query editor, enter a valid query. You can run it without
a name. To save it, enter a name and select **Save as favorite**.
Run saved queries from the search menu. Edit a
favorite to update it or select **Save as new favorite** to edit a separate copy.
Keep the original name to generate a unique name like `Sensors (copy)`, or
enter your own name before saving. Names must be unique within each target.
Deletion requires confirmation and shows the favorite's target alongside its
name. When building a search filter, favorites collapse so filter suggestions
and operators stay visible without scrolling; on an empty search, the first
three favorites are shown with a **Show all** toggle.

## Architecture

`AASList.vue` separates the committed active advanced query (reconciled against
saved favorites) from the open editor draft and binds pending executions to a
request token invalidated on reload or navigation. `QueryFavoritesMenu.vue`
handles listing/collapsing/availability/deletion; `QueryFavoriteActions.vue`
handles naming, duplicate-name validation and saving. `QueryFavoritesStore.ts`
persists a version-1 envelope under `basyxQueryFavorites` in localStorage and
enforces distinct names per target. Queries use the existing validation and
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

Store and component tests cover persistence,
unique names per target, validation, errors, run/edit/copy/delete, committed vs.
draft state separation, delayed saves, browser history and reload transitions. Playwright
browser tests (`tests/integration/query-favorites.pw.ts`, 8 tests) verify
editing, deletion with target, malformed storage, wrapping unavailable reasons,
save/cancel/reopen detachment, delayed cross-target runs, reload invalidation,
eight-favorite filter visibility, alignment, and duplicate-name feedback.
