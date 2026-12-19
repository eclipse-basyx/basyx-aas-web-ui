// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { createOperationServer, execute, executeReadRecords } from './server.ts'

function input (min = '2026-11-24T09:00:00Z', max = '2026-11-24T09:10:00Z') {
  return [{ value: { modelType: 'Range', idShort: 'Timespan', valueType: 'xs:dateTime', min, max } }]
}

test('returns all three samples including interval boundaries and units', () => {
  const result = execute(input())
  assert.equal(result.success, true)
  assert.equal(result.outputArguments?.[0].value.value.length, 3)
  assert.equal(result.outputArguments?.[0].value.value[0].value[2].value, '°C')
})
test('supports offsets and equal bounds', () => {
  assert.equal(execute(input('2026-11-24T10:05:00+01:00', '2026-11-24T09:05:00Z')).outputArguments?.[0].value.value.length, 1)
})
test('preserves extreme years and returns empty results outside the fixture', () => {
  assert.equal(execute(input('0001-01-01T00:00:00Z', '9999-12-31T23:59:59Z')).outputArguments?.[0].value.value.length, 25)
  assert.equal(execute(input('2026-11-25T00:00:00Z', '2026-11-26T00:00:00Z')).outputArguments?.[0].value.value.length, 0)
})
test('rejects missing timezone, invalid calendar date, reversed and missing bounds', () => {
  for (const args of [input('2026-11-24T09:00:00'), input('2026-02-30T09:00:00Z'), input('2026-11-25T09:00:00Z'), []]) {
    assert.throws(() => execute(args))
  }
})
test('exposes a reproducible operation failure', () => {
  const args = [...input(), { value: { idShort: 'SimulateError', value: 'true' } }]
  assert.equal(execute(args).success, false)
})
const timespan = (min: string, max: string) => [{ value: { idShort: 'Timespan', modelType: 'Range', valueType: 'xs:dateTime', min, max } }]

test('ReadRecords accepts a Timespan Range and returns a named Records collection', () => {
  const records = recordsOf(executeReadRecords(timespan('2026-11-24T10:00:00+01:00', '2026-11-24T09:05:00Z')), 2)
  assert.equal(records[0].value[0].idShort, 'time')
  assert.equal(records[0].value[1].valueType, 'xs:integer')
  assert.equal(records[0].value[1].value, '20')
  assert.deepEqual(records[0].value.map(field => field.idShort), [
    'time', 'Temperature', 'Humidity', 'AirQuality', 'rpm', 'pressure', 'vibration',
  ])
  assert.deepEqual(records[1].value.map(field => field.value), [
    '2026-11-24T09:05:00Z', '21', '46', '435', '1250', '1014', '3',
  ])
  const temperatureConceptId = records[0].value.find(field => field.idShort === 'Temperature')?.semanticId?.keys?.[0]?.value
  for (const name of ['rpm', 'pressure', 'vibration']) {
    const conceptId = records[0].value.find(field => field.idShort === name)?.semanticId?.keys?.[0]?.value
    assert.ok(conceptId && conceptId !== temperatureConceptId, `${name} must not share Temperature's ConceptDescription`)
  }
  assert.throws(() => executeReadRecords([]))
  assert.throws(() => executeReadRecords(timespan('2026-11-25T00:00:00Z', '2026-11-24T00:00:00Z')))
  recordsOf(executeReadRecords(timespan('2026-11-25T00:00:00Z', '2026-11-26T00:00:00Z')), 0)
})

test('the ReadRecords fixture declares the standard Timespan input it accepts', async () => {
  const operation = JSON.parse(await readFile(new URL('readrecords.json', import.meta.url), 'utf8'))
  assert.equal(operation.inputVariables.length, 1)
  assert.equal(operation.inputVariables[0].value.semanticId.keys[0].value, 'https://admin-shell.io/idta/TimeSeries/Timespan/1/1')
  recordsOf(executeReadRecords(operation.inputVariables), 25)
})

function recordsOf (result: ReturnType<typeof executeReadRecords>, count: number) {
  assert.ok(result.success && result.outputArguments)
  const records = result.outputArguments[0].value
  assert.equal(records.idShort, 'Records')
  assert.equal(records.modelType, 'SubmodelElementCollection')
  assert.equal(records.value.length, count)
  return records.value
}

test('returns 25 records at five-minute intervals for pagination', () => {
  const records = recordsOf(executeReadRecords(timespan('2026-11-24T09:00:00Z', '2026-11-24T11:00:00Z')), 25)
  assert.equal(records[24].value[0].value, '2026-11-24T11:00:00Z')
  assert.equal(records[24].value[1].value, '44')
})
test('HTTP service handles health, successful calls, malformed JSON and unknown routes', async () => {
  const server = createOperationServer()
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  const url = `http://127.0.0.1:${address.port}`
  try {
    assert.equal((await fetch(`${url}/health`)).status, 200)
    const result = await fetch(`${url}/timeseries`, { method: 'POST', body: JSON.stringify(input()) })
    assert.equal(result.status, 200)
    assert.equal((await result.json()).outputArguments[0].value.value.length, 3)
    assert.equal((await fetch(`${url}/timeseries`, { method: 'POST', body: '{' })).status, 400)
    assert.equal((await fetch(`${url}/missing`)).status, 404)
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
  }
})
