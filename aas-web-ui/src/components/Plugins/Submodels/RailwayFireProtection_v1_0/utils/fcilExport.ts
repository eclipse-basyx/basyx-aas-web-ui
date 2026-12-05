import type { FireReport, FireTest, HazardLevel, RailwayFireProtectionData } from '../types'
import {
  type FcilCatalogue,
  productCategoryCandidates,
  readFcilCatalogue,
  testMethods,
  testMethodsByStandard,
} from './fcilClassification'
import { hazardLevelMeta } from './hazardLevel'
import { characteristicsLabel, parseDecimal, requirementsSetReports, sortRequirementsSets } from './presentation'
import {
  cellFill,
  type CellValue,
  clearFormulaResults,
  columnName,
  columnNumber,
  openXlsx,
  setCell,
  sheetTexts,
  worksheet,
  xlsxBytes,
  type XlsxPackage,
} from './xlsxTemplate'

/**
 * Export to the UNIFE "Fire Certificate Inventory List" template (TGFS.06, revision 06, English),
 * https://www.unife.org/activities/standards-and-regulation/firesafetylist/. The template is not part of
 * the application (UNIFE's terms of use do not allow redistributing it); the user selects a downloaded copy.
 *
 * The sheet "FCIL" gets one row per requirement set, with up to six tests; further tests continue in
 * the next row. The hazard level values of IDTA 02102 are the ones the template offers in "Hazard Level Met";
 * an unknown value stays out of that list column and goes to "Comments / Remarks".
 *
 * Only the input cells of the template (yellow) are filled in. The grey columns, such as the requirement
 * set and the test reference numbers, are looked up by the template from the product category; until
 * they are filled, the requirement set and the test procedures are listed under "Comments / Remarks".
 * The product category (AK) is filled in if the test methods the procedures name leave exactly one, see
 * fcilClassification; otherwise "Comments / Remarks" lists the candidates, or says why there are none,
 * and adds the candidates by test standard number for procedures that name no test method.
 */

/** Cells to fill in, by column name (e.g. "AP") */
export type FcilRow = Record<string, CellValue>

interface TestOfReport { test: FireTest, report: FireReport }

const FCIL_SHEET = 'FCIL'
const COVER_SHEET = 'Cover Sheet'
/** Rows prepared by the template, filled with sample product categories in column AK */
const FIRST_ROW = 11
const LAST_ROW = 481
const TESTS_PER_ROW = 6
/**
 * Input columns of test method 1; each test method takes the next six columns. Its first two columns,
 * test reference number and requirement, are looked up by the template.
 */
const TEST_COLUMNS = { result: 'AP', laboratory: 'AQ', reportNumber: 'AR', date: 'AS' }
/** Fills of the template's input cells, light yellow: as RGB in "FCIL", as legacy palette colour on the "Cover Sheet" */
const INPUT_FILLS = new Set(['rgb:FFFFFF99', 'indexed:43'])

/** The requirement sets need more rows than the template prepares; the template itself is fine */
export class FcilRowLimitError extends Error {
  constructor (rows: number) {
    super(`These requirement sets need ${rows} rows, but the FCIL template has only ${LAST_ROW - FIRST_ROW + 1} (rows ${FIRST_ROW} to ${LAST_ROW}).`)
    this.name = 'FcilRowLimitError'
  }
}

/**
 * The template filled with the submodel data, as XLSX file; fails if `template` is no FCIL template of this layout,
 * or with `FcilRowLimitError` if the rows do not fit
 */
