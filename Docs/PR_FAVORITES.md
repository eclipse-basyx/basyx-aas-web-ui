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

- Frozen-lockfile installation, lint, 3,195 whole-branch tests (17 skipped), typecheck, and
  production build passed on the upstream-synchronized candidate.
- Store/component tests cover errors, availability, persistence, and transitions.
- Standalone branch Vite browser acceptance passed (two tests): editing a saved
  favorite, persistence, cancel/confirm deletion, and malformed-storage feedback.
  Favorites are seeded in browser storage; backend query execution is not
  covered by these browser checks.
- `reuse lint` passed; standalone browser checks were rerun after merging upstream `242c6b90`.
- [x] Screenshots supplied: favorites menu, edit action, and save/update dialog.
- [ ] Automated Eclipse ECA check passes.

This is a standalone feature PR; Date Picker, Result Table, Spatial Layout,
and deployment-specific configuration are not included.

## Screenshots

User-supplied staging screenshots illustrate the feature; staging branding and
endpoints are not introduced by this PR.

![Favorites menu](Figs/Favorites/list.png)
![Edit favorite](Figs/Favorites/edit.png)
![Save or update favorite](Figs/Favorites/save-update.png)
