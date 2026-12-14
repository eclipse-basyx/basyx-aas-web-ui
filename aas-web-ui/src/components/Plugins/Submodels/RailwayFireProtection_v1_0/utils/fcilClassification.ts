// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { columnName, columnNumber, sheetTexts, worksheet, type XlsxPackage } from './xlsxTemplate'

/**
 * Product category of an FCIL row (column AK), derived from the tests of a requirement set:
 * test procedure → test method (e.g. T04), named in the procedure or by its test standard →
 * requirement sets whose methods the tests cover → the product categories the template assigns to those
 * requirement sets. The template's test slots of a requirement set decide where each test is written.
 *
 * The requirement sets, test slots and product categories are read from the template (sheet "Requirements" and
 * the sheet of product categories); only the test standard of each test method is not part of it.
 */

/** Test methods of a requirement set at one hazard level */
export interface MethodRequirements {
  /** Each entry is met by a test of one of its methods, e.g. ["T02", "T04"] for "T02/T04" */
  required: string[][]
  /** Methods that apply only under a condition, or without a limit at this hazard level */
  optional: string[]
}

/** Entry of the product category list (column AK) */
export interface ProductCategory {
  name: string
  /** Requirement set the template assigns to the category, e.g. "R1" */
  requirementSet: string
}

export interface FcilCatalogue {
  /** Requirement set → hazard level (1–3) → test methods */
  requirementSets: Map<string, Map<number, MethodRequirements>>
  /** Entries of the product category list (column AK), with their requirement set */
  productCategories: ProductCategory[]
  /**
   * Requirement set → test methods of the template's six test slots (T1–T6), over all hazard levels;
   * an empty entry is a slot without a test
   */
  testSlots: Map<string, string[][]>
}

/** Test standards of the test methods, by standard number; editions are not matched. The template does not contain them. */
const TEST_METHOD_STANDARDS: Array<[standardNumber: string, methods: string[]]> = [
  ['4589-2', ['T01']],
  ['5658-2', ['T02']],
  ['5660-1', ['T03.01', 'T03.02']],
  ['9239-1', ['T04']],
  ['11925-2', ['T05']],
  ['16989', ['T06.01', 'T06.02', 'T06.03']],
  ['12952-2', ['T07']],
  ['60695-1-40', ['T08']],
  // The Cleveland open cup method that T08 uses
  ['2592', ['T08']],
  ['60332-1-2', ['T09.01']],
  ['60332-3-24', ['T09.02']],
  ['50305', ['T09.03', 'T09.04', 'T15']],
  ['5659-2', ['T10.01', 'T10.02', 'T10.03', 'T10.04']],
  ['17084', ['T11.01', 'T11.02', 'T12']],
  // T12 in older test reports
  ['X70-100', ['T12']],
  ['61034-2', ['T13']],
  ['13501-1', ['T14']],
  ['60695-2-11', ['T16']],
  ['60695-11-10', ['T17']],
  ['UL ?94', ['T17']],
]

/**
 * The template's requirement in the T12 slot of R22 and R23 accepts CITG or CITnlp, but its test reference names
 * T12 (CITnlp) only. T11.02 is the CITG test the template pairs with T10.03 elsewhere, e.g. in R10; the IDTA 02102
 * example tests R22 with it.
 */
const ALTERNATIVE_METHODS: Record<string, string[]> = { T12: ['T11.02'] }

const METHOD_CODE = /\bT\d{2}(?:\.\d{2})?\b/g
const TEST_SLOTS = 6
/** A requirement without a limit, e.g. "CITG: -", "TSP ≤ -" or "Transmis.\n-" */
const NO_LIMIT = /(?:^|[:≤\n])\s*-\s*(?:$|\n)/

/** Test methods a test procedure names, e.g. ["T10.03"] for "DIN EN ISO 5659-2; T10.03" */
export function testMethods (procedure: string): string[] {
  return [...new Set(procedure.match(METHOD_CODE))]
}

/** Test methods a test procedure can stand for: the ones it names, otherwise all methods of its test standard */
export function testMethodsByStandard (procedure: string): string[] {
  const named = testMethods(procedure)
  if (named.length > 0) {
    return named
  }
  return [...new Set(TEST_METHOD_STANDARDS
    .filter(([standardNumber]) => new RegExp(String.raw`(?<![\w-])${standardNumber}(?!\d)`, 'i').test(procedure))
    .flatMap(([, methods]) => methods))]
}