export function fillFcilTemplate (template: Uint8Array, data: RailwayFireProtectionData): Uint8Array {
  const xlsx = openFcilTemplate(template)
  const rows = fcilRows(data, readFcilCatalogue(xlsx))
  if (FIRST_ROW + rows.length - 1 > LAST_ROW) {
    throw new FcilRowLimitError(rows.length)
  }

  const cover = worksheet(xlsx, COVER_SHEET)
  setInputCell(xlsx, cover, 'K27', data.manufacturer?.productDesignation ?? '')
  setInputCell(xlsx, cover, 'F36', data.manufacturer?.name ?? '')

  const fcil = worksheet(xlsx, FCIL_SHEET)
  // Hazard level of the vehicle: chosen by the customer, not part of the submodel
  setInputCell(xlsx, fcil, 'O6', null)
  for (let row = FIRST_ROW; row <= LAST_ROW; row++) {
    setInputCell(xlsx, fcil, `AK${row}`, null)
  }
  for (const [index, row] of rows.entries()) {
    for (const [column, value] of Object.entries(row)) {
      setInputCell(xlsx, fcil, `${column}${FIRST_ROW + index}`, value)
    }
  }
  clearFormulaResults(fcil, FIRST_ROW)

  return xlsxBytes(xlsx)
}

/** The FCIL rows of the requirement sets, ordered by name as in the visualization */
export function fcilRows (data: RailwayFireProtectionData, catalogue: FcilCatalogue): FcilRow[] {
  const product = productColumns(data)
  const mass = massColumns(data)

  return sortRequirementsSets(data.requirementsSets).flatMap(set => {
    const reports = requirementsSetReports(set, data.reports)
    const tests = reports.flatMap(report => report.tests.map(test => ({ test, report })))
    const reportRemarks = [
      ...new Set(reports.map(report => report.comment.trim()).filter(Boolean)),
      ...set.reportLinks.filter(link => link.status === 'external' && link.url).map(link => `Report: ${link.url}`),
      ...new Set(set.reportLinks.filter(link => link.status === 'repaired' && link.note)
        .map(link => `Report reference repaired: ${link.note}`)),
    ]
    const procedures = tests.map(({ test }) => test.procedure)
    const level = hazardLevelMeta(set.hazardLevel.code).level
    const categories = productCategoryCandidates(catalogue, set.name, level, procedures.map(procedure => testMethods(procedure)))
    // The test standards are not checked against EN 45545-2: their candidates go to the remarks only
    const categoriesByStandard = procedures.some(procedure => testMethods(procedure).length === 0)
      ? productCategoryCandidates(catalogue, set.name, level, procedures.map(procedure => testMethodsByStandard(procedure)))
      : null

    const chunks: TestOfReport[][] = []
    for (let start = 0; start < Math.max(tests.length, 1); start += TESTS_PER_ROW) {
      chunks.push(tests.slice(start, start + TESTS_PER_ROW))
    }

    return chunks.map((chunk, index) => {
      const first = index * TESTS_PER_ROW + 1
      const remarks = [
        index === 0
          ? `Requirement set ${set.name}`
          : `Requirement set ${set.name}, tests ${first}–${first + chunk.length - 1}, continued from the row above`,
        ...chunk.map(({ test }, position) => `Test method ${position + 1}: ${test.procedure}`),
        ...(index === 0
          ? [...categoryRemarks(categories, categoriesByStandard, tests.length > 0), ...hazardLevelRemarks(set.hazardLevel), ...reportRemarks]
          : []),
      ]
      return {
        ...product,
        ...(index === 0 ? mass : {}),
        ...(index === 0 && categories?.length === 1 ? { AK: categories[0] } : {}),
        ...testColumns(chunk),
        // The IDTA 02102 value, which is also an entry of the template's list; the list allows no other value
        BY: set.hazardLevel.code === 'unknown' ? '' : hazardLevelMeta(set.hazardLevel.code).label,
        CA: remarks.join('\n'),
      }
    })
  })
}

/** e.g. "FCIL Example power socket module.xlsx" */
export function fcilFileName (data: RailwayFireProtectionData): string {
  const name = data.manufacturer?.productDesignation || data.material?.name || 'Railway Fire Protection'
  return `FCIL ${name.replaceAll(/[\\/:*?"<>|]+/g, '_').trim()}.xlsx`
}

/** Product and material, the same in every row */
function productColumns (data: RailwayFireProtectionData): FcilRow {
  const { manufacturer, material } = data

  return {
    N: manufacturer?.articleNumber || manufacturer?.orderCode || '',
    P: manufacturer?.productDesignation ?? '',
    Q: material?.name ?? '',
    R: material?.manufacturer ?? '',
    S: characteristicsLabel(material),
    AJ: material?.testedCombination ?? '',
  }
}

