// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { Key, SubmodelElementLike } from '../../shared/types'
import type {
  FireReport,
  FireTest,
  LabInformation,
  ManufacturerInformation,
  Material,
  RailwayFireProtectionData,
  ReportLink,
  RequirementsSet,
} from '../types'
import {
  child,
  children,
  text as childText,
  keyValues,
  nonEmptyFile,
  textOf,
} from '../../shared/submodelElements'
import { parseHazardLevel } from './hazardLevel'
import { fileName } from './presentation'
import { stripQuotes } from './text'

/** Text of a child without the quotes the IDTA 02102 example puts around several values */
function text (parent: SubmodelElementLike | undefined | null, name: string): string {
  return stripQuotes(childText(parent, name))
}

function parseManufacturer (smc: SubmodelElementLike | undefined): ManufacturerInformation | null {
  if (!smc) {
    return null
  }
  return {
    name: text(smc, 'ManufacturerName'),
    productDesignation: text(smc, 'ManufacturerProductDesignation'),
    orderCode: text(smc, 'OrderCodeOfManufacturer'),
    articleNumber: text(smc, 'ProductArticleNumberOfManufacturer'),
  }
}

function parseMaterial (smc: SubmodelElementLike | undefined): Material | null {
  if (!smc) {
    return null
  }
  const range = child(smc, 'MaterialCharacteristics')
  const min = range?.min === undefined || range?.min === null ? '' : String(range.min)
  const max = range?.max === undefined || range?.max === null ? '' : String(range.max)
  const masses = child(smc, 'Masses')

  return {
    name: text(smc, 'MaterialName'),
    manufacturer: text(smc, 'MaterialManufacturer'),
    characteristics: min || max ? { min, max } : null,
    totalMassPerUnit: text(masses, 'TotalMassPerUnit'),
    combustibleMassPerUnit: text(masses, 'CombustibleMassPerUnit'),
    massUnit: text(masses, 'Unit'),
    testedCombination: text(smc, 'TestedMaterialCombinationDescription'),
  }
}

function parseTest (test: SubmodelElementLike, index: number): FireTest {
  return {
    key: `${index}-${test.idShort ?? ''}`,
    idShort: test.idShort ?? '',
    procedure: text(test, 'TestProcedure'),
    result: text(test, 'TestResult'),
    date: text(test, 'TestDate'),
    comment: text(test, 'TestComment'),
    reportNumber: text(test, 'TestReportNumber'),
  }
}

function parseLab (smc: SubmodelElementLike | undefined): LabInformation | null {
  if (!smc) {
    return null
  }
  const address = child(smc, 'LabAddress') ?? null
  return {
    name: text(smc, 'LabName'),
    accreditation: text(smc, 'LabAccreditation'),
    author: text(smc, 'ReportAuthor'),
    address,
    email: text(child(address, 'Email'), 'EmailAddress'),
    phone: text(child(address, 'Phone'), 'TelephoneNumber'),
    website: text(address, 'AddressOfAdditionalLink'),
  }
}

function parseReport (report: SubmodelElementLike, index: number): FireReport {
  const tests = children(child(report, 'Tests')).map((test, i) => parseTest(test, i))
  const reportNumbers = [...new Set(tests.map(test => test.reportNumber).filter(Boolean))]

  return {
    key: `${index}-${report.idShort ?? ''}`,
    index,
    idShort: report.idShort ?? '',
    reportNumbers,
    file: nonEmptyFile(child(report, 'ReportFile')),
    comment: text(report, 'ReportComment'),
    tests,
    lab: parseLab(child(report, 'LabInformation')),
  }
}

/** Outcome of following the keys of a ModelReference through the submodel */
interface FollowedKeys {
  /** The element the keys lead to, or null if a key could not be followed */
  target: SubmodelElementLike | null
  /** The elements passed on the way, the target included */
  path: SubmodelElementLike[]
  /** The key that could not be followed, otherwise empty */
  failedKey: string
  /** idShort of the element the failed key was looked up in, otherwise empty */
  parentName: string
}

/**
 * Follows the keys of a ModelReference through the submodel. Returns the target element and the elements passed
 * on the way to it, or the key that could not be followed. A `FragmentReference` key after a `File` or `Blob`
 * (AASd-127) names a part of its content, e.g. a page, so that File or Blob is the target.
 */
