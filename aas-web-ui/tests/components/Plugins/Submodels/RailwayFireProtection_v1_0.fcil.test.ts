// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type {
  FireReport,
  FireTest,
  RailwayFireProtectionData,
  RequirementsSet,
} from '@/components/Plugins/Submodels/RailwayFireProtection_v1_0/types'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import {
  assignTestSlots,
  type FcilCatalogue,
  productCategoryCandidates,
  readFcilCatalogue,
  testMethods,
  testMethodsByStandard,
} from '@/components/Plugins/Submodels/RailwayFireProtection_v1_0/utils/fcilClassification'
import {
  fcilFileName,
  FcilRowLimitError,
  fcilRows,
  fillFcilTemplate,
} from '@/components/Plugins/Submodels/RailwayFireProtection_v1_0/utils/fcilExport'
import { HAZARD_LEVEL_ORDER, hazardLevelMeta, parseHazardLevel } from '@/components/Plugins/Submodels/RailwayFireProtection_v1_0/utils/hazardLevel'
import {
  cellFill,
  cellText,
  columnName,
  columnNumber,
  MAX_CELL_LENGTH,
  openXlsx,
  setCell,
  sheetTexts,
  shiftFormula,
  worksheet,
  xlsxBytes,
  XlsxSizeError,
} from '@/components/Plugins/Submodels/RailwayFireProtection_v1_0/utils/xlsxTemplate'
import { downloadFcilTemplate } from '../../../helpers/unifeTemplates'
import { type TestCell, testWorkbook } from '../../../helpers/xlsxWorkbook'

// UNIFE FCIL template, loaded from unife.org (not redistributable, so not in the repository) only with
// FCIL_TEMPLATE_REQUIRED=1, which also makes loading fail if it is unavailable. Without it, the tests that need it are
// skipped; the tests with a test workbook or the empty catalogue run either way.
const template = await downloadFcilTemplate()
const catalogue = template ? readFcilCatalogue(openXlsx(template.slice())) : undefined

/** A catalogue without requirement sets: no product categories, and tests fill the test slots in order */
const EMPTY_CATALOGUE: FcilCatalogue = { requirementSets: new Map(), productCategories: [], testSlots: new Map() }

/** A fresh copy of the template */
function templateBytes (): Uint8Array {
  return template!.slice()
}

function test (procedure: string, result: string, date = '2026-03-17'): FireTest {
  return { key: procedure, idShort: 'Test', procedure, result, date, comment: '', reportNumber: 'TR-1' }
}

function report (index: number, tests: FireTest[], comment = ''): FireReport {
  return {
    key: `report-${index}`,
    index,
    idShort: `Report__0${index}__`,
    reportNumbers: ['TR-1'],
    file: null,
    comment,
    tests,
    lab: { name: 'Fire Lab', accreditation: '', author: '', address: null, email: '', phone: '', website: '' },
  }
}

function requirementsSet (index: number, name: string, raw: string, reportIndex: number | null): RequirementsSet {
  return {
    key: `set-${index}`,
    index,
    idShort: `RequirementsSet__0${index}__`,
    name,
    requirement: `${name} requirement`,
    hazardLevel: { code: raw.endsWith('1') ? 'HL1' : (raw.endsWith('3') ? 'HL3' : 'unknown'), raw },
    reportLinks: reportIndex === null
      ? []
      : [{ key: 'link', status: 'resolved', reportIndex, url: '', keys: '', note: '' }],
  }
}

function sampleData (): RailwayFireProtectionData {
  const manyTests = Array.from({ length: 8 }, (_, index) => test(`EN ${index + 1}`, String(index)))
  return {
    manufacturer: {
      name: 'Example Rail Components GmbH',
      productDesignation: 'Example power socket module',
      orderCode: 'EX-ORDER-001',
      articleNumber: 'EX-ARTICLE-001',
    },
    material: {
      name: 'Example compound',
      manufacturer: 'Example Compounds GmbH',
      characteristics: { min: '70', max: '85' },
      totalMassPerUnit: '12.324',
      combustibleMassPerUnit: '1.543',
      massUnit: 'kg',
      testedCombination: 'housing and cover plate',
    },
    requirementsSets: [
      requirementsSet(0, 'R24', 'Compliant: Hazard Level 1', 0),
      requirementsSet(1, 'R10', 'Compliant: Hazard Level 3', 1),
      requirementsSet(2, 'R26', 'something else', null),
      requirementsSet(3, 'R5', 'Compliant: Hazard Level 1', null),
      requirementsSet(4, 'R25', 'Compliant: Hazard Level 1', 2),
    ],
    reports: [
      report(0, [test('EN ISO 4589-2', '33')], 'R24 fulfilled'),
      report(1, manyTests),
      report(2, [test('EN 60695-2-11; T16', '960')]),
    ],
  }
}

/** Requirement sets without tests, each filling one row */
function untestedData (count: number): RailwayFireProtectionData {
  return {
    ...sampleData(),
    requirementsSets: Array.from({ length: count }, (_, index) =>
      requirementsSet(index, `R${String(index).padStart(3, '0')}`, 'Compliant: Hazard Level 1', null)),
    reports: [],
  }
}

