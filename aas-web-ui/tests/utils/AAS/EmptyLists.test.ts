// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest'
import { withoutEmptyLists } from '@/utils/AAS/EmptyLists'

describe('withoutEmptyLists', () => {
  it('leaves out empty lists at every level, and keeps everything else', () => {
    const submodel = {
      modelType: 'Submodel',
      id: 'urn:sm:1',
      description: [],
      submodelElements: [
        { modelType: 'SubmodelElementCollection', idShort: 'Empty', value: [], extensions: [] },
        { modelType: 'Property', idShort: 'Name', value: '', valueType: 'xs:string', qualifiers: [{ type: 'q', valueType: 'xs:string', supplementalSemanticIds: [] }] },
      ],
    }

    expect(withoutEmptyLists(submodel)).toEqual({
      modelType: 'Submodel',
      id: 'urn:sm:1',
      submodelElements: [
        { modelType: 'SubmodelElementCollection', idShort: 'Empty' },
        { modelType: 'Property', idShort: 'Name', value: '', valueType: 'xs:string', qualifiers: [{ type: 'q', valueType: 'xs:string' }] },
      ],
    })
    // A copy: the loaded Submodel stays as it is
    expect(submodel.description).toEqual([])
  })
})
