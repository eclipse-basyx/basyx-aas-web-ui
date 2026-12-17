// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { useOperationResultStore } from '@/store/OperationResultStore'
import { decorateResolvedOperationNode } from '@/utils/AAS/OperationTreeUtils'

const infrastructureId = ref('one')
const selectedInfrastructure = ref<any>({ id: 'one', isAuthenticated: true, auth: { securityType: 'Basic Authentication', basicAuth: { username: 'alice', password: 'secret' } } })
vi.mock('@/store/InfrastructureStore', () => ({
  useInfrastructureStore: () => ({
    get getSelectedInfrastructureId () {
      return infrastructureId.value
    },
    get getSelectedInfrastructure () {
      return selectedInfrastructure.value
    },
  }),
}))

const records = { modelType: 'SubmodelElementCollection', idShort: 'Records', value: [] }
const definition = {
  modelType: 'Operation', idShort: 'ReadRecords',
  inputVariables: [{ value: { modelType: 'Property', idShort: 'StartTime', valueType: 'xs:dateTime', value: '2026-11-24T09:00:00Z' } }],
  outputVariables: [{ value: records }],
  inoutputVariables: [{ value: { modelType: 'Property', idShort: 'Count', valueType: 'xs:int', value: '0' } }],
}
const result = {
  outputArguments: [{ value: { ...records, value: [{ modelType: 'Property', idShort: 'Temperature', valueType: 'xs:double', value: '20.5' }] } }],
  inoutputArguments: [{ value: { modelType: 'Property', idShort: 'Count', valueType: 'xs:int', value: '1' } }],
}

