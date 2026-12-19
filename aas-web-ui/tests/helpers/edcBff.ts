// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { EdcProxyConfig } from '../../server/edc-bff/types'

export function createProxyConfig (): EdcProxyConfig {
  return {
    id: 'default',
    managementUrl: 'https://consumer-edc.test/management',
    apiKey: 'TEST_API_KEY',
    apiKeyHeader: 'X-Api-Key',
    allowedCounterPartyAddresses: ['https://counterparty-dsp.test/api/v1/dsp'],
    allowedDataPlaneAddresses: ['https://counterparty-data.test', 'https://fresh-data-plane.test', 'https://data-plane.test'],
    allowInsecureCounterPartyAddresses: false,
    readRoles: [],
    allowManagementWrites: false,
    managementWriteRoles: [],
    allowDataPush: false,
    dataPushRoles: [],
    requestTimeoutMs: 30_000,
    edrPollingAttempts: 30,
    edrPollingIntervalMs: 2000,
  }
}