/**
 * A requirement set for air filters (R5, product category IN13) at HL3 with its four tests in another order than the
 * template's test slots; `Requirement` names R5 or, as IDTA 02102 allows, only describes the product
 */
function airFilterData (requirement: 'R5 requirement' | 'air filter, HL3'): RailwayFireProtectionData {
  const set = requirementsSet(0, requirement.startsWith('R5') ? 'R5' : 'RequirementsSet__00__', 'Compliant: Hazard Level 3', 0)
  return {
    ...sampleData(),
    requirementsSets: [{ ...set, requirement }],
    reports: [report(0, [
      test('EN 17084; T11.02', '0.5'),
      test('EN ISO 5659-2; T10.03', '120'),
      test('ISO 5660-1; T03.02', '45'),
      test('EN ISO 11925-2; T05', 'pass'),
    ])],
  }
}

/** The part of the template's catalogue that `airFilterData` needs: R5 at HL3, its test slots and its category */
const AIR_FILTER_CATALOGUE: FcilCatalogue = {
  requirementSets: new Map([['R5', new Map([[3, { required: [['T05'], ['T03.02'], ['T10.03'], ['T11.02']], optional: [] }]])]]),
  productCategories: [{ name: 'IN13 - Air filters', requirementSet: 'R5' }],
  testSlots: new Map([['R5', [['T05'], ['T03.02'], ['T10.03'], ['T11.02'], [], []]]]),
}

/** Test slots 1–4 of the template's R5: T05, T03.02, T10.03, T11.02 */
const AIR_FILTER_SLOTS = { AK: 'IN13 - Air filters', AP: 'pass', AV: '45', BB: '120', BH: '0.5' }

/** Remark on the `MaterialCharacteristics` of `sampleData` and `untestedData` */
const CHARACTERISTICS_REMARK = 'Material characteristics (column S), an IDTA 02102 index from 0 to 100, not a thickness: 70 – 85'

/** Columns `fcilRows` fills for a requirement set without tests */
const UNTESTED_COLUMNS = ['N', 'P', 'Q', 'R', 'T', 'U', 'V', 'W', 'X', 'AJ', 'BY', 'CA']

/**
 * A workbook with only the cells of the FCIL template that `fillFcilTemplate` checks and writes: document number
 * and revision on the cover sheet, and as input cells K27 and F36 there, O6 of "FCIL" and its rows 11 to 481
 * in AK and the columns of requirement sets without tests. `fcilCells` replaces or adds cells of "FCIL".
 */
function testTemplate (fcilCells: Record<string, TestCell> = {}, options: { calcChain?: boolean } = {}): Uint8Array {
  const fcil: Record<string, TestCell> = { O6: { fill: 'input' } }
  for (let row = 11; row <= 481; row++) {
    for (const column of ['AK', ...UNTESTED_COLUMNS]) {
      fcil[`${column}${row}`] = { fill: 'input' }
    }
  }
  return testWorkbook({
    'Cover Sheet': {
      M5: { text: 'UNIFE Doc TGFS.06' },
      M6: { text: 'Revision: 06' },
      K27: { fill: 'cover-input' },
      F36: { fill: 'cover-input' },
    },
    'FCIL': { ...fcil, ...fcilCells },
    'Requirements': {},
    'EN45545 classifications': {},
  }, options)
}

/** Text and formula of the cells of a worksheet in the generated file */
function readSheet (files: Record<string, Uint8Array>, path: string) {
  const sheet = new DOMParser().parseFromString(strFromU8(files[path]!), 'application/xml')
  const namespace = sheet.documentElement.namespaceURI
  const cells = new Map([...sheet.getElementsByTagNameNS(namespace, 'c')].map(cell => [cell.getAttribute('r'), cell]))
  return (reference: string) => {
    const cell = cells.get(reference)
    return {
      text: cell?.getElementsByTagNameNS(namespace, cell.getAttribute('t') === 'inlineStr' ? 't' : 'v')[0]?.textContent,
      formula: cell?.getElementsByTagNameNS(namespace, 'f')[0]?.textContent ?? '',
    }
  }
}