describe('OperationResultStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    infrastructureId.value = 'one'
    selectedInfrastructure.value = { id: 'one', isAuthenticated: true, auth: { securityType: 'Basic Authentication', basicAuth: { username: 'alice', password: 'secret' } } }
  })

  it('resolves returned output/inoutput values without replacing the saved nodes', () => {
    const store = useOperationResultStore()
    store.remember('/op', definition, result)
    const node = decorateResolvedOperationNode(records, '/op', ['outputVariables', 0, 'value'])
    expect(store.forNode(node.persistence, node)?.element.value).toEqual(result.outputArguments[0].value.value)
    expect(node.value).toEqual([])
    const count = decorateResolvedOperationNode(definition.inoutputVariables[0].value, '/op', ['inoutputVariables', 0, 'value'])
    expect(store.forNode(count.persistence, count)?.element.value).toBe('1')
    const input = decorateResolvedOperationNode(definition.inputVariables[0].value, '/op', ['inputVariables', 0, 'value'])
    expect(store.forNode(input.persistence, input)).toBeUndefined()
  })

  it('restores the owning operation after navigation but not a modified definition', () => {
    const store = useOperationResultStore()
    store.remember('/op', definition, result)
    expect(store.forOperation('/op', definition)?.result.outputArguments).toEqual(result.outputArguments)
    expect(store.forOperation('/other', definition)).toBeUndefined()
    expect(store.forOperation('/op', { ...definition, idShort: 'Changed' })).toBeUndefined()
    const changed = decorateResolvedOperationNode({ ...records, value: [{ modelType: 'Property', idShort: 'New' }] }, '/op', ['outputVariables', 0, 'value'])
    expect(store.forNode(changed.persistence, changed)).toBeUndefined()
  })

  it('matches returned variables by name instead of response order', () => {
    const store = useOperationResultStore()
    store.remember('/op', definition, { outputArguments: [{ value: { modelType: 'Property', idShort: 'Other', value: 'wrong' } }, ...result.outputArguments] })
    const node = decorateResolvedOperationNode(records, '/op', ['outputVariables', 0, 'value'])
    expect(store.forNode(node.persistence, node)?.element.idShort).toBe('Records')
  })

  it('hides output results when the owning Operation changed while the output is unchanged', () => {
    const store = useOperationResultStore()
    store.remember('/op', definition, result)
    const changedOwner = { ...definition, inputVariables: [{ value: { ...definition.inputVariables[0].value, idShort: 'Start' } }] }
    const current = decorateResolvedOperationNode(records, '/op', ['outputVariables', 0, 'value'], definition)
    const stale = decorateResolvedOperationNode(records, '/op', ['outputVariables', 0, 'value'], changedOwner)
    expect(store.forNode(current.persistence, current)).toBeDefined()
    expect(store.forOperation('/op', changedOwner)).toBeUndefined()
    expect(store.forNode(stale.persistence, stale)).toBeUndefined()
  })

  it('matches nested collection children by unique name, not their returned position', () => {
    const store = useOperationResultStore()
    const temperature = { modelType: 'Property', idShort: 'Temperature', value: '0' }
    const humidity = { modelType: 'Property', idShort: 'Humidity', value: '0' }
    const owner = { ...definition, outputVariables: [{ value: { ...records, value: [temperature, humidity] } }] }
    const node = decorateResolvedOperationNode(temperature, '/op', ['outputVariables', 0, 'value', 'value', 0])
    store.remember('/op', owner, { outputArguments: [{ value: { ...records, value: [{ ...humidity, value: '48' }, { ...temperature, value: '20' }] } }] })
    expect(store.forNode(node.persistence, node)?.element.value).toBe('20')
    store.remember('/op', owner, { outputArguments: [{ value: { ...records, value: [humidity] } }] })
    expect(store.forNode(node.persistence, node)).toBeUndefined()
    store.remember('/op', owner, { outputArguments: [{ value: { ...records, value: [temperature, temperature] } }] })
    expect(store.forNode(node.persistence, node)).toBeUndefined()
  })

  it('replaces results with empty outputs and clears results on infrastructure changes or reload', () => {
    const store = useOperationResultStore()
    const node = decorateResolvedOperationNode(records, '/op', ['outputVariables', 0, 'value'])
    store.remember('/op', definition, result)
    store.remember('/op', definition, { outputArguments: [{ value: records }] })
    expect(store.forNode(node.persistence, node)?.element.value).toEqual([])
    store.forget('/op')
    expect(store.forNode(node.persistence, node)).toBeUndefined()
    store.remember('/op', definition, result)
    infrastructureId.value = 'two'
    expect(store.forNode(node.persistence, node)).toBeUndefined()
    store.remember('/op', definition, result)
    setActivePinia(createPinia())
    expect(useOperationResultStore().forNode(node.persistence, node)).toBeUndefined()
  })

  it('invalidates snapshots on logout and in-place account change while keeping the same infrastructure ID', () => {
    const store = useOperationResultStore()
    const node = decorateResolvedOperationNode(records, '/op', ['outputVariables', 0, 'value'], definition)
    store.remember('/op', definition, result)
    expect(store.forOperation('/op', definition)).toBeDefined()
    expect(store.forNode(node.persistence, node)).toBeDefined()

    // In-place account change with the same infrastructure ID.
    selectedInfrastructure.value = {
      id: 'one',
      isAuthenticated: true,
      auth: { securityType: 'Basic Authentication', basicAuth: { username: 'bob', password: 'secret' } },
    }
    expect(store.forOperation('/op', definition)).toBeUndefined()
    expect(store.forNode(node.persistence, node)).toBeUndefined()

    // Logout on OAuth2 with the same infrastructure ID.
    selectedInfrastructure.value = {
      id: 'one',
      isAuthenticated: true,
      auth: { securityType: 'OAuth2', oauth2: { host: 'https://auth.example', clientId: 'ui' } },
      token: { accessToken: 'opaque-token-1' },
    }
    store.remember('/op', definition, result)
    expect(store.forOperation('/op', definition)).toBeDefined()
    selectedInfrastructure.value = {
      id: 'one',
      isAuthenticated: false,
      auth: { securityType: 'OAuth2', oauth2: { host: 'https://auth.example', clientId: 'ui' } },
      token: undefined,
    }
    expect(store.forOperation('/op', definition)).toBeUndefined()
    expect(store.forNode(node.persistence, node)).toBeUndefined()
  })
})
