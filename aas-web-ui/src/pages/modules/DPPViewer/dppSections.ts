// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { getSmtBySemanticId } from '@/utils/AAS/SubmodelTemplateUtils'
import { capitalizeFirstLetter } from '@/utils/StringUtils'

/** A content section of a DPP: the data of one content specification, named after its submodel template where known */
export type DppSection = { id: string, label: string, title: string, version?: string, content: unknown }

/** One entry of a section table: a text value, a file or a collapsible group of further entries */
export type DppNode = { label: string, text?: string, file?: { url: string, contentType: string }, children?: DppNode[] }

// The fields the DPP Metadata specifies, with their labels, but granularity (shown as a chip); every other top-level
// field is a content section
const METADATA_FIELDS: Array<[string, string]> = [
  ['digitalProductPassportId', 'DPP ID'],
  ['uniqueProductIdentifier', 'Unique Product Identifier'],
  ['dppStatus', 'Status'],
  ['dppSchemaVersion', 'Schema Version'],
  ['lastUpdate', 'Last Update'],
  ['economicOperatorId', 'Economic Operator ID'],
  ['facilityId', 'Facility ID'],
]
const NON_SECTION_FIELDS = new Set([
  ...METADATA_FIELDS.map(([field]) => field),
  'granularity',
  'contentSpecificationIds',
  'elements',
])

function isRecord (value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Splits a camel case or snake case name into words, e.g. `CarbonFootprint` into `Carbon Footprint` */
export function toWords (name: string): string {
  return capitalizeFirstLetter(name.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').trim())
}

/** The label of a content specification ID no submodel template knows: its last segment that is no version number */
export function getSectionLabel (id: string): string {
  const name = id.split(/[/#:]/).findLast(segment => segment !== '' && !/^\d+$/.test(segment))
  return name ? toWords(name) : id
}

/** The DPP Metadata fields of a DPP that have a value, in display order */
export function getDppMetadataFields (dpp: Record<string, unknown>): Array<{ field: string, label: string, value: string }> {
  return METADATA_FIELDS
    .filter(([field]) => typeof dpp[field] === 'string' && (dpp[field] as string).trim() !== '')
    .map(([field, label]) => ({ field, label, value: dpp[field] as string }))
}

/**
 * The chip colour of a DPP status. EN 18223 lists no values, only examples such as Active, Inactive, Archived and
 * Invalid; spelling varies, so case is ignored.
 */
export function getDppStatusColor (status: string): string {
  switch (status.trim().toLowerCase()) {
    case 'active': {
      return 'success'
    }
    case 'inactive':
    case 'archived': {
      return 'grey'
    }
    default: {
      return 'primary'
    }
  }
}

/**
 * The content sections of a DPP: every top-level field the DPP Metadata does not specify.
 * Sections listed in contentSpecificationIds come first, in that order.
 */
export function getDppSections (dpp: Record<string, unknown>): DppSection[] {
  const listedIds = Array.isArray(dpp.contentSpecificationIds)
    ? dpp.contentSpecificationIds.filter((id): id is string => typeof id === 'string' && Object.hasOwn(dpp, id))
    : []
  const otherIds = Object.keys(dpp).filter(key => !NON_SECTION_FIELDS.has(key) && !listedIds.includes(key))
  return [...new Set([...listedIds, ...otherIds])].map(id => {
    const smt = getSmtBySemanticId(id)
    const label = smt ? toWords(smt.idShort) : getSectionLabel(id)
    return { id, label, title: smt?.name ?? label, version: smt?.version, content: dpp[id] }
  })
}

function isFile (value: unknown): value is { url: string, contentType: string } {
  // Only web URLs, so a DPP cannot inject javascript: or similar links
  return isRecord(value) && typeof value.contentType === 'string'
    && typeof value.url === 'string' && /^https?:\/\//i.test(value.url)
}

function isLangStrings (value: unknown): value is Array<{ language: string, value: string }> {
  return Array.isArray(value) && value.length > 0
    && value.every(item => isRecord(item) && typeof item.language === 'string' && typeof item.value === 'string')
}

function pickLanguage (langStrings: Array<{ language: string, value: string }>, language: string): string {
  const filled = langStrings.filter(langString => langString.value.trim() !== '')
  const matches = (code: string) => filled.find(langString => langString.language.toLowerCase().startsWith(code))
  return (matches(language.toLowerCase()) ?? matches('en') ?? filled[0])?.value ?? ''
}

function toNode (label: string, value: unknown, language: string): DppNode {
  if (isFile(value)) {
    return { label, file: { url: value.url, contentType: value.contentType } }
  }
  if (isLangStrings(value)) {
    return { label, text: pickLanguage(value, language) }
  }
  if (Array.isArray(value)) {
    if (value.every(item => typeof item !== 'object' || item === null)) {
      return { label, text: value.filter(item => item !== null).join(', ') }
    }
    // A single item needs no group of its own; more items get one group each, numbered
    return value.length === 1
      ? toNode(label, value[0], language)
      : { label, children: value.map((item, index) => toNode(String(index + 1), item, language)) }
  }
  if (isRecord(value) && Object.keys(value).length > 0) {
    return { label, children: Object.entries(value).map(([key, child]) => toNode(toWords(key), child, language)) }
  }
  return { label, text: value === null || value === undefined || isRecord(value) ? '' : String(value) }
}

/**
 * Turns the compressed content of a section into table entries: objects and lists of objects become groups.
 * Multi-language values show the text in the given language, else in English, else the first one.
 */
export function getDppNodes (content: unknown, language = 'en'): DppNode[] {
  const node = toNode('', content, language)
  return node.children ?? [node]
}