describe('xlsxTemplate', () => {
  it('converts column names and numbers', () => {
    expect(columnNumber('A')).toBe(1)
    expect(columnNumber('AN')).toBe(40)
    expect(columnName(40)).toBe('AN')
    expect(columnName(columnNumber('CB'))).toBe('CB')
  })

  it('moves relative references of a formula, but not absolute ones, names or text', () => {
    expect(shiftFormula('IF(V11="",T11*X11,V11*X11)', 2, 0)).toBe('IF(V13="",T13*X13,V13*X13)')
    expect(shiftFormula('IF(HL="HL1",HL1Set,$A$1+A$1+$A1)', 1, 1)).toBe('IF(HL="HL1",HL1Set,$A$1+B$1+$A2)')
    expect(shiftFormula('SUM(B11:B481)&"A1"&\'Sheet A1\'!C3', 1, 0)).toBe('SUM(B12:B482)&"A1"&\'Sheet A1\'!C4')
  })

  it('reads the fill of a cell as RGB, legacy palette or theme colour', () => {
    const xlsx = openXlsx(testWorkbook({ Sheet: { A1: { fill: 'input' }, A2: { fill: 'cover-input' }, A3: { fill: 'theme' }, A4: {} } }))
    const sheet = worksheet(xlsx, 'Sheet')
    expect(['A1', 'A2', 'A3', 'A4', 'A5'].map(reference => cellFill(xlsx, sheet, reference)))
      .toEqual(['rgb:FFFFFF99', 'indexed:43', 'theme:4', '', ''])
  })

  it('leaves out characters that XML 1.0 does not allow, so that the file still parses', () => {
    const xlsx = openXlsx(testWorkbook({ Sheet: { A1: {}, A2: {}, A3: {} } }))
    const sheet = worksheet(xlsx, 'Sheet')
    setCell(sheet, 'A1', 'a\u0001b\u0000c\u000Bd\u001Fe\uFFFEf\uD800g')
    setCell(sheet, 'A2', 'tab\tline\nbreak 😀')
    setCell(sheet, 'A3', '\u0007')
    const written = openXlsx(xlsxBytes(xlsx))
    const texts = sheetTexts(written, worksheet(written, 'Sheet'))
    expect(texts.get('A1')).toBe('abcdefg')
    expect(texts.get('A2')).toBe('tab\tline\nbreak 😀')
    expect(texts.has('A3')).toBe(false)
  })

  it('cuts a text to the character limit of a cell, with an ellipsis and without splitting a surrogate pair', () => {
    expect(cellText('x'.repeat(MAX_CELL_LENGTH))).toBe('x'.repeat(MAX_CELL_LENGTH))
    const cut = cellText('x'.repeat(40_000))
    expect(cut).toHaveLength(MAX_CELL_LENGTH)
    expect(cut.endsWith('x…')).toBe(true)
    // The last kept character would be the first half of 😀
    const emoji = cellText(`${'x'.repeat(MAX_CELL_LENGTH - 2)}😀${'x'.repeat(10)}`)
    expect(emoji).toBe(`${'x'.repeat(MAX_CELL_LENGTH - 2)}…`)
  })

  it('writes out a shared formula into the other cells before overwriting the cell holding its text, in a test workbook', () => {
    const xlsx = openXlsx(testWorkbook({
      Sheet: {
        A1: { formula: '<f t="shared" ref="A1:B3" si="0">C1*$D$1</f>', value: '2' },
        A3: { formula: '<f t="shared" si="0"/>', value: '6' },
        B2: { formula: '<f t="shared" si="0"/>' },
        E1: { formula: '<f t="shared" ref="E1:E2" si="1">C1+1</f>' },
        E2: { formula: '<f t="shared" si="1"/>' },
      },
    }))
    setCell(worksheet(xlsx, 'Sheet'), 'A1', 'Total')
    const files = unzipSync(xlsxBytes(xlsx))
    const sheet = readSheet(files, 'xl/worksheets/sheet1.xml')
    expect(sheet('A1')).toEqual({ text: 'Total', formula: '' })
    expect(sheet('A3').formula).toBe('C3*$D$1')
    expect(sheet('B2').formula).toBe('D2*$D$1')
    // Another shared formula stays shared
    expect(strFromU8(files['xl/worksheets/sheet1.xml']!)).toContain('<c r="E2"><f t="shared" si="1"/></c>')
  })

  it.skipIf(!template)('reads the fill of a cell', () => {
    const xlsx = openXlsx(templateBytes())
    expect(cellFill(xlsx, worksheet(xlsx, 'FCIL'), 'AP11')).toBe('rgb:FFFFFF99')
    expect(cellFill(xlsx, worksheet(xlsx, 'FCIL'), 'AM11')).toBe('rgb:FFE4DFEC')
    expect(cellFill(xlsx, worksheet(xlsx, 'Cover Sheet'), 'K27')).toBe('indexed:43')
  })

  it.skipIf(!template)('writes out a shared formula into the other cells before overwriting the cell holding its text', () => {
    const xlsx = openXlsx(templateBytes())
    // AN14 holds the text of the formula shared down to AN48
    setCell(worksheet(xlsx, 'FCIL'), 'AN14', 'T01')
    const fcil = readSheet(unzipSync(xlsxBytes(xlsx)), 'xl/worksheets/sheet3.xml')
    expect(fcil('AN14')).toEqual({ text: 'T01', formula: '' })
    expect(fcil('AN20').formula).toBe('IF(ISBLANK(AK20),"",VLOOKUP(AM20,IF(HL="HL1",HL1Set,IF(HL="HL2",HL2Set,HL3Set)),2,FALSE))')
  })
})

