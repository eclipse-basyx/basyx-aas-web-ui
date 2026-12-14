// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { Plugin } from 'vite'
import { createHash } from 'node:crypto'
import { createReadStream, readdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

/**
 * Serves the web-ifc WASM files and the @thatopen/fragments worker straight from node_modules,
 * so they always match the installed packages and no copies have to be kept in the repository.
 *
 * The files live under `ifc/<content hash>/`: served by the dev server and emitted into the build.
 * A dependency update changes the hash and therefore the URL, so browsers never combine cached files
 * of an older version with new application code. The folder is exposed as `import.meta.env.VITE_IFC_ASSETS_PATH`.
 */
export function ifcAssetsPlugin (): Plugin {
  const require = createRequire(import.meta.url)
  const webIfcDir = dirname(require.resolve('web-ifc/web-ifc.wasm'))

  // Served file name -> absolute source path
  const sources = new Map<string, string>()
  for (const fileName of readdirSync(webIfcDir).toSorted()) {
    // web-ifc-node.wasm is only used by the Node.js build of web-ifc
    if (fileName.endsWith('.wasm') && fileName !== 'web-ifc-node.wasm') {
      sources.set(fileName, join(webIfcDir, fileName))
    }
  }
  sources.set('worker.mjs', require.resolve('@thatopen/fragments/worker'))

  const hash = createHash('sha256')
  for (const [fileName, source] of sources) {
    hash.update(fileName).update(readFileSync(source))
  }
  const assetsPath = `ifc/${hash.digest('hex').slice(0, 12)}/`

  return {
    name: 'ifc-assets',
    config: () => ({
      define: {
        'import.meta.env.VITE_IFC_ASSETS_PATH': JSON.stringify(assetsPath),
      },
    }),
    configureServer (server) {
      const prefix = `${server.config.base}${assetsPath}`
      server.middlewares.use((req, res, next) => {
        const pathname = req.url?.split('?', 1)[0] ?? ''
        const source = pathname.startsWith(prefix) ? sources.get(pathname.slice(prefix.length)) : undefined
        if (!source) {
          next()
          return
        }
        res.setHeader('Content-Type', source.endsWith('.wasm') ? 'application/wasm' : 'text/javascript')
        createReadStream(source).pipe(res)
      })
    },
    generateBundle () {
      for (const [fileName, source] of sources) {
        // eslint-disable-next-line unicorn/no-this-outside-of-class -- Rollup passes the plugin context as `this`
        this.emitFile({ type: 'asset', fileName: `${assetsPath}${fileName}`, source: readFileSync(source) })
      }
    },
  }
}
