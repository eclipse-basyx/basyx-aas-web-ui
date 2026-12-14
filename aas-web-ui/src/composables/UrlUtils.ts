// SPDX-FileCopyrightText: 2025 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { useRequestHandling } from '@/composables/RequestHandling'
import { isSvgContentType, rasterImageBlobType, svgDataUrl } from '@/utils/FileHandling'

export const urlRegex
  = /^(?:(?:https?|ftp):)?\/\/(?:\S+@)?(?:(?!(?:10|127)(?:\.\d{1,3}){3})(?!(?:169\.254|192\.168)(?:\.\d{1,3}){2})(?!172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2})(?:[1-9]\d?|1\d\d|2[01]\d|22[0-3])(?:\.(?:1?\d{1,2}|2[0-4]\d|25[0-5])){2}\.(?:[1-9]\d?|1\d\d|2[0-4]\d|25[0-4])|(?:(?:[a-z0-9\u00A1-\uFFFF][\w\u00A1-\uFFFF-]{0,62})?[a-z0-9\u00A1-\uFFFF]\.)+[a-z\u00A1-\uFFFF]{2,}\.?)(?::\d{2,5})?(?:[/?#]\S*)?$/i

export function useUrlUtils () {
  const { getRequest } = useRequestHandling()

  /**
   * Returns a URL to display an image with an <img> element: external URLs unchanged, and for
   * repository files an object URL if the bytes are a PNG, JPEG, GIF or WebP image, or a data URL
   * if the repository serves the file as SVG. The caller should revoke a blob: URL with
   * URL.revokeObjectURL once it is no longer shown.
   *
   * @param {string} url - The URL of the image.
   * @returns {string} The image URL, or an empty string if the request fails or the file is no raster image.
   */
  async function getBlobUrl (url: string, isExternal: boolean): Promise<string> {
    if (!url || url.trim() === '') {
      return ''
    }

    if (isExternal) {
      return url
    }

    const response = await getRequest(url, 'retrieving File', false, undefined, undefined, 'blob')
    if (!response.success || !(response.data instanceof Blob)) {
      return ''
    }
    // Object URLs share the Web UI origin. Opened as a document, SVG, HTML or any other
    // server-chosen media type could run script there, so only re-typed raster images get one.
    const blob = response.data
    const type = await rasterImageBlobType(blob)
    if (type) {
      return URL.createObjectURL(blob.slice(0, blob.size, type))
    }
    return isSvgContentType(blob.type) ? svgDataUrl(new Uint8Array(await blob.arrayBuffer())) : ''
  }

  return { getBlobUrl }
}