describe('fcilClassification', () => {
  it('takes the test method the procedure names', () => {
    expect(testMethods('DIN EN ISO 5659-2; T10.03')).toEqual(['T10.03'])
    expect(testMethods('EN ISO 9239-1')).toEqual([])
  })

  it('takes the test methods of the test standard if the procedure names none', () => {
    expect(testMethodsByStandard('DIN EN ISO 5659-2; T10.03')).toEqual(['T10.03'])
    expect(testMethodsByStandard('EN ISO 9239-1')).toEqual(['T04'])
    expect(testMethodsByStandard('EN 17084')).toEqual(['T11.01', 'T11.02', 'T12'])
    expect(testMethodsByStandard('EN 60695-11-10')).toEqual(['T17'])
    expect(testMethodsByStandard('ISO 15659-2')).toEqual([])
  })

  it('matches a test standard to its own test methods only, including NF X70-100 and UL 94', () => {
    expect(testMethodsByStandard('EN 60695-1-40')).toEqual(['T08'])
    expect(testMethodsByStandard('EN IEC 60332-3-24')).toEqual(['T09.02'])
    expect(testMethodsByStandard('EN 50305:2020, 9.1.1')).toEqual(['T09.03', 'T09.04', 'T15'])
    expect(testMethodsByStandard('NF X70-100-2')).toEqual(['T12'])
    expect(testMethodsByStandard('UL 94, 6th edition')).toEqual(['T17'])
    expect(testMethodsByStandard('UL94')).toEqual(['T17'])
  })

  it('puts each test in a slot of its test method, a named method before a test standard', () => {
    const r1 = [['T02'], ['T03.01'], ['T10.01'], ['T10.02'], ['T11.01'], ['T05']]
    const smoke = testMethodsByStandard('EN ISO 5659-2')
    expect(assignTestSlots(r1, [smoke, ['T10.01'], ['T02'], ['T99']])).toEqual([3, 2, 0, null])
    expect(assignTestSlots(r1, [['T02'], ['T02']])).toEqual([0, null])
  })

  it.skipIf(!catalogue)('reads required, conditional and alternative test methods from the template', () => {
    expect(catalogue!.requirementSets.get('R10')?.get(3)).toEqual({ required: [['T04'], ['T10.03'], ['T11.02']], optional: [] })
    // HL1: no MARHE limit ("Marhe: -") and T05 only under a condition
    expect(catalogue!.requirementSets.get('R1')?.get(1)?.optional).toEqual(['T03.01', 'T05'])
    expect(catalogue!.requirementSets.get('Clause 4.2k)')?.get(1)?.required).toEqual([['T02', 'T04']])
    expect(catalogue!.productCategories).toHaveLength(113)
  })

  it.skipIf(!catalogue)('reads the test slots of a requirement set over all hazard levels, T11.02 also for T12', () => {
    // R8 has a single test at HL1
    expect(catalogue!.testSlots.get('R8')).toEqual([['T04'], ['T03.02'], ['T10.03'], ['T11.02'], [], []])
    expect(catalogue!.testSlots.get('R22')).toEqual([['T01'], ['T10.03'], ['T12', 'T11.02'], [], [], []])
    const r22 = productCategoryCandidates(catalogue!, 'R22', 3, [['T01'], ['T10.03'], ['T11.02']])
    expect(r22).not.toEqual([])
    expect(r22).toEqual(productCategoryCandidates(catalogue!, 'R22', 3, [['T01'], ['T10.03'], ['T12']]))
  })

  it.skipIf(!catalogue)('finds the product categories that fit the tests of the IDTA 02102 example', () => {
    const floor = ['EN ISO 9239-1', 'EN ISO 5659-2', 'EN 17084'].map(procedure => testMethodsByStandard(procedure))
    expect(productCategoryCandidates(catalogue!, 'R10', 3, floor)).toEqual([
      'IN1C - Interior horizontal upwards facing surfaces',
      'IN15 - Floor composites',
    ])
    // Without the requirement set of the submodel, R28 fits the same tests
    expect(productCategoryCandidates(catalogue!, '', 3, floor)).toHaveLength(4)
    expect(productCategoryCandidates(catalogue!, 'R26', 2, [['T17']])).toEqual([
      'EL9 - Printed circuit boards (R26) [EN 45545-2:2020]',
      'EL10 - Small electrotechnical products',
    ])
    expect(productCategoryCandidates(catalogue!, 'R25', 1, [['T16']])).toEqual(['EL9 - Printed circuit boards (R25)'])
  })

  it.skipIf(!catalogue)('finds none if a required test is missing, and has no result without a known test', () => {
    expect(productCategoryCandidates(catalogue!, 'R10', 3, [['T04']])).toEqual([])
    expect(productCategoryCandidates(catalogue!, 'R10', 3, [[]])).toBeNull()
  })
})

