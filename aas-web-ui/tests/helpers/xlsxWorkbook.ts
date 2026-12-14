// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { strToU8, zipSync } from 'fflate'
import { columnNumber } from '@/components/Plugins/Submodels/RailwayFireProtection_v1_0/utils/xlsxTemplate'

/**
 * Small XLSX files for tests, with only the parts that xlsxTemplate.ts reads and writes: workbook,
 * relationships, content types, styles, worksheets and optionally a calculation chain.
 */

// Namespace names are fixed identifiers, not addresses to load
/* eslint-disable unicorn/prefer-https */
const MAIN_NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const RELATIONSHIPS_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const PACKAGE_RELATIONSHIPS_NS = 'http://schemas.openxmlformats.org/package/2006/relationships'
const CONTENT_TYPES_NS = 'http://schemas.openxmlformats.org/package/2006/content-types'
/* eslint-enable unicorn/prefer-https */
const XML_DECLARATION = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'

/**
 * Cell fills, as `cellFill` reads them: `input` is the light yellow of the FCIL template's input cells,
 * `cover-input` the same as legacy palette colour (its cover sheet), `lookup` the grey of its looked-up cells
 */
const FILLS = {
  'input': '<fgColor rgb="FFFFFF99"/>',
  'cover-input': '<fgColor indexed="43"/>',
  'lookup': '<fgColor rgb="FFE4DFEC"/>',
  'theme': '<fgColor theme="4" tint="0.59999389629810485"/>',
}

export type TestFill = keyof typeof FILLS

export interface TestCell {
  fill?: TestFill
  /** Written as inline string */
  text?: string
  /** The `f` element as XML, e.g. `<f t="shared" ref="A1:A3" si="0">B1*2</f>` */
  formula?: string
  /** Cached result of the formula */
  value?: string
}

/** Cells by reference (e.g. "A1"), per worksheet by tab name, in tab order */
export type TestSheets = Record<string, Record<string, TestCell>>

/** An XLSX file with the given worksheets; with `calcChain`, it also has a calculation chain */
export function testWorkbook (sheets: TestSheets, { calcChain = false } = {}): Uint8Array {
  const names = Object.keys(sheets)
  const parts: Record<string, string> = {
    '[Content_Types].xml': contentTypes(names.length, calcChain),
    '_rels/.rels': relationships([['rId1', 'officeDocument', 'xl/workbook.xml']]),
    'xl/workbook.xml': `<workbook xmlns="${MAIN_NS}" xmlns:r="${RELATIONSHIPS_NS}"><sheets>`
      + names.map((name, index) => `<sheet name="${escapeXml(name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`).join('')
      + '</sheets><calcPr calcId="191029"/></workbook>',
    'xl/_rels/workbook.xml.rels': relationships([
      ...names.map((_, index): Relationship => [`rId${index + 1}`, 'worksheet', `worksheets/sheet${index + 1}.xml`]),
      [`rId${names.length + 1}`, 'styles', 'styles.xml'],
      ...(calcChain ? [[`rId${names.length + 2}`, 'calcChain', 'calcChain.xml'] satisfies Relationship] : []),
    ]),
    'xl/styles.xml': styles(),
  }
  for (const [index, cells] of Object.values(sheets).entries()) {
    parts[`xl/worksheets/sheet${index + 1}.xml`] = worksheetXml(cells)
  }
  if (calcChain) {
    parts['xl/calcChain.xml'] = `<calcChain xmlns="${MAIN_NS}"><c r="A1" i="1"/></calcChain>`
  }
  return zipSync(Object.fromEntries(Object.entries(parts).map(([path, xml]) => [path, strToU8(XML_DECLARATION + xml)])))
}

type Relationship = [id: string, type: string, target: string]

function relationships (entries: Relationship[]): string {
  return `<Relationships xmlns="${PACKAGE_RELATIONSHIPS_NS}">`
    + entries.map(([id, type, target]) => `<Relationship Id="${id}" Type="${RELATIONSHIPS_NS}/${type}" Target="${target}"/>`).join('')
    + '</Relationships>'
}

function contentTypes (sheetCount: number, calcChain: boolean): string {
  const override = (part: string, type: string) =>
    `<Override PartName="${part}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.${type}+xml"/>`
  return `<Types xmlns="${CONTENT_TYPES_NS}">`
    + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    + '<Default Extension="xml" ContentType="application/xml"/>'
    + override('/xl/workbook.xml', 'sheet.main')
    + Array.from({ length: sheetCount }, (_, index) => override(`/xl/worksheets/sheet${index + 1}.xml`, 'worksheet')).join('')
    + override('/xl/styles.xml', 'styles')
    + (calcChain ? override('/xl/calcChain.xml', 'calcChain') : '')
    + '</Types>'
}

/** Style 0 has no fill; style n + 1 has the n-th fill of `FILLS`, which follows the two fills Excel reserves */
function styles (): string {
  const fills = Object.values(FILLS)
  return `<styleSheet xmlns="${MAIN_NS}">`
    + `<fills count="${fills.length + 2}"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>`
    + fills.map(color => `<fill><patternFill patternType="solid">${color}</patternFill></fill>`).join('')
    + `</fills><cellXfs count="${fills.length + 1}"><xf fillId="0"/>`
    + fills.map((_, index) => `<xf fillId="${index + 2}" applyFill="1"/>`).join('')
    + '</cellXfs></styleSheet>'
}

function worksheetXml (cells: Record<string, TestCell>): string {
  const rows = new Map<number, Array<[column: number, xml: string]>>()
  for (const [reference, cell] of Object.entries(cells)) {
    const [, column = '', row = ''] = /^([A-Z]+)(\d+)$/.exec(reference) ?? []
    const entries = rows.get(Number(row)) ?? []
    entries.push([columnNumber(column), cellXml(reference, cell)])
    rows.set(Number(row), entries)
  }
  const byColumn = (entries: Array<[column: number, xml: string]>) =>
    entries.toSorted(([a], [b]) => a - b).map(([, xml]) => xml).join('')
  const rowsXml = [...rows].toSorted(([a], [b]) => a - b).map(([row, entries]) => `<row r="${row}">${byColumn(entries)}</row>`)
  return `<worksheet xmlns="${MAIN_NS}"><sheetData>${rowsXml.join('')}</sheetData></worksheet>`
}

function cellXml (reference: string, { fill, text, formula, value }: TestCell): string {
  const style = fill ? ` s="${Object.keys(FILLS).indexOf(fill) + 1}"` : ''
  const content = (formula ?? '')
    + (value === undefined ? '' : `<v>${escapeXml(value)}</v>`)
    + (text === undefined ? '' : `<is><t xml:space="preserve">${escapeXml(text)}</t></is>`)
  return `<c r="${reference}"${style}${text === undefined ? '' : ' t="inlineStr"'}>${content}</c>`
}

function escapeXml (text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}
