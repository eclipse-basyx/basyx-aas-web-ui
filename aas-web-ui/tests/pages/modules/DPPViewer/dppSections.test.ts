// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest'
import {
  getDppMetadataFields,
  getDppNodes,
  getDppSections,
  getDppStatusColor,
  getSectionLabel,
} from '@/pages/modules/DPPViewer/dppSections'

const nameplateId = 'https://admin-shell.io/idta/nameplate/3/0/Nameplate'
const pcfId = 'https://admin-shell.io/idta/CarbonFootprint/CarbonFootprint/1/0'

const dpp = {
  'digitalProductPassportId': 'https://example.com/shells/1',
  'uniqueProductIdentifier': 'https://example.com/product/1',
  'granularity': 'Model',
  'dppSchemaVersion': 'prEN 18223',
  'dppStatus': 'in Preparation',
  'lastUpdate': '2026-06-10',
  'economicOperatorId': 'https://example.com',
  'facilityId': '',
  'contentSpecificationIds': [pcfId, nameplateId],
  [nameplateId]: { ManufacturerName: [{ language: 'de', value: 'Beispiel GmbH' }] },
  [pcfId]: { ProductCarbonFootprints: [{ PcfCO2eq: 6.58 }] },
  'urn:example:extra': { Note: 'unlisted' },
}

describe('dppSections', () => {
  it('makes a tab of every field the DPP Metadata does not specify, listed sections first', () => {
    expect(getDppSections(dpp).map(section => [section.id, section.label])).toEqual([
      [pcfId, 'Carbon Footprint'],
      [nameplateId, 'Nameplate'],
      ['urn:example:extra', 'Extra'],
    ])
  })

  it('names a section after its submodel template, else after its ID', () => {
    const [pcf, , extra] = getDppSections(dpp)

    expect([pcf!.title, pcf!.version]).toEqual(['Carbon Footprint', '1.0'])
    expect([extra!.title, extra!.version]).toEqual(['Extra', undefined])
  })

  it('shows the DPP Metadata fields that have a value', () => {
    const fields = getDppMetadataFields(dpp)

    expect(fields.map(field => field.label)).toEqual([
      'DPP ID', 'Unique Product Identifier', 'Status', 'Schema Version', 'Last Update',
      'Economic Operator ID',
    ])
    expect(fields[0]!.value).toBe('https://example.com/shells/1')
  })

  it('labels a section by the last segment of its ID that is no version', () => {
    expect(getSectionLabel('https://admin-shell.io/idta/HandoverDocumentation/1/2')).toBe('Handover Documentation')
    expect(getSectionLabel('urn:example:product_data:1')).toBe('Product data')
  })

  it('groups objects and lists of objects', () => {
    const nodes = getDppNodes({
      ManufacturerName: [{ language: 'en', value: 'Example Ltd' }, { language: 'de', value: 'Beispiel GmbH' }],
      AddressInformation: { Phone: { TelephoneNumber: [{ language: 'de', value: '+49 1' }] } },
      Markings: [{ MarkingName: 'CE' }, { MarkingName: 'UKCA' }],
      LifeCyclePhases: ['A1-A3', 'B1'],
      ProductCarbonFootprints: [{ PcfCO2eq: 6.58 }],
      YearOfConstruction: '',
      Empty: {},
    }, 'de')

    expect(nodes).toEqual([
      { label: 'Manufacturer Name', text: 'Beispiel GmbH' },
      {
        label: 'Address Information',
        children: [{ label: 'Phone', children: [{ label: 'Telephone Number', text: '+49 1' }] }],
      },
      {
        label: 'Markings',
        children: [
          { label: '1', children: [{ label: 'Marking Name', text: 'CE' }] },
          { label: '2', children: [{ label: 'Marking Name', text: 'UKCA' }] },
        ],
      },
      { label: 'Life Cycle Phases', text: 'A1-A3, B1' },
      { label: 'Product Carbon Footprints', children: [{ label: 'Pcf CO2eq', text: '6.58' }] },
      { label: 'Year Of Construction', text: '' },
      { label: 'Empty', text: '' },
    ])
  })

  it('shows files with web URLs only', () => {
    expect(getDppNodes({
      Logo: { contentType: 'image/png', url: 'https://example.com/logo.png' },
      Bad: { contentType: 'text/html', url: 'javascript:alert(1)' },
    })).toEqual([
      { label: 'Logo', file: { contentType: 'image/png', url: 'https://example.com/logo.png' } },
      { label: 'Bad', children: [{ label: 'Content Type', text: 'text/html' }, { label: 'Url', text: 'javascript:alert(1)' }] },
    ])
  })

  it('colours the DPP status, ignoring case', () => {
    expect(['Active', 'active', 'Inactive', 'archived', 'Invalid', 'in Preparation'].map(status => getDppStatusColor(status)))
      .toEqual(['success', 'success', 'grey', 'grey', 'primary', 'primary'])
  })
})
