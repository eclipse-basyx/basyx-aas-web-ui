// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { readFile } from 'node:fs/promises'

const endpoint = process.env.AAS_ENDPOINT ?? 'http://localhost:8081'
const id = Buffer.from('https://admin-shell.io/idta/TimeSeries/1/1').toString('base64url')
const elementsUrl = `${endpoint}/submodels/${id}/submodel-elements`
const temperatureConceptId = '0173-1#02-AAZ842#002'
const metricConceptIds: Record<string, string> = {
  rpm: 'https://example.com/ids/ConceptDescription/TimeSeriesDemo/rpm',
  pressure: 'https://example.com/ids/ConceptDescription/TimeSeriesDemo/pressure',
  vibration: 'https://example.com/ids/ConceptDescription/TimeSeriesDemo/vibration',
}

for (const file of ['operation.json', 'readrecords.json']) {
  await initialize(file)
}
await alignDemoRecordMetadata()

async function alignDemoRecordMetadata () {
  for (const [metric, conceptId] of Object.entries(metricConceptIds)) {
    const fieldUrl = `${elementsUrl}/Metadata.Record.${metric}`
    const response = await fetch(fieldUrl)
    if (!response.ok) continue
    const field = await response.json()
    const currentId = field.semanticId?.keys?.[0]?.value
    if (currentId !== temperatureConceptId) continue
    const updated = {
      ...field,
      semanticId: { type: 'ModelReference', keys: [{ type: 'ConceptDescription', value: conceptId }] },
    }
    const update = await fetch(fieldUrl, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updated),
    })
    if (!update.ok) {
      throw new Error(`Updating Metadata.Record.${metric} failed: ${update.status} ${await update.text()}`)
    }
    console.log(`Updated Metadata.Record.${metric} to use its own metric-specific reference.`)
  }
}

async function initialize (file: string) {
  const operation = await readFile(new URL(file, import.meta.url), 'utf8')
  const expected = JSON.parse(operation)
  const existing = await fetch(`${elementsUrl}/${expected.idShort}`)
  if (existing.ok) {
    const actual = await existing.json()
    if (actual.modelType !== 'Operation' || !actual.qualifiers?.some((q: { type: string, value: string }) => q.type === 'invocationDelegation' && q.value === expected.qualifiers[0].value)) {
      throw new Error(`${expected.idShort} already exists with a different definition; refusing to overwrite it.`)
    }
    console.log(`${expected.idShort} already exists; leaving it unchanged.`)
  } else {
    if (existing.status !== 404) {
      throw new Error(`Operation lookup failed: ${existing.status} ${await existing.text()}`)
    }
    const response = await fetch(elementsUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: operation })
    if (!response.ok) {
      throw new Error(`Operation creation failed: ${response.status} ${await response.text()}`)
    }
    console.log(`${expected.idShort} added to the existing TimeSeries submodel.`)
  }
}