// Everything but the product categories and the test slots, which come from the template
describe('fcilRows', () => {
  const rows = fcilRows(sampleData(), EMPTY_CATALOGUE)

  it('writes one row per requirement set, ordered by name, and continues after six tests', () => {
    expect(rows.map(row => String(row.CA).split('\n', 1)[0])).toEqual([
      'Requirement set R5',
      'Requirement set R10',
      'Requirement set R10, continued from the row above',
      'Requirement set R24',
      'Requirement set R25',
      'Requirement set R26',
    ])
    expect(rows[1]).toMatchObject({ AP: '0', BT: '5' })
    expect(rows[2]).toMatchObject({ AP: '6', AV: '7' })
    expect(rows[2]!.CA).toContain('Test method 2: EN 8')
    // The template calculates the combustible mass per product (Y) in every row: the continuation row has no masses
    expect(rows[1]).toMatchObject({ T: 12.324, V: 1.543, X: 1 })
    expect(rows[2]).toMatchObject({ N: 'EX-ARTICLE-001', P: 'Example power socket module', Q: 'Example compound' })
    expect(['T', 'U', 'V', 'W', 'X'].filter(column => column in rows[2]!)).toEqual([])
  })

  it('fills in product, material, test and hazard level columns', () => {
    expect(rows[3]).toMatchObject({
      N: 'EX-ARTICLE-001',
      P: 'Example power socket module',
      Q: 'Example compound',
      R: 'Example Compounds GmbH',
      T: 12.324,
      U: 'kg',
      V: 1.543,
      W: 'kg',
      X: 1,
      AJ: 'housing and cover plate',
      AP: '33',
      AQ: 'Fire Lab',
      AR: 'TR-1',
      AS: '17/03/2026',
      BY: 'Compliant: Hazard Level 1',
      CA: [
        'Requirement set R24',
        'Test method 1: EN ISO 4589-2',
        'Product category (column AK): none of the template fits these tests',
        CHARACTERISTICS_REMARK,
        'R24 fulfilled',
      ].join('\n'),
    })
  })

  it('writes the quantity per product (X) only for masses in kg, and otherwise says that it is missing', () => {
    const remark = 'Quantity per product (column X): not in the submodel, whose masses are in kg/m²; fill it in to calculate the combustible mass per product (Y)'
    const r24 = (data: ReturnType<typeof sampleData>) => fcilRows(data, EMPTY_CATALOGUE).find(row => String(row.CA).startsWith('Requirement set R24'))!

    expect(r24(sampleData())).toMatchObject({ X: 1, CA: expect.not.stringContaining('Quantity per product') })

    const perArea = sampleData()
    perArea.material!.massUnit = 'kg/m²'
    expect(r24(perArea)).toMatchObject({ X: '', U: 'kg/m²', CA: expect.stringContaining(remark) })

    const noMass = sampleData()
    noMass.material = { ...noMass.material!, massUnit: '', totalMassPerUnit: '', combustibleMassPerUnit: '' }
    expect(r24(noMass)).toMatchObject({ X: '', CA: expect.not.stringContaining('Quantity per product') })
  })

  it('leaves masses that are no xs:float number empty and lists them under remarks', () => {
    const totalRemark = 'Mass per unit (column T), not an xs:float number: approx. 3'
    const combustibleRemark = 'Combustible mass per unit (column V), not an xs:float number: 1,234'
    const r24 = (data: ReturnType<typeof sampleData>) => fcilRows(data, EMPTY_CATALOGUE).find(row => String(row.CA).startsWith('Requirement set R24'))!

    // As text, Excel would use "1,234" in Y, read by the locale; with V empty, the template counts the total mass
    const comma = sampleData()
    comma.material!.combustibleMassPerUnit = '1,234'
    expect(r24(comma)).toMatchObject({ T: 12.324, U: 'kg', V: '', W: '', X: 1, CA: expect.stringContaining(combustibleRemark) })
    expect(r24(comma).CA).not.toContain('Mass per unit (column T)')

    const total = sampleData()
    total.material!.totalMassPerUnit = 'approx. 3'
    expect(r24(total)).toMatchObject({ T: '', U: '', V: 1.543, W: 'kg', CA: expect.stringContaining(totalRemark) })

    const both = sampleData()
    both.material = { ...both.material!, totalMassPerUnit: 'approx. 3', combustibleMassPerUnit: '1,234' }
    expect(r24(both)).toMatchObject({ T: '', U: '', V: '', W: '' })
    expect(r24(both).CA).toContain(`${totalRemark}\n${combustibleRemark}`)
  })

  it('writes only units of the template list, case ignored', () => {
    const remark = 'Mass unit (columns U and W), not an entry of the template\'s list: g'
    const r24 = (data: ReturnType<typeof sampleData>) => fcilRows(data, EMPTY_CATALOGUE).find(row => String(row.CA).startsWith('Requirement set R24'))!

    const upperCase = sampleData()
    upperCase.material!.massUnit = 'KG'
    expect(r24(upperCase)).toMatchObject({ U: 'kg', W: 'kg', X: 1, CA: expect.not.stringContaining('Mass unit') })

    const grams = sampleData()
    grams.material!.massUnit = 'g'
    expect(r24(grams)).toMatchObject({ U: '', W: '', CA: expect.stringContaining(remark) })
  })

  it('leaves the thickness (S) empty and lists the MaterialCharacteristics index under remarks', () => {
    expect(rows.filter(row => 'S' in row)).toEqual([])
    const data = sampleData()
    data.material!.characteristics = null
    expect(fcilRows(data, EMPTY_CATALOGUE).filter(row => String(row.CA).includes('Material characteristics'))).toEqual([])
  })

  it('keeps a requirement set without tests, with an unknown hazard level under remarks instead of in the list column', () => {
    expect(rows[5]).toMatchObject({
      BY: '',
      CA: `Requirement set R26\nHazard level (column BY), not an IDTA 02102 value: something else\n${CHARACTERISTICS_REMARK}`,
    })
    expect(rows[5]!.AP).toBeUndefined()
  })

  it('says why the product category is missing if no test procedure names a test method or its test standard', () => {
    expect(rows[1]!.AK).toBeUndefined()
    expect(rows[1]!.CA).toContain('Product category (column AK): no test procedure names a test method (e.g. T04) or a test standard of one')
  })

  it('lists the note of a repaired report reference under remarks', () => {
    const data = sampleData()
    const note = '“FCIL” was not found in “RailwayFireProtection”. Entry 3 of “Reports” was used instead, based on the key “2”.'
    data.requirementsSets[4]!.reportLinks = [{ key: 'link', status: 'repaired', reportIndex: 2, url: '', keys: '', note }]
    const r25 = fcilRows(data, EMPTY_CATALOGUE).find(row => String(row.CA).startsWith('Requirement set R25'))
    expect(r25?.CA).toContain(`Report reference repaired: ${note}`)
    expect(r25?.AP).toBe('960')
  })

  it('lists the keys and the note of an unresolved report reference under remarks', () => {
    const data = sampleData()
    const keys = 'Submodel: urn:other › FireProtectionCertificates › Reports › 0'
    const note = 'The reference names submodel “urn:other”, not this one.'
    data.requirementsSets[4]!.reportLinks = [
      { key: 'other', status: 'unresolved', reportIndex: null, url: '', keys, note },
      { key: 'empty', status: 'unresolved', reportIndex: null, url: '', keys: '', note: 'The reference is empty.' },
    ]
    const r25 = fcilRows(data, EMPTY_CATALOGUE).find(row => String(row.CA).startsWith('Requirement set R25'))
    expect(r25?.CA).toContain(`Report reference not resolved: ${keys} (${note})`)
    expect(r25?.CA).toContain('Report reference not resolved: The reference is empty.')
    expect(r25?.AP).toBeUndefined()
  })

  it('derives the file name from the product', () => {
    expect(fcilFileName(sampleData())).toBe('FCIL Example power socket module.xlsx')
  })

  it('writes a hazard level text that only mentions a level to the remarks, not to BY', () => {
    const data = sampleData()
    data.requirementsSets = [{ ...data.requirementsSets[0]!, hazardLevel: parseHazardLevel('Hazard Level 3 not reached') }]
    const [row] = fcilRows(data, EMPTY_CATALOGUE)
    expect(row!.BY).toBe('')
    expect(row!.CA).toContain('Hazard level (column BY), not an IDTA 02102 value: Hazard Level 3 not reached')
  })

  it('writes the tests in the slots of the product category\'s requirement set if Requirement names none', () => {
    const named = fcilRows(airFilterData('R5 requirement'), AIR_FILTER_CATALOGUE)
    const unnamed = fcilRows(airFilterData('air filter, HL3'), AIR_FILTER_CATALOGUE)
    expect(named).toMatchObject([AIR_FILTER_SLOTS])
    expect(unnamed).toMatchObject([AIR_FILTER_SLOTS])
    expect(String(unnamed[0]!.CA).split('\n').slice(0, 5)).toEqual([
      'Requirement set RequirementsSet__00__',
      'Test method 1: EN ISO 11925-2; T05',
      'Test method 2: ISO 5660-1; T03.02',
      'Test method 3: EN ISO 5659-2; T10.03',
      'Test method 4: EN 17084; T11.02',
    ])
  })
})

