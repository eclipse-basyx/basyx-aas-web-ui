// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

/// <reference types="vite/client" />
/// <reference types="vite-plugin-vue-layouts-next/client" />
/// <reference types="leaflet" />

declare module 'qrcode'

interface ImportMetaEnv {
  /** Folder of the web-ifc WASM files and the fragments worker, relative to the base path (see config/vite-plugin-ifc-assets.ts) */
  readonly VITE_IFC_ASSETS_PATH: string
}
