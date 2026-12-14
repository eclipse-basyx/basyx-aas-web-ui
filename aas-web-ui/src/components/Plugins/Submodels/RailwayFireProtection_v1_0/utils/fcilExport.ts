// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { FireReport, FireTest, HazardLevel, Material, RailwayFireProtectionData } from '../types'
import {
  assignTestSlots,
  type FcilCatalogue,
  fittingProductCategories,
  readFcilCatalogue,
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
  XlsxSizeError,
} from './xlsxTemplate'

/**
 * Export to the UNIFE "Fire Certificate Inventory List" template (TGFS.06, revision 06, English),
 * https://www.unife.org/activities/standards-and-regulation/firesafetylist/. The template is not part of
 * the application (UNIFE's terms of use do not allow redistributing it); the user selects a downloaded copy.
 *
 * The sheet "FCIL" gets one row per requirement set, with up to six tests. Each test goes to the test slot
 * the template gives its test method; tests without one continue in the next rows. The hazard level values
 * of IDTA 02102 are the ones the template offers in "Hazard Level Met"; an unknown value stays out of that
 * list column and goes to "Comments / Remarks". So does `MaterialCharacteristics`, an index from 0 to 100 in
 * IDTA 02102: the template's "Material characteristics" (S) asks for a thickness or diameter in mm.
 *
 * Only the input cells of the template (yellow) are filled in. The grey columns, such as the requirement
 * set and the test reference numbers, are looked up by the template from the product category; until
 * they are filled, the requirement set and the test procedures are listed under "Comments / Remarks".
 * The product category (AK) is filled in if the test methods of the procedures leave exactly one, see
 * fcilClassification; otherwise "Comments / Remarks" lists the candidates, or says why there are none.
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
  const material = [
    ...materialRemarks(data.material),
    ...massRemarks(data.material),
    ...unitRemarks(data.material),
    ...quantityRemarks(data.material),
  ]

  return sortRequirementsSets(data.requirementsSets).flatMap(set => {
    const reports = requirementsSetReports(set, data.reports)
    const tests = reports.flatMap(report => report.tests.map(test => ({ test, report })))
    const reportRemarks = [
      ...new Set(reports.map(report => report.comment.trim()).filter(Boolean)),
      ...set.reportLinks.filter(link => link.status === 'external' && link.url).map(link => `Report: ${link.url}`),
      ...new Set(set.reportLinks.filter(link => link.status === 'repaired' && link.note)
        .map(link => `Report reference repaired: ${link.note}`)),
      ...new Set(set.reportLinks.filter(link => link.status === 'unresolved')
        .map(link => `Report reference not resolved: ${link.keys ? `${link.keys} (${link.note})` : link.note}`)),
    ]
    const testsMethods = tests.map(({ test }) => testMethodsByStandard(test.procedure))
    const level = hazardLevelMeta(set.hazardLevel.code).level
    const fitting = fittingProductCategories(catalogue, set.name, level, testsMethods)
    const categories = fitting?.map(category => category.name) ?? null
    const category = fitting?.length === 1 ? fitting[0] : undefined
    // The template shows the test references of the requirement set it looks up from the product category (AK), so
    // with a category, the tests go to the slots of its requirement set, even if `Requirement` names none
    const testSlots = catalogue.testSlots.get(category?.requirementSet ?? set.name)

    return testRows(tests, testsMethods, testSlots).map((slots, index) => {
      const remarks = [
        index === 0
          ? `Requirement set ${set.name}`
          : `Requirement set ${set.name}, continued from the row above`,
        ...slots.flatMap((entry, slot) => entry ? [`Test method ${slot + 1}: ${entry.test.procedure}`] : []),
        ...(index === 0
          ? [
              ...categoryRemarks(categories, tests.length > 0),
              ...hazardLevelRemarks(set.hazardLevel),
              ...material,
              ...reportRemarks,
            ]
          : []),
      ]
      return {
        ...product,
        ...(index === 0 ? mass : {}),
        ...(index === 0 && category ? { AK: category.name } : {}),
        ...testColumns(slots),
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
  const total = parseDecimal(material?.totalMassPerUnit ?? '')
  const combustible = parseDecimal(material?.combustibleMassPerUnit ?? '')

  return {
    // Numbers only, so that the template can calculate the combustible mass per product (Y). Excel would use a text
    // such as "1,234" there too, read by the locale (1234 in English, 1.234 in German), so it goes to CA instead.
    T: total ?? '',
    U: total === null ? '' : templateUnit(unit),
    V: combustible ?? '',
    W: combustible === null ? '' : templateUnit(unit),
    // The submodel describes one product: with masses in kg, its combustible mass per product equals the mass per
    // unit. Masses per m, m² or m³ need the product's length, area or volume, which the submodel does not contain.
    X: isPerProduct(unit) ? 1 : '',
  }
}

/**
 * Tests by row and test slot. If the template knows the requirement set (by its name or by the product category),
 * each test goes to the slot of its test method in the first row, where the template shows that test reference and its limit; the other tests continue
 * in the next rows, which show none. If no test has a slot, the tests fill the slots in order.
 */