describe.skipIf(!catalogue)('fcilRows with the template', () => {
  const rows = catalogue ? fcilRows(sampleData(), catalogue) : []

  it('lists the product category candidates under remarks if the test methods leave several', () => {
    expect(rows[3]!.AK).toBeUndefined()
    expect(rows[3]!.CA).toContain('Product category (column AK), candidates by the tests: EL9 - Printed circuit boards (R24); Grouping Rule 2')
  })

  it('fills in only input (yellow) cells of the template', () => {
    const xlsx = openXlsx(templateBytes())
    const fcil = worksheet(xlsx, 'FCIL')
    const columns = new Set(rows.flatMap(row => Object.keys(row)))
    expect([...columns].filter(column => cellFill(xlsx, fcil, `${column}11`) !== 'rgb:FFFFFF99')).toEqual([])
  })

  it('writes in BY only entries of the template\'s list "Hazard Level Met"', () => {
    const xlsx = openXlsx(templateBytes())
    // Data validation of BY11:BY481: the list HazardLevelCompliance, i.e. Classifications!H14:H19
    const classifications = sheetTexts(xlsx, worksheet(xlsx, 'Classifications'))
    const entries = Array.from({ length: 6 }, (_, index) => classifications.get(`H${14 + index}`))
    const labels = HAZARD_LEVEL_ORDER.filter(code => code !== 'unknown').map(code => hazardLevelMeta(code).label)
    expect(entries.toSorted()).toEqual(labels.toSorted())
    expect(rows.map(row => row.BY).filter(value => value !== '' && !entries.includes(String(value)))).toEqual([])
  })

  it('fills in the product category only if the test methods leave exactly one', () => {
    expect(rows[4]).toMatchObject({ AK: 'EL9 - Printed circuit boards (R25)', CA: `Requirement set R25\nTest method 1: EN 60695-2-11; T16\n${CHARACTERISTICS_REMARK}` })
    expect(rows.filter(row => 'AK' in row)).toHaveLength(1)
  })

  it('fills in the product category by the test standard if the procedure names no test method', () => {
    const data = sampleData()
    data.reports[2]!.tests = [test('EN 60695-2-11', '960')]
    const r25 = fcilRows(data, catalogue!).find(row => String(row.CA).startsWith('Requirement set R25'))
    expect(r25).toMatchObject({ AK: 'EL9 - Printed circuit boards (R25)', CA: `Requirement set R25\nTest method 1: EN 60695-2-11\n${CHARACTERISTICS_REMARK}` })
  })

  it('writes each test in the slot of its test method, and tests without one in the next row', () => {
    // The order of the IDTA 02102 example, which tests R22 with T11.02 instead of T12
    const data = sampleData()
    data.requirementsSets = [requirementsSet(0, 'R22', 'Compliant: Hazard Level 3', 0)]
    data.reports = [report(0, [
      test('EN 17084 Verfahren 1; T11.02', '0.5'),
      test('DIN EN ISO 5659-2; T10.03', '120'),
      test('EN 99', 'x'),
      test('EN ISO 4589-2', '35'),
    ])]
    const [r22, continued, ...more] = fcilRows(data, catalogue!)
    expect(more).toEqual([])
    expect(r22).toMatchObject({ AP: '35', AV: '120', BB: '0.5' })
    expect(String(r22!.CA).split('\n').slice(0, 4)).toEqual([
      'Requirement set R22',
      'Test method 1: EN ISO 4589-2',
      'Test method 2: DIN EN ISO 5659-2; T10.03',
      'Test method 3: EN 17084 Verfahren 1; T11.02',
    ])
    expect(continued).toMatchObject({ AP: 'x', CA: 'Requirement set R22, continued from the row above\nTest method 1: EN 99' })
  })

  it('writes the tests in the slots of the product category\'s requirement set if Requirement names none', () => {
    // R5 is one of the requirement sets whose tests leave a single product category even without its name
    expect(fcilRows(airFilterData('air filter, HL3'), catalogue!)).toMatchObject([AIR_FILTER_SLOTS])
    expect(fcilRows(airFilterData('R5 requirement'), catalogue!)).toMatchObject([AIR_FILTER_SLOTS])
  })
})

