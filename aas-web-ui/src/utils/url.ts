// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { base64Decode } from '@/utils/EncodeDecodeUtils'
import { hasContent, stripLastCharacter } from '@/utils/StringUtils'

export function normalizeBaseUrl (url: string, endpoint: string): string | undefined {
  const raw = url.trim()
  if (!hasContent(raw)) {
    return undefined
  }

  const trimmed = raw.endsWith('/') ? stripLastCharacter(raw) : raw
  return urlPathEndsWith(trimmed, endpoint) ? trimmed : `${trimmed}${endpoint}`
}

/**
 * Returns the path of `url` without scheme and host, e.g. `/submodels` for `http://submodels/submodels`.
 * A value without scheme and host, e.g. `/api/shells`, is returned as it is.
 * @param url url
 * @returns path of the url
 */
export function urlPathOf (url: string): string {
  return url.replace(/^(?:[^/]*:)?\/\/[^/]*/, '')
}

/**
 * Checks whether the path of `url` ends with `suffix`, so a host named like the suffix is no match,
 * e.g. `https://submodels` with the suffix `/submodels`.
 * @param url url
 * @param suffix suffix to look for
 * @returns true if the path ends with the suffix
 */
export function urlPathEndsWith (url: string, suffix: string): boolean {
  return urlPathOf(url).endsWith(suffix)
}

/**
 * Removes `suffix` from the end of `url` if its path ends with it, otherwise only a trailing slash.
 * A host named like the suffix is kept, e.g. `https://submodels` with the suffix `/submodels`.
 * @param url url
 * @param suffix suffix to remove
 * @returns updated url
 */
export function stripLastSegmentOf (url: string, suffix?: string): string {
  if (!suffix) {
    return url
  }
  const trimmed = url.endsWith('/') ? url.slice(0, -1) : url
  return urlPathEndsWith(trimmed, suffix) ? trimmed.slice(0, -suffix.length) : trimmed
}

/**
 * Returns the decoded submodel ID and the idShort path of a path that ends in
 * `/submodels/{base64 ID}/submodel-elements/{idShort path}`.
 * Only the URL path is searched, so a host named `submodels` or `submodel-elements` is skipped,
 * e.g. `http://submodels/submodels/{ID}/submodel-elements/a.b`. An idShort path holds no slash,
 * so it follows the last `/submodel-elements/`; a base64url ID holds none either, so the last `/submodels/` precedes it.
 * @param path submodel element path
 * @returns decoded submodel ID, or an empty string when the path has no `/submodels/`,
 * and the idShort path, or an empty string when the path has no `/submodel-elements/`
 */
export function submodelElementPathParts (path: string): { submodelId: string, idShortPath: string } {
  const urlPath = urlPathOf(path)
  const elementsMarker = '/submodel-elements/'
  const end = urlPath.lastIndexOf(elementsMarker)
  const submodelPath = end === -1 ? urlPath : urlPath.slice(0, end)
  const marker = '/submodels/'
  const start = submodelPath.lastIndexOf(marker)
  return {
    submodelId: start === -1 ? '' : base64Decode(submodelPath.slice(start + marker.length)),
    idShortPath: end === -1 ? '' : urlPath.slice(end + elementsMarker.length),
  }
}

/**
 * Normalizes a configured endpoint URL or path for comparison by trimming
 * whitespace and removing trailing slashes.
 * @param url endpoint URL or path
 * @returns normalized value, or an empty string when no value is given
 */
export function normalizeEndpointUrl (url: string | undefined): string {
  return url?.trim().replace(/\/+$/, '') ?? ''
}