function followKeys (
  keys: Key[],
  submodel: SubmodelElementLike,
): FollowedKeys {
  let node: SubmodelElementLike | undefined = submodel
  const path: SubmodelElementLike[] = []

  for (const key of keys.slice(1)) {
    if (key.type === 'FragmentReference' && (node?.modelType === 'File' || node?.modelType === 'Blob')) {
      break
    }
    const parentName = node?.idShort ?? ''
    const value = key.value ?? ''
    const elements = children(node)

    node = node?.modelType === 'SubmodelElementList'
      ? (/^\d+$/.test(value) ? elements[Number(value)] : undefined)
      : elements.find(element => element.idShort === value)

    if (!node) {
      return { target: null, path, failedKey: value, parentName }
    }
    path.push(node)
  }

  return { target: node ?? null, path, failedKey: '', parentName: '' }
}

/** A URI scheme other than `file:`, e.g. `https:`; such a target is matched only by its full value */
const NON_FILE_SCHEME = /^(?!file:)[a-z][a-z\d+.-]+:/i

/**
 * Index of the report whose `ReportFile` an external reference points to, -1 if there is none.
 *
 * IDTA 02102 gives `[GlobalReference, file://report.pdf]` as the example of a `ReportReference`. A report matches if
 * its `ReportFile` value equals the target, with or without `file://`, otherwise if it is the only report with the
 * same file name (case ignored). A target with another scheme, e.g. `https:`, is not matched by its file name.
 */