function testRows (tests: TestOfReport[], testsMethods: string[][], slots: string[][] | undefined): Array<Array<TestOfReport | undefined>> {
  const assigned = slots ? assignTestSlots(slots, testsMethods) : []
  const placed = assigned.some(slot => slot !== null)
  const rows = placed ? [Array.from({ length: TESTS_PER_ROW }, (_, slot) => tests[assigned.indexOf(slot)])] : []
  const rest = placed ? tests.filter((_, index) => assigned[index] === null) : tests
  for (let start = 0; start < rest.length; start += TESTS_PER_ROW) {
    rows.push(rest.slice(start, start + TESTS_PER_ROW))
  }
  return rows.length > 0 ? rows : [[]]
}

function testColumns (tests: Array<TestOfReport | undefined>): FcilRow {
  const row: FcilRow = {}
  for (const [index, entry] of tests.entries()) {
    if (!entry) {
      continue
    }
    const { test, report } = entry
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
  } catch (error) {
    // Rejected before unpacking, which says more than that it is the wrong file
    if (error instanceof XlsxSizeError) {
      throw error
    }
    // Not a ZIP file, no workbook or no cover sheet
  }
  throw wrongFile
}

/** Candidates for the product category if the test methods do not leave exactly one, or why there are none */
function categoryRemarks (categories: string[] | null, tested: boolean): string[] {
  if (!tested || categories?.length === 1) {
    return []
  }
  if (categories === null) {
    return ['Product category (column AK): no test procedure names a test method (e.g. T04) or a test standard of one']
  }
  return [categories.length === 0
    ? 'Product category (column AK): none of the template fits these tests'
    : `Product category (column AK), candidates by the tests: ${categories.map(name => name.trim()).join('; ')}`]
}

/** The stored value of a hazard level that is no IDTA 02102 value, and so no entry of the template's list in BY */
function hazardLevelRemarks ({ code, raw }: HazardLevel): string[] {
  return code === 'unknown' && raw.trim() ? [`Hazard level (column BY), not an IDTA 02102 value: ${raw.trim()}`] : []
}

/** MaterialCharacteristics, which is no thickness or diameter for S, but an index from 0 to 100 */
function materialRemarks (material: Material | null): string[] {
  const characteristics = characteristicsLabel(material)
  return characteristics
    ? [`Material characteristics (column S), an IDTA 02102 index from 0 to 100, not a thickness: ${characteristics}`]
    : []
}

/** Masses that are no xs:float number, e.g. "1,234", which stay empty in T and V */
function massRemarks (material: Material | null): string[] {
  const masses = [
    ['Mass per unit (column T)', material?.totalMassPerUnit.trim() ?? ''],
    ['Combustible mass per unit (column V)', material?.combustibleMassPerUnit.trim() ?? ''],
  ]
  return masses.filter(([, value]) => value && parseDecimal(value) === null)
    .map(([column, value]) => `${column}, not an xs:float number: ${value}`)
}

/** The entries of the template's list of units in U and W */
const TEMPLATE_UNITS = ['kg', 'kg/m', 'kg/m²', 'kg/m³']

/** The entry of the template's list of units that the unit stands for, case ignored; '' if there is none */
function templateUnit (unit: string): string {
  return TEMPLATE_UNITS.find(entry => entry === unit.trim().toLowerCase()) ?? ''
}

/** A mass unit that is no entry of the template's list, which allows no other value in U and W */
function unitRemarks (material: Material | null): string[] {
  const unit = material?.massUnit.trim() ?? ''
  const hasMass = Boolean(material?.totalMassPerUnit || material?.combustibleMassPerUnit)
  return hasMass && unit && !templateUnit(unit)
    ? [`Mass unit (columns U and W), not an entry of the template's list: ${unit}`]
    : []
}

/** Masses in kg are per product; kg/m, kg/m² and kg/m³ are per length, area or volume */
function isPerProduct (unit: string): boolean {
  return unit.trim().toLowerCase() === 'kg'
}

/** Why the quantity per product (X) stays empty although there are masses */
function quantityRemarks (material: Material | null): string[] {
  const unit = material?.massUnit.trim() ?? ''
  const hasMass = Boolean(material?.totalMassPerUnit || material?.combustibleMassPerUnit)
  return hasMass && !isPerProduct(unit)
    ? [`Quantity per product (column X): not in the submodel, whose masses are in ${unit || 'no unit'}; fill it in to calculate the combustible mass per product (Y)`]
    : []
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
