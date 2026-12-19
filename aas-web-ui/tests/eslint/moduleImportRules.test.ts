// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { ESLint } from 'eslint'

const eslint = new ESLint({ cwd: process.cwd() })
const ruleId = 'basyx/no-cross-module-imports'

async function lintImport (code: string, filePath: string) {
  const [result] = await eslint.lintText(code, { filePath })
  return result.messages.filter(message => message.ruleId === ruleId)
}

describe('module import restrictions', () => {
  it.each([
    ['core code', 'import { a } from \'@/pages/modules/ABAC/utils/update\'\nvoid a\n', 'src/components/RuleProbe.ts'],
    ['core code by relative path', 'import { a } from \'../pages/modules/ABAC/utils/update\'\nvoid a\n', 'src/components/RuleProbe.ts'],
    ['a type import in core tests', 'import type { A } from \'@/pages/modules/ABAC/utils/update\'\ntype B = A\n', 'tests/components/RuleProbe.test.ts'],
    ['a dynamic import', 'void import(\'@/pages/modules/QueryLanguage.vue\')\n', 'src/components/RuleProbe.ts'],
    ['a re-export', 'export * from \'@/pages/modules/ABAC/utils/update\'\n', 'src/components/RuleProbe.ts'],
    ['another module', 'import { a } from \'../CompanyLookup/utils\'\nvoid a\n', 'src/pages/modules/CompanyDescriptorViewer/RuleProbe.ts'],
    ['the tests of another module', 'import { a } from \'@/pages/modules/CompanyLookup/utils\'\nvoid a\n', 'tests/pages/modules/ABAC/RuleProbe.test.ts'],
  ])('reports imports from a module in %s', async (_, code, filePath) => {
    expect(await lintImport(code, filePath)).toHaveLength(1)
  })

  it.each([
    ['the module itself', 'import { a } from \'./utils/update\'\nvoid a\n', 'src/pages/modules/ABAC/RuleProbe.ts'],
    ['the module itself by alias', 'import { a } from \'@/pages/modules/ABAC/utils/update\'\nvoid a\n', 'src/pages/modules/ABAC/components/RuleProbe.ts'],
    ['the manifest of a single-file module', 'import { a } from \'./QueryLanguage.vue\'\nvoid a\n', 'src/pages/modules/QueryLanguage.routes.ts'],
    ['the tests of the module', 'import { a } from \'@/pages/modules/ABAC/utils/update\'\nvoid a\n', 'tests/pages/modules/ABAC/RuleProbe.test.ts'],
    ['the test of a single-file module', 'import { a } from \'@/pages/modules/ModuleCheck.vue\'\nvoid a\n', 'tests/pages/modules/ModuleCheck.test.ts'],
    ['core code importing core code', 'import { a } from \'@/components/QueryLanguage/queryLanguageSchema\'\nvoid a\n', 'src/components/RuleProbe.ts'],
  ])('allows imports from %s', async (_, code, filePath) => {
    expect(await lintImport(code, filePath)).toHaveLength(0)
  })
})
