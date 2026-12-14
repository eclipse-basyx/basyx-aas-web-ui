// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { SubmodelElementLike } from '@/components/Plugins/Submodels/shared/types'
import { describe, expect, it } from 'vitest'
import { child, pickLangString } from '@/components/Plugins/Submodels/shared/submodelElements'

function element (idShort: string, semanticId?: string): SubmodelElementLike {
  return semanticId
    ? { idShort, semanticId: { keys: [{ type: 'GlobalReference', value: semanticId }] } }
    : { idShort }
}

function collection (...value: SubmodelElementLike[]): SubmodelElementLike {
  return { modelType: 'SubmodelElementCollection', value }
}

describe('child', () => {
  it('finds a child by idShort, ignoring case and a numeric suffix', () => {
    const report = element('report01')

    expect(child(collection(element('Other'), report), 'Report')).toBe(report)
  })

  it('does not take an idShort that only starts with the name', () => {
    expect(child(collection(element('PreviewFileName')), 'PreviewFile')).toBeUndefined()
  })

  it.each([
    ['version and revision', 'https://admin-shell.io/idta/Example/PreviewFile/1/0'],
    ['version only', 'https://admin-shell.io/idta/Example/PreviewFile/1'],
    ['no version', 'https://admin-shell.io/idta/Example/PreviewFile'],
    ['a trailing slash', 'https://admin-shell.io/idta/Example/PreviewFile/1/0/'],
  ])('finds a child only by its semanticId with %s', (_, semanticId) => {
    const file = element('Thumbnail', semanticId)

    expect(child(collection(element('Other'), file), 'PreviewFile')).toBe(file)
  })

  it.each([
    ['another name', 'https://admin-shell.io/idta/Example/MyPreviewFile/1/0'],
    ['more than two numeric segments', 'https://admin-shell.io/idta/Example/PreviewFile/1/0/0'],
    ['another segment after the name', 'https://admin-shell.io/idta/Example/PreviewFile/Image'],
  ])('does not take a semanticId with %s', (_, semanticId) => {
    expect(child(collection(element('Thumbnail', semanticId)), 'PreviewFile')).toBeUndefined()
  })

  it('prefers an idShort match over an earlier semanticId match', () => {
    // IDTA 02102 v1.0 example: LabInformation carries the semanticId of ReportComment
    const labInformation = element('LabInformation', 'https://admin-shell.io/idta/RailwayFireProtection/ReportComment/1/0')
    const reportComment = element('ReportComment', 'https://admin-shell.io/idta/RailwayFireProtection/ReportComment/1/0')

    expect(child(collection(labInformation, reportComment), 'ReportComment')).toBe(reportComment)
  })

  it('reads the children of a Submodel from submodelElements', () => {
    const file = element('DigitalFile')

    expect(child({ modelType: 'Submodel', submodelElements: [file] }, 'DigitalFile')).toBe(file)
  })

  it('returns undefined for a missing parent or no match', () => {
    expect(child(undefined, 'Report')).toBeUndefined()
    expect(child(null, 'Report')).toBeUndefined()
    expect(child(collection(element('Other')), 'Report')).toBeUndefined()
  })
})

describe('pickLangString', () => {
  it('prefers the exact language tag, then the same primary subtag, then the first text', () => {
    expect(pickLangString([{ language: 'de', text: 'X' }, { language: 'en-US', text: 'Y' }])).toBe('Y')
    expect(pickLangString([{ language: 'en-US', text: 'US' }, { language: 'en', text: 'en' }])).toBe('en')
    expect(pickLangString([{ language: 'de', text: 'X' }, { language: 'EN', text: 'Y' }])).toBe('Y')
    expect(pickLangString([{ language: 'de', text: 'X' }, { language: 'fr', text: 'Z' }])).toBe('X')
  })

  it('skips empty texts', () => {
    expect(pickLangString([{ language: 'en', text: '' }, { language: 'de', text: 'X' }])).toBe('X')
    expect(pickLangString([{ language: 'en', text: ' ' }, { language: 'en-GB', text: 'GB' }])).toBe('GB')
    expect(pickLangString([{ language: 'en', text: '' }])).toBe('')
    expect(pickLangString([])).toBe('')
  })
})