/** A ZIP file whose only entry declares `size` bytes unpacked in the central directory, whatever it holds */
function zipDeclaring (size: number): Uint8Array {
  // Stored, not deflated: fflate itself rejects deflated entries that declare more than 1032 times their packed size
  const zip = zipSync({ 'xl/workbook.xml': strToU8('<workbook/>') }, { level: 0 })
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength)
  for (let offset = 0; offset + 4 <= zip.length; offset++) {
    if (view.getUint32(offset, true) === 0x02_01_4B_50) {
      // Central directory file header: uncompressed size at offset 24
      view.setUint32(offset + 24, size, true)
    }
  }
  return zip
}

describe('openXlsx', () => {
  it('rejects a file whose entries declare more than the limit, before unpacking them', () => {
    expect(() => openXlsx(zipDeclaring(0x80_00_00_00))).toThrow(XlsxSizeError)
    expect(() => openXlsx(zipDeclaring(0x80_00_00_00))).toThrow('The file unpacks to more than 50 MB.')
    expect(openXlsx(zipDeclaring(11)).files['xl/workbook.xml']).toHaveLength(11)
  })

  it('reports the size limit instead of a wrong file when filling the template', () => {
    expect(() => fillFcilTemplate(zipDeclaring(0x80_00_00_00), sampleData())).toThrow('The file unpacks to more than 50 MB.')
  })
})

