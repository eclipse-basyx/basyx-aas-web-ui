// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { hasItems } from '@/utils/array'
import { base64Encode } from '@/utils/EncodeDecodeUtils'
import { normalizeBaseUrl, stripLastSegmentOf, submodelElementPathParts, urlPathEndsWith, urlPathOf } from '@/utils/url'

describe('Array Utilities (array.ts)', () => {
  describe('hasItems', () => {
    it('should return true if array contains valid elements', () => {
      expect(hasItems([1, 2, 3])).toBe(true)
      expect(hasItems(['a'])).toBe(true)
    })

    it('should return true if array contains elements alongside nullish values', () => {
      expect(hasItems([null, 'valid element', undefined])).toBe(true)
    })

    it('should return false for empty arrays', () => {
      expect(hasItems([])).toBe(false)
    })

    it('should return false if array only contains null or undefined values', () => {
      expect(hasItems([null])).toBe(false)
      expect(hasItems([undefined, null, undefined])).toBe(false)
    })

    it('should return false for null and undefined inputs', () => {
      expect(hasItems(null)).toBe(false)
      expect(hasItems(undefined)).toBe(false)
    })
  })
})

describe('URL Utilities (url.ts)', () => {
  describe('normalizeBaseUrl', () => {
    const endpoint = '/companies'

    it('should return undefined if input string is empty or whitespace', () => {
      expect(normalizeBaseUrl('', endpoint)).toBeUndefined()
      expect(normalizeBaseUrl(' '.repeat(3), endpoint)).toBeUndefined()
    })

    it('should append the endpoint if missing from base url', () => {
      expect(normalizeBaseUrl('https://example.com', endpoint))
        .toBe('https://example.com/companies')
    })

    it('should strip trailing slash before appending endpoint', () => {
      expect(normalizeBaseUrl('https://example.com/', endpoint))
        .toBe('https://example.com/companies')
    })

    it('should return original string if endpoint is already present', () => {
      expect(normalizeBaseUrl('https://example.com/companies', endpoint))
        .toBe('https://example.com/companies')
    })

    it('should append the endpoint to a host named like it', () => {
      expect(normalizeBaseUrl('http://companies', endpoint)).toBe('http://companies/companies')
      expect(normalizeBaseUrl('http://companies/companies/', endpoint)).toBe('http://companies/companies')
    })
  })

  describe('urlPathOf', () => {
    it.each([
      ['http://submodels/submodels', '/submodels'],
      ['http://shells:8081', ''],
      ['//shells/api', '/api'],
      ['/api/shells', '/api/shells'],
    ])('should return the path of %s without scheme and host', (url, expected) => {
      expect(urlPathOf(url)).toBe(expected)
    })
  })

  describe('urlPathEndsWith', () => {
    it.each([
      ['https://example.com/submodels', '/submodels', true],
      ['http://submodels', '/submodels', false],
      ['http://submodels/', '/submodels', false],
      ['http://submodels:8081', '/submodels', false],
      ['http://submodels/submodels', '/submodels', true],
      ['https://query/submodels', '/query/submodels', false],
      ['/api/shells', '/shells', true],
    ])('should look for the suffix only in the path of %s', (url, suffix, expected) => {
      expect(urlPathEndsWith(url, suffix)).toBe(expected)
    })
  })

  describe('submodelElementPathParts', () => {
    const id = base64Encode('urn:sm:1')

    it.each([
      `https://example.com/submodels/${id}/submodel-elements/a.b`,
      `http://submodels/submodels/${id}/submodel-elements/a.b`,
      `http://submodels:8081/submodels/submodels/${id}/submodel-elements/a.b`,
      `https://example.com/shells/${base64Encode('urn:aas:1')}/submodels/${id}/submodel-elements/a.b`,
    ])('should decode the ID after the last /submodels/ of %s and return the idShort path', path => {
      expect(submodelElementPathParts(path)).toEqual({ submodelId: 'urn:sm:1', idShortPath: 'a.b' })
    })

    it('should split at the last /submodel-elements/ in the path, not in a host named submodel-elements', () => {
      expect(submodelElementPathParts('http://submodel-elements/submodels/c20/submodel-elements/a.b'))
        .toEqual({ submodelId: 'sm', idShortPath: 'a.b' })
    })

    it('should return an empty submodel ID when the path has no /submodels/', () => {
      expect(submodelElementPathParts('https://example.com/shells/submodel-elements/a').submodelId).toBe('')
    })
  })

  describe('stripLastSegmentOf', () => {
    it('should return url unchanged when suffix is undefined', () => {
      expect(stripLastSegmentOf('https://example.com/shells')).toBe('https://example.com/shells')
    })

    it('should return url unchanged when suffix is empty string', () => {
      expect(stripLastSegmentOf('https://example.com/shells', '')).toBe('https://example.com/shells')
    })

    it('should strip matching suffix', () => {
      expect(stripLastSegmentOf('https://example.com/shells', '/shells'))
        .toBe('https://example.com')
    })

    it('should strip matching suffix with trailing slash on url', () => {
      expect(stripLastSegmentOf('https://example.com/shells/', '/shells'))
        .toBe('https://example.com')
    })

    it('should strip multi-segment suffix', () => {
      expect(stripLastSegmentOf('https://example.com/lookup/shells', '/lookup/shells'))
        .toBe('https://example.com')
    })

    it('should strip suffix preserving path prefix', () => {
      expect(stripLastSegmentOf('https://example.com/my-prefix/shells', '/shells'))
        .toBe('https://example.com/my-prefix')
    })

    it('should return url unchanged when suffix does not match', () => {
      expect(stripLastSegmentOf('https://example.com/submodels', '/shells'))
        .toBe('https://example.com/submodels')
    })

    it('should return url unchanged when suffix is only a partial match', () => {
      expect(stripLastSegmentOf('https://example.com/shell-descriptors', '/shells'))
        .toBe('https://example.com/shell-descriptors')
    })

    it.each([
      ['https://submodels/', '/submodels', 'https://submodels'],
      ['http://shell-descriptors', '/shell-descriptors', 'http://shell-descriptors'],
      ['http://lookup/shells', '/lookup/shells', 'http://lookup/shells'],
      ['https://submodels/submodels', '/submodels', 'https://submodels'],
      ['/api/shells', '/shells', '/api'],
    ])('should strip the suffix only from the path of %s', (url, suffix, expected) => {
      expect(stripLastSegmentOf(url, suffix)).toBe(expected)
    })
  })
})