function reportIndexByFile (target: string, reportElements: SubmodelElementLike[]): number {
  const value = target.trim()
  const path = value.replace(/^file:\/\//i, '')
  if (!path) {
    return -1
  }

  const files = reportElements.map(report => nonEmptyFile(child(report, 'ReportFile'))?.value.trim() ?? '')
  const exactIndex = files.findIndex(file => file && (file === value || file === path))
  if (exactIndex !== -1 || NON_FILE_SCHEME.test(value)) {
    return exactIndex
  }

  const name = fileName(path).toLowerCase()
  const matches = files.flatMap((file, i) => file && fileName(file).toLowerCase() === name ? [i] : [])
  return name && matches.length === 1 ? matches[0] : -1
}

/**
 * Target of an external reference: `base` is the value of the last key before a trailing `FragmentReference` key
 * (AASd-124), `url` is `base` with the fragment appended after `#`, e.g. `https://x/r.pdf#page=2`.
 */
function externalTarget (keys: Key[]): { base: string, url: string } {
  const fragmentKey = keys.at(-1)?.type === 'FragmentReference' ? keys.at(-1) : undefined
  const base = (fragmentKey ? keys.at(-2) : keys.at(-1))?.value ?? ''
  const fragment = (fragmentKey?.value ?? '').trim().replace(/^#/, '')
  return { base, url: fragment ? `${base}#${fragment}` : base }
}

/**
 * Resolves one `ReportReference` to an entry of the `Reports` list.
 *
 * The exact key path is tried first. If it is broken (the IDTA 02102 v1.0 example uses `FCIL` instead of
 * `FireProtectionCertificates`), the key after `Reports` (otherwise the last key) is used: an index into `Reports`
 * or the idShort of a report.
 * A reference to an element inside a report, e.g. its `ReportFile`, resolves to that report.
 * A reference to another submodel stays unresolved, even if this submodel has an element at the same key path.
 * An external reference resolves to the report whose `ReportFile` it names (see `reportIndexByFile`), otherwise it
 * stays an `external` link.
 */
export function resolveReportLink (
  reference: SubmodelElementLike,
  submodel: SubmodelElementLike,
  reportElements: SubmodelElementLike[],
  index: number,
): ReportLink {
  const key = `${index}-${reference?.idShort ?? ''}`
  const keys: Key[] = Array.isArray(reference?.value?.keys) ? reference.value.keys : []
  const link: ReportLink = {
    key,
    status: 'unresolved',
    reportIndex: null,
    url: '',
    keys: keyValues(reference?.value).join(' › '),
    note: '',
  }

  if (keys.length === 0) {
    return { ...link, note: 'The reference is empty.' }
  }

  if (reference.value.type === 'ExternalReference' || keys[0].type === 'GlobalReference') {
    const { base, url } = externalTarget(keys)
    const fileIndex = reportIndexByFile(base, reportElements)
    return fileIndex === -1
      ? { ...link, status: 'external', url }
      : { ...link, status: 'resolved', reportIndex: fileIndex, url }
  }

  if (keys[0].type !== 'Submodel') {
    return { ...link, note: `The reference does not start with a Submodel key (${keys[0].type ?? 'no type'}).` }
  }

  if (submodel.id && keys[0].value !== submodel.id) {
    return { ...link, note: `The reference names submodel “${keys[0].value ?? ''}”, not this one.` }
  }

  const { target, path, failedKey, parentName } = followKeys(keys, submodel)
  // The report itself or the report that contains the target
  const reportElement = target ? path.findLast(element => reportElements.includes(element)) : undefined
  const exactIndex = reportElement ? reportElements.indexOf(reportElement) : -1

  if (exactIndex !== -1) {
    return { ...link, status: 'resolved', reportIndex: exactIndex }
  }

  // A valid key path to another element is not repaired: its last key could name a report only by chance
  if (target) {
    return { ...link, note: 'The reference does not point to a report.' }
  }

  const reason = `“${failedKey}” was not found in “${parentName}”.`

  // The key after `Reports` names the report (later keys may name an element inside it), otherwise the last key
  const reportsKey = keys.findIndex(k => /^Reports$/i.test(k.value ?? ''))
  const repairKey = keys[reportsKey === -1 ? keys.length - 1 : reportsKey + 1]?.value ?? keys.at(-1)?.value ?? ''
  let repairedIndex = /^\d+$/.test(repairKey) && Number(repairKey) < reportElements.length ? Number(repairKey) : -1
  if (repairedIndex === -1) {
    repairedIndex = reportElements.findIndex(report => report.idShort && report.idShort === repairKey)
  }

  if (repairedIndex !== -1) {
    return {
      ...link,
      status: 'repaired',
      reportIndex: repairedIndex,
      note: `${reason} Entry ${repairedIndex + 1} of “Reports” was used instead, based on the key “${repairKey}”.`,
    }
  }

  return { ...link, note: reason }
}

const REQUIREMENT_SET_CODE = /\bR\d+\b/

/** The requirement set code at the start of or inside a `Requirement` value, e.g. "R22"; '' if there is none */
export function requirementSetCode (requirement: string): string {
  return requirement.match(REQUIREMENT_SET_CODE)?.[0] ?? ''
}

function parseRequirementsSet (
  set: SubmodelElementLike,
  index: number,
  submodel: SubmodelElementLike,
  reportElements: SubmodelElementLike[],
): RequirementsSet {
  const hazardLevelElement = child(set, 'HazardLevel')
  const references = children(child(set, 'ReportReferences'))
  const requirement = text(set, 'Requirement')
  const idShort = set.idShort ?? ''

  return {
    key: `${index}-${idShort}`,
    index,
    idShort,
    name: requirementSetCode(requirement) || idShort || `Set ${index + 1}`,
    requirement,
    hazardLevel: parseHazardLevel(textOf(hazardLevelElement), keyValues(hazardLevelElement?.valueId)),
    reportLinks: references.map((reference, i) => resolveReportLink(reference, submodel, reportElements, i)),
  }
}

/** Data of a submodel without any content, e.g. while none is selected */
export function emptyRailwayFireProtectionData (): RailwayFireProtectionData {
  return { manufacturer: null, material: null, requirementsSets: [], reports: [] }
}

/** Parses a RailwayFireProtection (IDTA 02102 v1.0) submodel as returned by `setData` */
export function parseRailwayFireProtection (submodel: SubmodelElementLike | undefined | null): RailwayFireProtectionData {
  if (!submodel) {
    return emptyRailwayFireProtectionData()
  }

  const certificates = child(submodel, 'FireProtectionCertificates')
  const reportElements = children(child(certificates, 'Reports'))

  return {
    manufacturer: parseManufacturer(child(submodel, 'ManufacturerInformation')),
    material: parseMaterial(child(submodel, 'Material')),
    requirementsSets: children(child(certificates, 'RequirementsSets'))
      .map((set, i) => parseRequirementsSet(set, i, submodel, reportElements)),
    reports: reportElements.map((report, i) => parseReport(report, i)),
  }
}
