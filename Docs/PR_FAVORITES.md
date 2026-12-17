<!-- SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors -->
<!-- SPDX-License-Identifier: MIT -->

# Add named favorites for advanced AAS queries

## Summary

Users can save commonly used advanced AAS queries under a name and run them
again from the existing search menu. Favorites are query definitions, not asset
bookmarks or cached search results.

- Save, edit, update, copy, and delete favorites with confirmation.
- Validate query schema and target compatibility.
- Explain why a favorite cannot run on the current infrastructure.
- Persist locally and refresh when another browser tab changes storage.

## Implementation

The existing AAS list/search dialog owns execution. Separate menu and save-action
components use a Pinia store with a versioned localStorage envelope. Backend
queries use existing client composables; no favorites backend is introduced.
See [feature documentation](QUERY_FAVORITES.md).

## Scope and limitations

- Desktop-only favorites menu/editor integration.
- Storage is browser-origin scoped, not isolated by user or infrastructure,
  encrypted, or shared between devices. Do not store secrets in query contents.
- AAS Registry and AAS Repository targets only; execution uses the current
  infrastructure. No favorites import/export or transactional multi-tab writes.
- English labels; broader mobile/localization improvements are follow-up topics.

## Validation

- Review round 2: lint, 3,208 whole-branch tests (17 skipped), typecheck,
  production build, and REUSE passed.
- Store/component tests cover persistence, distinct names per target,
  validation, errors, availability, committed vs. draft state separation,
  delayed cross-target runs, and reload invalidation.
- Browser acceptance (`tests/integration/query-favorites.pw.ts`, 8 tests)
  passed against both root (`/`) and prefixed (`/ui/`) branch builds, covering
  edit/delete with target confirmation, malformed storage, wrapped unavailable
  reasons, update+cancel+reopen detachment, delayed cross-target queries,
  reload guard invalidation, 8-favorite filter collapse, icon/text alignment,
  button styling, and duplicate-name feedback; live query execution against a
  local BaSyx mono-all environment was also verified.
- [x] Screenshots supplied: favorites menu, edit action, and save/update dialog.
- [x] Automated Eclipse ECA check passes.

This is a standalone feature PR; Date Picker, Result Table, Spatial Layout,
and deployment-specific configuration are not included.

## Screenshots

User-supplied staging screenshots illustrate the feature; staging branding and
endpoints are not introduced by this PR.

![Favorites menu](Figs/Favorites/list.png)
![Edit favorite](Figs/Favorites/edit.png)
![Save or update favorite](Figs/Favorites/save-update.png)
