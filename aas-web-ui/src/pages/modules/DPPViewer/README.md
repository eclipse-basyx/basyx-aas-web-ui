<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

# DPP Viewer

This module shows the Digital Product Passport (DPP) of the selected AAS. It talks to the DPP API only: it fetches the
DPP for the AAS ID (`/v1/dpps/{aasId}`) or, failing that, for the global asset ID (`/v1/dppsByProductId/{globalAssetId}`).

- The header shows the fields the DPP Metadata specifies (DPP ID, unique product identifier, status, granularity,
  schema version, last update, economic operator, facility) and a QR code of the unique product identifier.
- Every other top-level field of the DPP is a content section, named by its content specification ID. Each section
  gets a tab and shows its data as a list of labels over values, with nested objects and lists of objects as
  collapsible groups. Where the ID is the semantic ID of a known submodel template (`smts` in
  `src/utils/AAS/SubmodelTemplateUtils.ts`), the tab shows the template's idShort in words and the section the
  template's name and version. Otherwise the tab and the section show the last part of the ID that is no version
  (e.g. `urn:example:product_data:1` becomes "Product data").

## DPP Metadata Submodel

The module is meant for AAS with the DPP Metadata Submodel (semantic ID
`https://admin-shell.io/idta/cds/dppMetadata/1`). This submodel is special: it does not describe the product itself,
but puts together the submodels that form one DPP. A visualization like the ones for single submodels makes no sense
for it, so there is none, and none is planned. The DPP Viewer takes its place.

## Availability

The module is available on desktop and mobile when:

- the infrastructure uses the `full` template,
- a DPP API endpoint (`dppApi`) is configured,
- an AAS is selected.

The AAS Viewer links to the module when, in addition, the selected AAS has the DPP Metadata Submodel and the DPP API
answers with JSON for the AAS ID (`/v1/dpps/{aasId}`) or the global asset ID (`/v1/dppsByProductId/{globalAssetId}`):

- a "Digital Product Passport available" banner below the Global Asset ID in the asset details,
- a "DPP Viewer" entry next to "AAS Viewer" in the main menu,
- an "Open DPP Viewer" tab in place of "Visualization" while the DPP Metadata Submodel is selected.

`useDppViewerLink()` (`src/composables/DppViewerLink.ts`) runs this check for all three.

## Removing the Module

To remove the module, simply delete its folder `src/pages/modules/DPPViewer/` and, if present, its tests in
`tests/pages/modules/DPPViewer/`. No other change is needed: nothing outside these folders imports the module. `useDppViewerLink()` then finds no `DPPViewer` module, so all links to it disappear. The DPP API
component of the infrastructure configuration stays available.
