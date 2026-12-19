<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

## Access rules schema

- Source: [0171f14ceb32bc396653100b5a9a93cf2c984e79](https://raw.githubusercontent.com/admin-shell-io/aas-specs-security/0171f14ceb32bc396653100b5a9a93cf2c984e79/documentation/IDTA-01004/modules/ROOT/partials/json/aas-queries-and-access-rules-schema.json)
- Version: IDTA-01004 v3.2 working draft, pinned on 2026-10-22. Compared with the previous snapshot, object definitions now allow `objects` and `USEOBJECTS` together (`anyOf`).
- Repository: admin-shell-io/aas-specs-security (IDTA).
- Copyright: Industrial Digital Twin Association e.V. (IDTA).
- License: CC BY 4.0; see [LICENSE.txt](LICENSE.txt).

## Access rules validation

Modules use this pinned schema for Monaco editor roots, advisory Ajv
validation, and generated TypeScript document types.

[Schema differences and compatibility review](compatibility-differences.md) contains
the backend comparison and a summary of Query Language schema differences.

## Schema-derived code

- [accessRules.generated.ts](types/accessRules.generated.ts): generated schema declarations.
- [constants.ts](constants.ts): attribute and object kinds, global attribute values,
  access values, and rights read directly from the pinned schema and typed with
  generated declarations. This module has no dependency on the form states of modules.
- [definitions.ts](types/definitions.ts) and [expression.ts](types/expression.ts): category mappings,
  item types, and expression types.
- [accessRulesValidation.ts](validation/accessRulesValidation.ts): cached advisory Ajv validation.
- [formatSchemaIssues.ts](validation/formatSchemaIssues.ts): JSON-path formatting and
  bounded diagnostic messages, covered by
  [formatSchemaIssues.test.ts](validation/formatSchemaIssues.test.ts).
- [validationMessages.ts](validation/validationMessages.ts): localized schema diagnostics;
  modules that show them include these messages in their locale bundle.
- [accessRulesEditorSchema.ts](validation/accessRulesEditorSchema.ts): editor roots and update adaptations,
  covered by [accessRulesEditorSchema.test.ts](validation/accessRulesEditorSchema.test.ts).

Modules that use this schema keep their UI components, validation hooks, API types,
editor templates, and backend-aware update detection, and document how they depend
on the schema in their own README.

## Generate access rules TypeScript types

Run from the `aas-web-ui` directory with Node 24:

```powershell
node src/schemas/access-rules/generate-types.ts
```

The script uses `json-schema-to-typescript` and writes
`src/schemas/access-rules/types/accessRules.generated.ts`. It checks
the pinned schema checksum and prepares generation-only compatibility adaptations
in memory; the upstream JSON schema remains unchanged.

Regeneration stops if the schema differs from the pinned checksum, reporting the
expected and actual SHA-256 values. Review the schema changes and generation
compatibility adaptations before updating the pinned checksum.

Generated declarations include an ESLint-disable header and remain checked by
`pnpm type-check`. After regenerating,
run `pnpm type-check`, `pnpm test:run src/schemas/access-rules` and the tests of the
modules that use this schema.

## Validation behavior

- [accessRulesEditorSchema.ts](validation/accessRulesEditorSchema.ts) derives editor roots. Create/view retain upstream definitions;
  update roots allow omissions and null deletions while preserving complete array items.
  Definition update editors omit `name` from editable properties because identity
  comes from the API path.
- [accessRulesValidation.ts](validation/accessRulesValidation.ts) validates complete documents, including the effective merged
  result for updates. It never coerces values, applies defaults, or removes properties.
  It observes draft-07 reference semantics: sibling keywords beside `$ref` are ignored.
- [formatSchemaIssues.ts](validation/formatSchemaIssues.ts) formats localized advisory errors with JSON paths. Schema-invalid objects remain submittable.
  Invalid JSON, non-object input, and missing/invalid definition identity remain hard
  failures. The short overview contains up to three distinct messages, preferring
  direct value constraints over alternative-branch diagnostics. Technical details
  are capped at 50 messages plus a localized omitted count; structured paths and
  message/path pairs remain complete for section tooltips.
  Monaco handles editor diagnostic positions; no custom line highlights are applied.

There is no Zod generator or parallel handwritten validation schema.
TypeScript document types are generated from the pinned schema in
[accessRules.generated.ts](types/accessRules.generated.ts); schema aliases
in that folder select its roots.
`DEFINITION_SCHEMA_PROPERTIES` in [definitions.ts](types/definitions.ts) connects definition
category names to upstream schema properties. Generated item types and Ajv/Monaco
definition roots use this shared mapping.
See [generation instructions](#generate-access-rules-typescript-types)
for the Node 24 command to regenerate them.
`json-schema-to-typescript` generates the declarations. The wrapper checks the pinned
checksum and prepares an in-memory copy for generation: required-only branches inherit
their property schemas, exclusive property alternatives receive `never` siblings, and
draft-07 `$ref` siblings are ignored. These compatibility steps do not modify the source
file or runtime/editor schemas. Review them when changing the upstream snapshot.
Patterns, overlapping value alternatives, and exact unknown-property rejection remain
runtime Ajv checks; TypeScript structural typing cannot express all schema constraints.
Management API metadata remains handwritten. Backend documents and advisory submissions
use raw JSON types because they have not passed upstream validation.

## When updating the pinned schema

Review the following dependencies even for a minor schema update; edits depend on
which schema properties or constraints changed:

- [accessRulesEditorSchema.ts](validation/accessRulesEditorSchema.ts) and [accessRulesValidation.ts](validation/accessRulesValidation.ts):
  editor roots, update adaptations, and complete-document validation.
- [definitions.ts](types/definitions.ts) and
  [expression.ts](types/expression.ts):
  definition category mapping and expression types.
- [constants.ts](constants.ts): schema-derived choices. Review the property and enum
  paths against the updated snapshot and their types against regenerated declarations.
- [generate-types.ts](generate-types.ts): pinned checksum
  and generation adaptations. Regenerate [accessRules.generated.ts](types/accessRules.generated.ts)
  after reviewing the source changes.
- [formatSchemaIssues.ts](validation/formatSchemaIssues.ts): path formatting and
  diagnostic display limits. Review [validationMessages.ts](validation/validationMessages.ts)
  if newly supported schema constraints need additional localized messages.
- Regression coverage in [accessRulesValidation.test.ts](validation/accessRulesValidation.test.ts),
  [accessRulesEditorSchema.test.ts](validation/accessRulesEditorSchema.test.ts),
  and [formatSchemaIssues.test.ts](validation/formatSchemaIssues.test.ts), plus the
  [compatibility notes](compatibility-differences.md).
- Modules that use this schema: their READMEs list the module files to review.