describe('fillFcilTemplate with a test workbook', () => {
  it('rejects a file that is not the FCIL template', () => {
    const message = 'The file is not the English UNIFE FCIL template TGFS.06, revision 06.'
    expect(() => fillFcilTemplate(new Uint8Array([1, 2, 3]), sampleData())).toThrow(message)
    expect(() => fillFcilTemplate(zipSync({ 'xl/workbook.xml': new Uint8Array() }), sampleData())).toThrow(message)
    const otherRevision = testWorkbook({ 'Cover Sheet': { M5: { text: 'UNIFE Doc TGFS.06' }, M6: { text: 'Revision: 05' } } })
    expect(() => fillFcilTemplate(otherRevision, sampleData())).toThrow(message)
  })

  it('fills the cover sheet and all rows from 11 to 481, and clears the sample product categories and hazard level', () => {
    const files = unzipSync(fillFcilTemplate(testTemplate({
      O6: { fill: 'input', text: 'HL2' },
      AK11: { fill: 'input', text: 'Sample category' },
    }), untestedData(471)))
    const cover = readSheet(files, 'xl/worksheets/sheet1.xml')
    const fcil = readSheet(files, 'xl/worksheets/sheet2.xml')
    expect(cover('K27').text).toBe('Example power socket module')
    expect(cover('F36').text).toBe('Example Rail Components GmbH')
    expect(fcil('CA11').text).toBe(`Requirement set R000\n${CHARACTERISTICS_REMARK}`)
    expect(fcil('T11').text).toBe('12.324')
    expect(fcil('CA481').text).toBe(`Requirement set R470\n${CHARACTERISTICS_REMARK}`)
    expect(fcil('O6').text).toBeUndefined()
    expect(fcil('AK11').text).toBeUndefined()
  })

  it('fails with a row limit error, not a template error, if the rows do not fit the template', () => {
    const fill = () => fillFcilTemplate(testTemplate(), untestedData(472))
    expect(fill).toThrow(FcilRowLimitError)
    // The download component recognizes the error by its name, as it loads this module only on demand
    expect(fill).toThrow(expect.objectContaining({ name: 'FcilRowLimitError' }))
    expect(fill).toThrow('These requirement sets need 472 rows, but the FCIL template has only 471 (rows 11 to 481).')
  })

  it('writes no cell that is not an input cell (yellow) of the template', () => {
    expect(() => fillFcilTemplate(testTemplate({ CA12: { fill: 'lookup' } }), untestedData(2)))
      .toThrow('Cell CA12 is no input cell of the FCIL template.')
    expect(() => fillFcilTemplate(testTemplate({ AK300: {} }), untestedData(1)))
      .toThrow('Cell AK300 is no input cell of the FCIL template.')
  })

  it('makes Excel recalculate and rebuild the calculation chain', () => {
    const files = unzipSync(fillFcilTemplate(testTemplate({}, { calcChain: true }), untestedData(1)))
    expect(files['xl/calcChain.xml']).toBeUndefined()
    expect(strFromU8(files['xl/workbook.xml']!)).toContain('fullCalcOnLoad="1"')
    expect(strFromU8(files['[Content_Types].xml']!)).not.toContain('calcChain')
    expect(strFromU8(files['xl/_rels/workbook.xml.rels']!)).not.toContain('calcChain')
  })
})

describe.skipIf(!template)('fillFcilTemplate', () => {
  const files = template ? unzipSync(fillFcilTemplate(templateBytes(), sampleData())) : {}
  // Sheet parts of the template: "Cover Sheet" and "FCIL"
  const cover = readSheet(files, 'xl/worksheets/sheet2.xml')
  const fcil = readSheet(files, 'xl/worksheets/sheet3.xml')

  it('fills the cover sheet and the FCIL rows', () => {
    expect(cover('K27').text).toBe('Example power socket module')
    expect(cover('F36').text).toBe('Example Rail Components GmbH')
    expect(fcil('CA11').text).toBe(`Requirement set R5\n${CHARACTERISTICS_REMARK}`)
    expect(fcil('AP14').text).toBe('33')
    expect(fcil('T14').text).toBe('12.324')
    expect(fcil('X14').text).toBe('1')
    expect(fcil('BY14').text).toBe('Compliant: Hazard Level 1')
    expect(fcil('AK15').text).toBe('EL9 - Printed circuit boards (R25)')
  })

  it('removes the sample product categories and the hazard level of the template', () => {
    expect(fcil('AK11').text).toBeUndefined()
    expect(fcil('AK100').text).toBeUndefined()
    expect(fcil('O6').text).toBeUndefined()
  })

  it('leaves the looked-up (grey) columns to the template, without stale results of the sample rows', () => {
    expect(fcil('Y11').formula).toBe('IF(V11="",T11*X11,V11*X11)')
    expect(fcil('AM11').formula).toBe('IF(ISBLANK(AK11),"",VLOOKUP(AK11,EN45545Table,3,FALSE))')
    expect(fcil('AM11').text).toBeUndefined()
    expect(fcil('AN11').text).toBeUndefined()
  })

  it('fills all rows the template prepares, each with six tests', () => {
    const data = sampleData()
    data.reports = [report(0, Array.from({ length: 6 }, (_, index) => test(`EN ${index + 1}`, String(index))))]
    data.requirementsSets = Array.from({ length: 471 }, (_, index) =>
      requirementsSet(index, `R${String(index).padStart(3, '0')}`, 'HL1', 0))
    const full = readSheet(unzipSync(fillFcilTemplate(templateBytes(), data)), 'xl/worksheets/sheet3.xml')
    expect(full('CA481').text).toMatch(/^Requirement set R470\n/)
    expect(full('AP481').text).toBe('0')
    expect(full('BT481').text).toBe('5')
  })
})
