<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

# Scripts

Helper scripts for developing and maintaining the AAS Web UI. Run them from the `aas-web-ui` folder.

## update-submodel-templates.mjs

Regenerates the list of submodel templates the AAS Web UI knows, from the templates IDTA publishes in
[admin-shell-io/submodel-templates](https://github.com/admin-shell-io/submodel-templates) (folder `published/`).

```sh
pnpm smts:update
```

The script needs Node 24 (see `engines` in `package.json`) and internet access, and no dependencies or token.

### What the List Is For

The UI only knows a submodel's semantic ID. To show a readable name for it, it looks the semantic ID up in `smts`
(`src/utils/AAS/SubmodelTemplateUtils.ts`), whose entries hold a template's name, idShort, semantic ID and version.
`smts` is used by:

- `useSubmodelDisplay()` (`src/composables/AAS/SubmodelDisplay.ts`): the title and version of a submodel in the
  submodel list, when the submodel has no display name.
- The DPP Viewer module: the tab labels and section titles of a DPP's content sections.

`smts` has two parts:

| Part      | File                                            | Maintained                                         |
| --------- | ----------------------------------------------- | -------------------------------------------------- |
| Curated   | `src/utils/AAS/SubmodelTemplateUtils.ts`        | By hand                                            |
| Published | `src/utils/AAS/SubmodelTemplates.generated.ts`  | By this script: never edit it by hand              |

Curated entries come first and win, because a lookup takes the first entry with a matching semantic ID. Keep a curated
entry for a template IDTA no longer publishes (e.g. Digital Nameplate 2.0 or Handover Documentation 1.2), or to give a
published template a better name than its folder name.

### What the Script Does

1. It fetches the file tree of the repository's `main` branch through the GitHub API, in one request.
2. It takes the template folders under `published/`, i.e. folders whose path contains a version as two numeric
   segments, e.g. `published/Digital nameplate/3/0/` or `published/Digital Battery Passport/Circularity/1/0/0/`.
3. It reads one JSON file per folder from `raw.githubusercontent.com`: the plain template before variants such as
   `_forAASMetamodelV3.1`, and a file named like a template before other JSON files (e.g. examples).
4. For every submodel in that file it takes the idShort, the first key of the semantic ID and the folder's version
   (major.minor).
5. It names the entry after the folders above the version: `_` becomes a space, a leading `1_` is dropped, the first
   letter is capitalized, and nested folders are joined with " – ", e.g. "Digital Battery Passport – Circularity".
6. It keeps one entry per semantic ID: the one from the least nested folder, then the lowest version. So a semantic ID
   that a bundle such as the Digital Battery Passport reuses keeps the name of the standalone template.
7. It writes the entries, sorted by name and version, to `src/utils/AAS/SubmodelTemplates.generated.ts`.

A file that cannot be fetched or parsed is skipped with a warning. The script fails if GitHub answers with an error or
returns a truncated tree, so it never writes a list with templates missing.

### When to Run It

Run it when IDTA publishes new templates or new versions, e.g. before a release, or when the UI shows a raw semantic ID
where a template name is expected. Then:

1. Review the diff of `SubmodelTemplates.generated.ts`. Names come from IDTA's folder names, so typos there show up
   here too (e.g. "Worskstation Worker Matching Data").
2. Where a name reads badly, add a curated entry in `SubmodelTemplateUtils.ts` instead of editing the generated file.
3. Run `pnpm lint:check` and `pnpm test:run`.

### Limits

- GitHub allows 60 unauthenticated API requests per hour and IP address. The script makes one API request, the other
  requests go to `raw.githubusercontent.com`.
- The version is the folder's major.minor. Templates whose semantic ID carries no version, or the same semantic ID in
  two versions, keep the lowest version.
- Only the first key of a semantic ID is read, and supplemental semantic IDs are ignored.