/**
 * Mass and quantity, only in the first row of a requirement set: the template calculates the combustible
 * mass per product (Y) in each row, so a continuation row would count the product's mass again
 */
function massColumns (data: RailwayFireProtectionData): FcilRow {
  const { material } = data
  const unit = material?.massUnit ?? ''
  const total = material?.totalMassPerUnit ?? ''
  const combustible = material?.combustibleMassPerUnit ?? ''

  return {
    // Numbers, so that the template can calculate the combustible mass per product
    T: parseDecimal(total) ?? total,
    U: total ? unit : '',
    V: parseDecimal(combustible) ?? combustible,
    W: combustible ? unit : '',
    // The submodel describes one product, so the template's combustible mass per product equals the mass per unit
    X: 1,
  }
}

function testColumns (tests: TestOfReport[]): FcilRow {
  const row: FcilRow = {}
  for (const [index, { test, report }] of tests.entries()) {
    const column = (first: string) => columnName(columnNumber(first) + index * TESTS_PER_ROW)
    row[column(TEST_COLUMNS.result)] = test.result
    row[column(TEST_COLUMNS.laboratory)] = report.lab?.name ?? ''
    row[column(TEST_COLUMNS.reportNumber)] = test.reportNumber || report.reportNumbers.join(', ')
    row[column(TEST_COLUMNS.date)] = templateDate(test.date)
  }
  return row
}

/** The template, checked for document number and revision; the cell layout differs between revisions and languages */
function openFcilTemplate (template: Uint8Array): XlsxPackage {
  const wrongFile = new Error('The file is not the English UNIFE FCIL template TGFS.06, revision 06.')
  try {
    const xlsx = openXlsx(template)
    const cover = sheetTexts(xlsx, worksheet(xlsx, COVER_SHEET))
    if (cover.get('M5')?.includes('TGFS.06') && cover.get('M6')?.trim().startsWith('Revision: 06')) {
      return xlsx
    }
  } catch {
    // Not a ZIP file, no workbook or no cover sheet
  }
  throw wrongFile
}

/**
 * Candidates for the product category if the named test methods do not leave exactly one, or why there are none,
 * followed by the candidates by test standard number, if any procedure names no test method
 */
function categoryRemarks (categories: string[] | null, categoriesByStandard: string[] | null, tested: boolean): string[] {
  if (!tested || categories?.length === 1) {
    return []
  }
  const remarks = [categories === null
    ? 'Product category (column AK): none of the test procedures names an EN 45545-2 test method (e.g. T04)'
    : candidatesRemark('by the tests', categories)]
  if (categoriesByStandard !== null) {
    remarks.push(candidatesRemark('by test standard number, not checked against EN 45545-2', categoriesByStandard))
  }
  return remarks
}

function candidatesRemark (source: string, categories: string[]): string {
  return categories.length === 0
    ? `Product category (column AK) ${source}: none of the template fits these tests`
    : `Product category (column AK), candidates ${source}: ${categories.map(name => name.trim()).join('; ')}`
}

/** The stored value of a hazard level that is no IDTA 02102 value, and so no entry of the template's list in BY */
function hazardLevelRemarks ({ code, raw }: HazardLevel): string[] {
  return code === 'unknown' && raw.trim() ? [`Hazard level (column BY), not an IDTA 02102 value: ${raw.trim()}`] : []
}

/** Fills in a cell, or fails if it is no input cell (yellow) of the template */
function setInputCell (xlsx: XlsxPackage, sheet: Document, reference: string, value: CellValue): void {
  if (!INPUT_FILLS.has(cellFill(xlsx, sheet, reference))) {
    throw new Error(`Cell ${reference} is no input cell of the FCIL template.`)
  }
  setCell(sheet, reference, value)
}

/** The template asks for dd/mm/yyyy; other values are kept as they are */
function templateDate (value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim())
  return match ? `${match[3]}/${match[2]}/${match[1]}` : value
}
