// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { dirname, isAbsolute, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const sourceRoot = resolve(projectRoot, 'src')
const sourceModuleRoot = resolve(sourceRoot, 'pages', 'modules')
const testModuleRoot = resolve(projectRoot, 'tests', 'pages', 'modules')

const flatModuleSuffix = /\.(?:vue|routes(?:\.ts)?)$/

// Name of the module a path belongs to, e.g. QueryLanguage for QueryLanguage.routes.ts or QueryLanguage/index.vue
function getModuleName (path) {
  const relativePath = relative(sourceModuleRoot, path)
  if (!relativePath || relativePath.startsWith('..') || isAbsolute(relativePath)) {
    return null
  }
  return relativePath.includes(sep)
    ? relativePath.split(sep, 1)[0]
    : relativePath.replace(flatModuleSuffix, '')
}

function resolveImportPath (source, filename) {
  if (source.startsWith('@/')) {
    return resolve(sourceRoot, source.slice(2))
  }
  if (source.startsWith('.')) {
    return resolve(dirname(filename), source)
  }
  return null
}

const noCrossModuleImports = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow imports from a module in src/pages/modules outside that module and its tests.',
    },
    schema: [],
    messages: {
      crossModuleImport: 'Do not import from the \'{{module}}\' module here: deleting that module would break this file. Move shared code out of src/pages/modules.',
    },
  },
  create (context) {
    const fileModule = getModuleName(context.filename)
    const testPath = relative(testModuleRoot, context.filename)

    function checkSource (node) {
      const source = node.source
      const value = source?.type === 'TemplateLiteral' && source.expressions.length === 0
        ? source.quasis[0].value.cooked
        : source?.value
      if (typeof value !== 'string') {
        return
      }

      const importPath = resolveImportPath(value.split('?', 1)[0], context.filename)
      const importModule = importPath && getModuleName(importPath)
      if (!importModule || importModule === fileModule || testPath.startsWith(importModule + sep)) {
        return
      }

      // Only a single-file entry or its manifest can have a matching flat test.
      const flatTest = testPath === `${importModule}.test.ts`
        && dirname(importPath) === sourceModuleRoot
        && flatModuleSuffix.test(importPath)
      if (!flatTest) {
        context.report({ node: source, messageId: 'crossModuleImport', data: { module: importModule } })
      }
    }

    return {
      ImportDeclaration: checkSource,
      ImportExpression: checkSource,
      ExportNamedDeclaration: checkSource,
      ExportAllDeclaration: checkSource,
    }
  },
}

export { noCrossModuleImports }
