// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest'
import {
  getConfigWarnings,
  isCounterPartyAddressAllowed,
  isDataPlaneAddressAllowed,
  loadAuthConfig,
  loadProxyConfigMap,
  loadRuntimeConfig,
  redactProxyConfig,
} from '../../../server/edc-bff/config'

describe('EDC BFF config', () => {
  it('loads shorthand default proxy config and redacts secrets', () => {
    const proxies = loadProxyConfigMap({
      CX_EDC_DEFAULT_MANAGEMENT_URL: 'https://consumer-edc.test/management',
      CX_EDC_DEFAULT_API_KEY: 'TEST_API_KEY',
      CX_EDC_DEFAULT_PARTICIPANT_ID: 'TEST_PARTICIPANT_ID',
      CX_EDC_ALLOWED_COUNTER_PARTY_ADDRESSES: 'https://counterparty-dsp.test/api/v1/dsp',
    })

    const proxy = proxies.get('default')
    const redacted = redactProxyConfig(proxy, 'default', undefined)

    expect(proxy?.apiKey).toBe('TEST_API_KEY')
    expect(redacted).toMatchObject({
      id: 'default',
      configured: true,
      managementUrlConfigured: true,
      apiKeyConfigured: true,
      participantId: 'TEST_PARTICIPANT_ID',
      allowedCounterPartyAddressCount: 1,
      managementWritesAllowed: false,
      dataPushAllowed: false,
    })
    expect(proxy?.allowManagementWrites).toBe(false)
    expect(proxy?.allowDataPush).toBe(false)
    expect(JSON.stringify(redacted)).not.toContain('TEST_API_KEY')
    expect(JSON.stringify(redacted)).not.toContain('consumer-edc.test')
  })

  it('loads EDR polling settings from environment variables', () => {
    const proxies = loadProxyConfigMap({
      CX_EDC_DEFAULT_MANAGEMENT_URL: 'https://consumer-edc.test/management',
      CX_EDC_DEFAULT_API_KEY: 'TEST_API_KEY',
      CX_EDC_ALLOWED_COUNTER_PARTY_ADDRESSES: 'https://counterparty-dsp.test/api/v1/dsp',
      CX_EDC_EDR_POLLING_ATTEMPTS: '45',
      CX_EDC_EDR_POLLING_INTERVAL_MS: '1500',
    })

    expect(proxies.get('default')).toMatchObject({
      edrPollingAttempts: 45,
      edrPollingIntervalMs: 1500,
    })
  })

  it('falls back to default numeric settings for blank environment variables', () => {
    const proxies = loadProxyConfigMap({
      CX_EDC_DEFAULT_MANAGEMENT_URL: 'https://consumer-edc.test/management',
      CX_EDC_DEFAULT_API_KEY: 'TEST_API_KEY',
      CX_EDC_ALLOWED_COUNTER_PARTY_ADDRESSES: 'https://counterparty-dsp.test/api/v1/dsp',
      CX_EDC_REQUEST_TIMEOUT_MS: '',
      CX_EDC_EDR_POLLING_ATTEMPTS: '',
      CX_EDC_EDR_POLLING_INTERVAL_MS: '',
    })

    expect(proxies.get('default')).toMatchObject({
      requestTimeoutMs: 30_000,
      edrPollingAttempts: 30,
      edrPollingIntervalMs: 2000,
    })
  })

  it('loads multiple proxy configs from inline JSON', () => {
    const proxies = loadProxyConfigMap({
      CX_EDC_PROXY_CONFIG_JSON: JSON.stringify({
        proxies: {
          partnerA: {
            managementUrl: 'https://consumer-a.test/management',
            apiKey: 'TEST_API_KEY_A',
            allowedCounterPartyAddresses: ['https://counterparty-a.test/dsp'],
          },
          partnerB: {
            managementUrl: 'https://consumer-b.test/management',
            apiKey: 'TEST_API_KEY_B',
          },
        },
      }),
    })

    expect(proxies.get('partnerA')?.managementUrl).toBe('https://consumer-a.test/management')
    expect(proxies.get('partnerB')?.apiKeyHeader).toBe('X-Api-Key')
  })

  it('allows management writes only when enabled per proxy', () => {
    const shorthandProxies = loadProxyConfigMap({
      CX_EDC_DEFAULT_MANAGEMENT_URL: 'https://consumer-edc.test/management',
      CX_EDC_DEFAULT_API_KEY: 'TEST_API_KEY',
      CX_EDC_DEFAULT_ALLOW_MANAGEMENT_WRITES: 'true',
    })
    const jsonProxies = loadProxyConfigMap({
      CX_EDC_PROXY_CONFIG_JSON: JSON.stringify({
        proxies: {
          writable: {
            managementUrl: 'https://consumer-a.test/management',
            apiKey: 'TEST_API_KEY_A',
            allowManagementWrites: true,
          },
          readOnly: {
            managementUrl: 'https://consumer-b.test/management',
            apiKey: 'TEST_API_KEY_B',
          },
        },
      }),
    })

    expect(shorthandProxies.get('default')?.allowManagementWrites).toBe(true)
    expect(redactProxyConfig(shorthandProxies.get('default'), 'default', undefined).managementWritesAllowed).toBe(true)
    expect(jsonProxies.get('writable')?.allowManagementWrites).toBe(true)
    expect(jsonProxies.get('readOnly')?.allowManagementWrites).toBe(false)
  })

  it('allows data push only when enabled per proxy, independent of management writes', () => {
    const shorthandProxies = loadProxyConfigMap({
      CX_EDC_DEFAULT_MANAGEMENT_URL: 'https://consumer-edc.test/management',
      CX_EDC_DEFAULT_API_KEY: 'TEST_API_KEY',
      CX_EDC_DEFAULT_ALLOW_DATA_PUSH: 'true',
    })
    const jsonProxies = loadProxyConfigMap({
      CX_EDC_PROXY_CONFIG_JSON: JSON.stringify({
        proxies: {
          pushing: {
            managementUrl: 'https://consumer-a.test/management',
            apiKey: 'TEST_API_KEY_A',
            allowDataPush: true,
          },
          writable: {
            managementUrl: 'https://consumer-b.test/management',
            apiKey: 'TEST_API_KEY_B',
            allowManagementWrites: true,
          },
        },
      }),
    })

    expect(shorthandProxies.get('default')).toMatchObject({ allowDataPush: true, allowManagementWrites: false })
    expect(redactProxyConfig(shorthandProxies.get('default'), 'default', undefined)).toMatchObject({
      dataPushAllowed: true,
      managementWritesAllowed: false,
    })
    expect(jsonProxies.get('pushing')).toMatchObject({ allowDataPush: true, allowManagementWrites: false })
    expect(jsonProxies.get('writable')).toMatchObject({ allowDataPush: false, allowManagementWrites: true })
  })

  it('applies the default proxy variables to a default proxy from the JSON config', () => {
    const jsonConfig = JSON.stringify({
      proxies: {
        default: {
          managementUrl: 'https://consumer-edc.test/management',
          apiKey: 'TEST_API_KEY',
          participantId: 'TEST_PARTICIPANT_ID',
          allowManagementWrites: true,
        },
      },
    })

    const writesFromVariable = loadProxyConfigMap({
      CX_EDC_PROXY_CONFIG_JSON: jsonConfig.replace('"allowManagementWrites":true', '"allowManagementWrites":false'),
      CX_EDC_DEFAULT_ALLOW_MANAGEMENT_WRITES: 'true',
      CX_EDC_DEFAULT_ALLOW_DATA_PUSH: 'true',
    })
    // Variables that are unset or blank, e.g. from `${VAR:-}` in Docker Compose, keep the values of the JSON config
    const otherVariables = loadProxyConfigMap({
      CX_EDC_PROXY_CONFIG_JSON: jsonConfig,
      CX_EDC_DEFAULT_API_KEY: 'OTHER_API_KEY',
      CX_EDC_DEFAULT_PARTICIPANT_ID: '',
    })

    expect(writesFromVariable.get('default')?.allowManagementWrites).toBe(true)
    expect(writesFromVariable.get('default')?.allowDataPush).toBe(true)
    expect(otherVariables.get('default')).toMatchObject({
      apiKey: 'OTHER_API_KEY',
      participantId: 'TEST_PARTICIPANT_ID',
      allowManagementWrites: true,
    })
  })

  it('loads the read, write and push roles per proxy from the JSON config and the default proxy variables', () => {
    const proxies = loadProxyConfigMap({
      CX_EDC_PROXY_CONFIG_JSON: JSON.stringify({
        proxies: {
          admin: {
            managementUrl: 'https://consumer-a.test/management',
            apiKey: 'TEST_API_KEY_A',
            readRoles: ['tenant-a'],
            managementWriteRoles: ['edc-admin', ' edc-admin '],
            dataPushRoles: ['edc-push'],
          },
        },
      }),
      CX_EDC_DEFAULT_MANAGEMENT_URL: 'https://consumer-edc.test/management',
      CX_EDC_DEFAULT_API_KEY: 'TEST_API_KEY',
      CX_EDC_DEFAULT_READ_ROLES: 'tenant-default',
      CX_EDC_DEFAULT_MANAGEMENT_WRITE_ROLES: 'edc-admin, edc-editor',
      CX_EDC_DEFAULT_DATA_PUSH_ROLES: 'edc-push',
    })

    expect(proxies.get('admin')).toMatchObject({
      readRoles: ['tenant-a'],
      managementWriteRoles: ['edc-admin'],
      dataPushRoles: ['edc-push'],
    })
    expect(proxies.get('default')).toMatchObject({
      readRoles: ['tenant-default'],
      managementWriteRoles: ['edc-admin', 'edc-editor'],
      dataPushRoles: ['edc-push'],
    })
  })

  it('reports the write permissions of the user who asks for the status', () => {
    const proxy = loadProxyConfigMap({
      CX_EDC_DEFAULT_MANAGEMENT_URL: 'https://consumer-edc.test/management',
      CX_EDC_DEFAULT_API_KEY: 'TEST_API_KEY',
      CX_EDC_DEFAULT_ALLOW_MANAGEMENT_WRITES: 'true',
      CX_EDC_DEFAULT_MANAGEMENT_WRITE_ROLES: 'edc-admin',
      CX_EDC_DEFAULT_ALLOW_DATA_PUSH: 'true',
      CX_EDC_DEFAULT_DATA_PUSH_ROLES: 'edc-push',
    }).get('default')

    expect(redactProxyConfig(proxy, 'default', { roles: new Set(['edc-user']) })).toMatchObject({
      managementWritesAllowed: false,
      dataPushAllowed: false,
    })
    expect(redactProxyConfig(proxy, 'default', { roles: new Set(['edc-admin']) })).toMatchObject({
      managementWritesAllowed: true,
      dataPushAllowed: false,
    })
    // Auth mode `none` has no user: the flags alone decide
    expect(redactProxyConfig(proxy, 'default', undefined)).toMatchObject({
      managementWritesAllowed: true,
      dataPushAllowed: true,
    })
  })

  it('refuses to start in JWT auth mode when a proxy allows writes or pushes without roles', () => {
    const env = {
      CX_EDC_BFF_AUTH_MODE: 'jwt',
      CX_EDC_BFF_AUTH_JWKS_URL: 'https://identity.test/certs',
      CX_EDC_DEFAULT_MANAGEMENT_URL: 'https://consumer-edc.test/management',
      CX_EDC_DEFAULT_API_KEY: 'TEST_API_KEY',
    }

    expect(() => loadRuntimeConfig({ ...env, CX_EDC_DEFAULT_ALLOW_MANAGEMENT_WRITES: 'true' })).toThrow(
      'EDC proxy "default" sets allowManagementWrites without managementWriteRoles',
    )
    expect(() => loadRuntimeConfig({ ...env, CX_EDC_DEFAULT_ALLOW_DATA_PUSH: 'true' })).toThrow(
      'EDC proxy "default" sets allowDataPush without dataPushRoles',
    )
    expect(loadRuntimeConfig({
      ...env,
      CX_EDC_DEFAULT_ALLOW_MANAGEMENT_WRITES: 'true',
      CX_EDC_DEFAULT_MANAGEMENT_WRITE_ROLES: 'edc-admin',
      CX_EDC_DEFAULT_ALLOW_DATA_PUSH: 'true',
      CX_EDC_DEFAULT_DATA_PUSH_ROLES: 'edc-push',
    }).proxies.get('default')).toMatchObject({ allowManagementWrites: true, allowDataPush: true })
    // Auth mode `none` has no roles to check
    expect(loadRuntimeConfig({
      ...env,
      CX_EDC_BFF_AUTH_MODE: 'none',
      CX_EDC_DEFAULT_ALLOW_MANAGEMENT_WRITES: 'true',
      CX_EDC_DEFAULT_ALLOW_DATA_PUSH: 'true',
    }).proxies.get('default')).toMatchObject({ allowManagementWrites: true, allowDataPush: true })
  })

  it('warns about write flags in auth mode none, where every client may write', () => {
    const env = {
      CX_EDC_DEFAULT_MANAGEMENT_URL: 'https://consumer-edc.test/management',
      CX_EDC_DEFAULT_API_KEY: 'TEST_API_KEY',
      CX_EDC_ALLOWED_DATA_PLANE_ADDRESSES: '*',
      CX_EDC_DEFAULT_ALLOW_MANAGEMENT_WRITES: 'true',
      CX_EDC_DEFAULT_ALLOW_DATA_PUSH: 'true',
    }

    const warnings = getConfigWarnings(loadRuntimeConfig({ ...env, CX_EDC_BFF_AUTH_MODE: 'none' }))

    expect(warnings).toHaveLength(2)
    expect(warnings[0]).toContain('EDC proxy "default" sets allowManagementWrites with CX_EDC_BFF_AUTH_MODE=none')
    expect(warnings[1]).toContain('EDC proxy "default" sets allowDataPush with CX_EDC_BFF_AUTH_MODE=none')
    // With JWT auth the roles decide
    expect(getConfigWarnings(loadRuntimeConfig({
      ...env,
      CX_EDC_BFF_AUTH_MODE: 'jwt',
      CX_EDC_BFF_AUTH_JWKS_URL: 'https://identity.test/certs',
      CX_EDC_DEFAULT_MANAGEMENT_WRITE_ROLES: 'edc-admin',
      CX_EDC_DEFAULT_DATA_PUSH_ROLES: 'edc-admin',
    }))).toEqual([])
  })

  it('warns about proxies without a data plane allowlist', () => {
    const config = loadRuntimeConfig({
      CX_EDC_BFF_AUTH_MODE: 'none',
      CX_EDC_PROXY_CONFIG_JSON: JSON.stringify({
        proxies: {
          tenantA: {
            managementUrl: 'https://tenant-a-edc.test/management',
            apiKey: 'TEST_API_KEY',
            allowedDataPlaneAddresses: ['https://counterparty-dataplane.test/api/public'],
          },
          tenantB: {
            managementUrl: 'https://tenant-b-edc.test/management',
            apiKey: 'TEST_API_KEY',
          },
        },
      }),
    })

    const warnings = getConfigWarnings(config)

    expect(warnings).toHaveLength(1)
    expect(warnings[0]).toContain('EDC proxy "tenantB" has no data plane allowlist')
    expect(warnings[0]).toContain('502 DATA_PLANE_ADDRESS_NOT_ALLOWED')
    expect(warnings[0]).toContain('CX_EDC_ALLOWED_DATA_PLANE_ADDRESSES')
    // The variable applies to every proxy
    expect(getConfigWarnings(loadRuntimeConfig({
      CX_EDC_BFF_AUTH_MODE: 'none',
      CX_EDC_DEFAULT_MANAGEMENT_URL: 'https://consumer-edc.test/management',
      CX_EDC_DEFAULT_API_KEY: 'TEST_API_KEY',
      CX_EDC_ALLOWED_DATA_PLANE_ADDRESSES: '*',
    }))).toEqual([])
  })

  it('creates no default proxy from variables without Management URL or API key', () => {
    const proxies = loadProxyConfigMap({
      CX_EDC_DEFAULT_ALLOW_MANAGEMENT_WRITES: 'true',
      CX_EDC_DEFAULT_PARTICIPANT_ID: 'TEST_PARTICIPANT_ID',
    })

    expect(proxies.has('default')).toBe(false)
  })

  it('requires JWKS configuration for JWT auth mode', () => {
    expect(() => loadAuthConfig({ CX_EDC_BFF_AUTH_MODE: 'jwt' })).toThrow(
      'CX_EDC_BFF_AUTH_JWKS_URL is required',
    )
    expect(loadAuthConfig({ CX_EDC_BFF_AUTH_MODE: 'none' }).mode).toBe('none')
    expect(() => loadAuthConfig({ CX_EDC_BFF_AUTH_MODE: 'basic' })).toThrow(
      'CX_EDC_BFF_AUTH_MODE must be "jwt" or "none"',
    )
  })

  it('refuses unknown proxy keys, as a typo like readrole would leave the proxy open to every user', () => {
    const load = (proxy: unknown) => () => loadProxyConfigMap({ CX_EDC_PROXY_CONFIG_JSON: JSON.stringify({ proxies: { tenantA: proxy } }) })

    expect(load({ managementUrl: 'https://tenant-a-edc.test/management', readrole: ['tenant-a'] }))
      .toThrow('EDC proxy "tenantA" has the unknown key "readrole". Known keys: id, managementUrl,')
    expect(load(['tenant-a'])).toThrow('EDC proxy "tenantA" must be a JSON object')
  })

  it.each([
    ['readRoles', { tenant: 'tenant-a' }, 'a string or a list of strings'],
    ['readRoles', 1, 'a string or a list of strings'],
    ['managementWriteRoles', ['edc-admin', 1], 'a string or a list of strings'],
    ['allowedDataPlaneAddresses', null, 'a string or a list of strings'],
    ['allowManagementWrites', 'yes', 'true or false'],
    ['requestTimeoutMs', '30s', 'an integer'],
    ['apiKey', { secret: 'TEST_API_KEY' }, 'a string'],
  ])('refuses %s set to %j', (key, value, expected) => {
    expect(() => loadProxyConfigMap({
      CX_EDC_PROXY_CONFIG_JSON: JSON.stringify({ proxies: { tenantA: { managementUrl: 'https://tenant-a-edc.test/management', [key]: value } } }),
    })).toThrow(`EDC proxy "tenantA" sets ${key} to ${JSON.stringify(value)}, but it must be ${expected}`)
  })

  it('accepts roles as a string or a list of strings, and flags and numbers as JSON values or strings', () => {
    const proxies = loadProxyConfigMap({
      CX_EDC_PROXY_CONFIG_JSON: JSON.stringify({
        proxies: {
          tenantA: { managementUrl: 'https://tenant-a-edc.test/management', readRoles: 'tenant-a, edc-admin', allowDataPush: ' TRUE ', requestTimeoutMs: '5000' },
          tenantB: { managementUrl: 'https://tenant-b-edc.test/management', readRoles: ['tenant-b'], allowDataPush: false, requestTimeoutMs: 5000 },
        },
      }),
    })

    expect(proxies.get('tenantA')).toMatchObject({ readRoles: ['tenant-a', 'edc-admin'], allowDataPush: true, requestTimeoutMs: 5000 })
    expect(proxies.get('tenantB')).toMatchObject({ readRoles: ['tenant-b'], allowDataPush: false, requestTimeoutMs: 5000 })
  })

  it('refuses a CX_EDC_DEFAULT_* flag that is neither true nor false', () => {
    expect(() => loadProxyConfigMap({
      CX_EDC_DEFAULT_MANAGEMENT_URL: 'https://consumer-edc.test/management',
      CX_EDC_DEFAULT_API_KEY: 'TEST_API_KEY',
      CX_EDC_DEFAULT_ALLOW_MANAGEMENT_WRITES: 'yes',
    })).toThrow('EDC proxy "default" sets allowManagementWrites to "yes", but it must be true or false')
  })

  it('takes the client roles of the audience unless another client is configured', () => {
    const jwt = { CX_EDC_BFF_AUTH_MODE: 'jwt', CX_EDC_BFF_AUTH_JWKS_URL: 'https://identity.test/certs' }

    expect(loadAuthConfig({ ...jwt, CX_EDC_BFF_AUTH_AUDIENCE: 'basyx-aas-web-ui' }).clientId).toBe('basyx-aas-web-ui')
    expect(loadAuthConfig({ ...jwt, CX_EDC_BFF_AUTH_AUDIENCE: 'basyx-aas-web-ui', CX_EDC_BFF_AUTH_CLIENT_ID: ' edc-bff ' }).clientId).toBe('edc-bff')
    expect(loadAuthConfig(jwt).clientId).toBeUndefined()
  })

  it('allows only configured counterparty address prefixes', () => {
    const insecureProviderAddress = 'http' + '://counterparty-dsp.test/api/v1/dsp'
    const proxy = loadProxyConfigMap({
      CX_EDC_DEFAULT_MANAGEMENT_URL: 'https://consumer-edc.test/management',
      CX_EDC_DEFAULT_API_KEY: 'TEST_API_KEY',
      CX_EDC_ALLOWED_COUNTER_PARTY_ADDRESSES: 'https://counterparty-dsp.test/api/v1/dsp',
    }).get('default')!

    expect(isCounterPartyAddressAllowed(proxy, 'https://counterparty-dsp.test/api/v1/dsp')).toBe(true)
    expect(isCounterPartyAddressAllowed(proxy, 'https://counterparty-dsp.test/api/v1/dsp/2025-1')).toBe(true)
    expect(isCounterPartyAddressAllowed(proxy, 'https://blocked-counterparty.test/api/v1/dsp')).toBe(false)
    expect(isCounterPartyAddressAllowed(proxy, insecureProviderAddress)).toBe(false)
  })

  it('requires an explicit wildcard to allow arbitrary HTTPS counterparties', () => {
    const insecureProviderAddress = 'http' + '://counterparty-dsp.test/api/v1/dsp'
    const proxy = loadProxyConfigMap({
      CX_EDC_DEFAULT_MANAGEMENT_URL: 'https://consumer-edc.test/management',
      CX_EDC_DEFAULT_API_KEY: 'TEST_API_KEY',
      CX_EDC_ALLOWED_COUNTER_PARTY_ADDRESSES: '*',
    }).get('default')!

    expect(isCounterPartyAddressAllowed(proxy, 'https://counterparty-dsp.test/api/v1/dsp')).toBe(true)
    expect(isCounterPartyAddressAllowed(proxy, insecureProviderAddress)).toBe(false)
  })

  it('allows no data plane without its own allowlist, also with a DSP wildcard', () => {
    const proxy = loadProxyConfigMap({
      CX_EDC_DEFAULT_MANAGEMENT_URL: 'https://consumer-edc.test/management',
      CX_EDC_DEFAULT_API_KEY: 'TEST_API_KEY',
      CX_EDC_ALLOWED_COUNTER_PARTY_ADDRESSES: '*',
    }).get('default')!

    expect(proxy.allowedDataPlaneAddresses).toEqual([])
    expect(redactProxyConfig(proxy, 'default', undefined).allowedDataPlaneAddressCount).toBe(0)
    expect(isDataPlaneAddressAllowed(proxy, 'https://counterparty-data.test/api/public')).toBe(false)
  })

  it('allows only configured data plane addresses', () => {
    const metadataServiceAddress = 'http' + '://169.254.169.254/latest/meta-data'
    const proxies = loadProxyConfigMap({
      CX_EDC_PROXY_CONFIG_JSON: JSON.stringify({
        proxies: {
          default: {
            managementUrl: 'https://consumer-edc.test/management',
            apiKey: 'TEST_API_KEY',
            allowedDataPlaneAddresses: ['https://counterparty-data.test/api/public'],
          },
        },
      }),
      CX_EDC_ALLOWED_DATA_PLANE_ADDRESSES: 'https://other-data.test',
    })
    const proxy = proxies.get('default')!

    expect(isDataPlaneAddressAllowed(proxy, 'https://counterparty-data.test/api/public/shell-descriptors')).toBe(true)
    expect(isDataPlaneAddressAllowed(proxy, 'https://other-data.test/any/path')).toBe(true)
    expect(isDataPlaneAddressAllowed(proxy, 'https://counterparty-data.test/management')).toBe(false)
    expect(isDataPlaneAddressAllowed(proxy, metadataServiceAddress)).toBe(false)
    expect(isDataPlaneAddressAllowed({ ...proxy, allowedDataPlaneAddresses: ['*'] }, metadataServiceAddress)).toBe(false)
    expect(isDataPlaneAddressAllowed(
      { ...proxy, allowedDataPlaneAddresses: ['*'], allowInsecureCounterPartyAddresses: true },
      metadataServiceAddress,
    )).toBe(true)
    expect(isDataPlaneAddressAllowed(
      { ...proxy, allowedDataPlaneAddresses: ['*'], allowInsecureCounterPartyAddresses: true },
      'file:///etc/passwd',
    )).toBe(false)
  })
})