/** Requirement sets, test slots and product categories of the FCIL template */
export function readFcilCatalogue (xlsx: XlsxPackage): FcilCatalogue {
  const requirements = sheetTexts(xlsx, worksheet(xlsx, 'Requirements'))
  const requirementSets = new Map<string, Map<number, MethodRequirements>>()
  const testSlots = new Map<string, string[][]>()
  let level = 0
  for (let row = 1; row <= lastRow(requirements); row++) {
    const name = requirements.get(`A${row}`)?.trim() ?? ''
    const heading = /^HL([1-3])$/.exec(name)
    if (heading) {
      level = Number(heading[1])
      continue
    }
    if (level === 0 || name === '' || name === '_') {
      continue
    }
    // Pairs of columns: test reference (B, D, … L) and requirement (C, E, … M)
    const methods: MethodRequirements = { required: [], optional: [] }
    // A slot keeps its methods over the hazard levels; at a lower level it may have none
    const slots = testSlots.get(name) ?? Array.from({ length: TEST_SLOTS }, (): string[] => [])
    testSlots.set(name, slots)
    for (let column = columnNumber('B'); column <= columnNumber('L'); column += 2) {
      const reference = requirements.get(`${columnName(column)}${row}`) ?? ''
      const requirement = requirements.get(`${columnName(column + 1)}${row}`) ?? ''
      const codes = [...new Set((reference.match(METHOD_CODE) ?? []).flatMap(code => [code, ...(ALTERNATIVE_METHODS[code] ?? [])]))]
      if (codes.length === 0) {
        continue
      }
      const slot = (column - columnNumber('B')) / 2
      if (slots[slot]!.length === 0) {
        slots[slot] = codes
      }
      // References in parentheses, e.g. "(T11.01)", apply only under a condition
      if (reference.trim().startsWith('(') || NO_LIMIT.test(requirement)) {
        methods.optional.push(...codes)
      } else {
        methods.required.push(codes)
      }
    }
    const byLevel = requirementSets.get(name) ?? new Map<number, MethodRequirements>()
    byLevel.set(level, methods)
    requirementSets.set(name, byLevel)
  }

  const classifications = sheetTexts(xlsx, worksheet(xlsx, 'EN45545 classifications'))
  const productCategories: FcilCatalogue['productCategories'] = []
  for (let row = 2; row <= lastRow(classifications); row++) {
    // Column A marks the categories offered in the list; the names are kept verbatim for the template's lookup
    const name = classifications.get(`B${row}`) ?? ''
    if (classifications.get(`A${row}`)?.trim() && name.trim()) {
      productCategories.push({ name, requirementSet: classifications.get(`D${row}`)?.trim() ?? '' })
    }
  }

  return { requirementSets, productCategories, testSlots }
}

/**
 * Test slot (0–5) of each test, given by the test methods it can stand for: a slot whose methods include one of
 * them, each slot taken once. Tests with fewer fitting slots choose first; `null` if no slot is left for a test.
 */
export function assignTestSlots (slots: string[][], testsMethods: string[][]): Array<number | null> {
  const fitting = testsMethods.map(methods =>
    slots.flatMap((codes, slot) => codes.some(code => methods.includes(code)) ? [slot] : []))
  const order = testsMethods.map((_, index) => index).toSorted((a, b) => fitting[a]!.length - fitting[b]!.length)
  const taken = new Set<number>()
  const assigned: Array<number | null> = testsMethods.map(() => null)
  for (const index of order) {
    const slot = fitting[index]!.find(candidate => !taken.has(candidate))
    if (slot !== undefined) {
      taken.add(slot)
      assigned[index] = slot
    }
  }
  return assigned
}

/** Names of the product categories that fit the tests, see `fittingProductCategories` */
export function productCategoryCandidates (
  catalogue: FcilCatalogue,
  requirementSet: string,
  hazardLevel: number,
  testsMethods: string[][],
): string[] | null {
  return fittingProductCategories(catalogue, requirementSet, hazardLevel, testsMethods)?.map(category => category.name) ?? null
}

/**
 * Product categories that fit the tests, each given by the test methods it can stand for
 * (`testMethods` or `testMethodsByStandard`): their requirement set requires no method without a test,
 * and each test belongs to it. Tests without a method are left out; `null` if no test is left.
 * The requirement set named in the submodel narrows the result if the template knows it.
 */
export function fittingProductCategories (
  catalogue: FcilCatalogue,
  requirementSet: string,
  hazardLevel: number,
  testsMethods: string[][],
): ProductCategory[] | null {
  const tests = testsMethods.filter(methods => methods.length > 0)
  if (tests.length === 0) {
    return null
  }
  const levels = hazardLevel >= 1 && hazardLevel <= 3 ? [hazardLevel] : [1, 2, 3]

  const fitting = [...catalogue.requirementSets]
    .filter(([, byLevel]) => levels.some(level => {
      const methods = byLevel.get(level)
      if (!methods || methods.required.length === 0) {
        return false
      }
      const known = new Set([...methods.required.flat(), ...methods.optional])
      return methods.required.every(group => tests.some(test => test.some(method => group.includes(method))))
        && tests.every(test => test.some(method => known.has(method)))
    }))
    .map(([name]) => name)
  const sets = catalogue.requirementSets.has(requirementSet)
    ? fitting.filter(name => name === requirementSet)
    : fitting

  return catalogue.productCategories.filter(category => sets.includes(category.requirementSet))
}

function lastRow (texts: Map<string, string>): number {
  return Math.max(0, ...[...texts.keys()].map(reference => Number(reference.replace(/^[A-Z]+/, ''))))
}
