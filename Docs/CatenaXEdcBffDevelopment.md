<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

# Catena-X EDC BFF

This guide explains how to run the Catena-X EDC backend-for-frontend (BFF) locally with the Vite dev server for the BaSyx AAS Web UI, how the BFF decides which requests it lets through, and how to configure it.

The important security rule is: the browser only knows an EDC `proxyId`. The EDC Management API URL and `x-api-key` stay in the BFF process.

## Terms

- **EDC** (Eclipse Dataspace Connector): the connector through which a company exchanges data in Catena-X. The UI works with your own EDC, the consumer; partners run theirs, the providers.
- **Management API**: the API of your EDC for assets, policies and contracts, and for starting contract negotiations and transfers. Its API key gives full access, so only the BFF knows it.
- **BFF** (backend for frontend): this server. It holds the API keys, checks every request of the UI and calls the EDC for it.
- **EDC proxy**: an entry in the BFF configuration for one EDC, with its Management API URL, API key, allowlists and roles. The UI selects it by its `proxyId`. It is no HTTP proxy; for those, see [Opt in to an environment proxy](#opt-in-to-an-environment-proxy).
- **DSP endpoint**: the address of a partner's EDC for catalog and contract requests, in the Dataspace Protocol.
- **EDR and data plane**: after a contract negotiation, the EDC returns an Endpoint Data Reference (EDR). It names the partner's data plane, which serves the actual data, and the token for it.

## Choose a Setup

Start from the setup that matches what you want to do. Each one links to a complete configuration.

| You want to … | Auth mode | Writes and data push | Start from |
| --- | --- | --- | --- |
| Develop locally against a test EDC, with all features | `none` | allowed for everyone | Sections [1.](#1-configure-a-catena-x-infrastructure) to [3.](#3-run-the-ui-dev-server) |
| Run the CatenaXplorer inside a trusted network, browsing only | `none` | off | [CatenaXplorer EDC Standalone](../examples/CatenaXplorerEdcStandalone/README.md), with the default `.env.example` |
| Let users sign in: everyone browses, only some write | `jwt` | per role | [CatenaXplorer EDC Standalone, Optional User Authentication](../examples/CatenaXplorerEdcStandalone/README.md#optional-user-authentication), with `.env.jwt.example` |
| Serve several EDCs, e.g. one per tenant: each user reaches only the proxies of their roles | `jwt` | per proxy and role | [Example: two tenants](#example-two-tenants) |

Sections 1 to 4 are for local development; sections 5 to 8 apply to every deployment. How the BFF checks a request: [5. Authorization](#5-authorization). Every variable: [6. Configuration Reference](#6-configuration-reference). Error codes: [8. Troubleshooting](#8-troubleshooting). Upgrading from a version before the EDC module: [10. Upgrading](#10-upgrading).

## 1. Configure a Catena-X Infrastructure

Use a Catena-X infrastructure in `aas-web-ui/public/config/basyx-infra.yml` or configure it in the UI:

```yaml
infrastructures:
  default: local-catena-x

  local-catena-x:
    name: Local Catena-X
    template: catena-x
    components:
      digitalTwinRegistry:
        baseUrl: "http://localhost:5004/api/v3"
      submodelService:
        baseUrl: "http://localhost:5005"
    catenaX:
      edc:
        proxyId: default
        defaultCounterPartyId: "TEST_COUNTERPARTY_ID"
        defaultCounterPartyAddress: "https://counterparty-dsp.test/api/v1/dsp"
    security:
      type: none
```

Only `proxyId` and optional UI defaults belong in this file. `catenaX.edc.dspEndpoint` and `catenaX.edc.dataplaneUrl` describe the own connector and are used by "Add DSP Endpoint" in CatenaXplorer. Do not add the EDC Management API URL or API key here.

## 2. Run the BFF

Local BFF development requires Node.js 24 LTS. From `aas-web-ui`, build the BFF once:

```bash
pnpm bff:build
```

Start it with local development auth disabled. The auth mode defaults to `jwt`, so local development needs `CX_EDC_BFF_AUTH_MODE=none`:

```bash
CX_EDC_BFF_AUTH_MODE=none \
CX_EDC_DEFAULT_MANAGEMENT_URL=http://localhost:8182/management \
CX_EDC_DEFAULT_API_KEY=<EDC_MANAGEMENT_API_KEY> \
CX_EDC_ALLOWED_COUNTER_PARTY_ADDRESSES='*' \
CX_EDC_ALLOWED_DATA_PLANE_ADDRESSES='*' \
CX_EDC_ALLOW_INSECURE_COUNTER_PARTY_ADDRESSES=true \
CX_EDC_DEFAULT_ALLOW_MANAGEMENT_WRITES=true \
CX_EDC_DEFAULT_ALLOW_DATA_PUSH=true \
pnpm bff:start
```

`CX_EDC_DEFAULT_ALLOW_MANAGEMENT_WRITES=true` lets the Eclipse Dataspace Connector module create, update and delete assets, policies and contracts, `CX_EDC_DEFAULT_ALLOW_DATA_PUSH=true` lets it send data to partner connectors. Leave both out for a read-only BFF, e.g. for the CatenaXplorer alone.

For watch mode, build and run the BFF together with:

```bash
pnpm bff:dev
```

### Opt in to an environment proxy

The normal BFF commands make direct requests, even when `HTTP_PROXY` or `HTTPS_PROXY` exists in the surrounding environment. To opt in, use the corresponding proxy command:

```bash
pnpm bff:start:proxy
# or, for watch mode
pnpm bff:dev:proxy
```

You can also enable Node.js native proxy support for any BFF launch by setting `NODE_USE_ENV_PROXY=1` before it starts. In the VS Code launch configuration, explicitly select **Enabled (use environment proxy)**; it defaults to direct requests.

Container images also keep proxy support disabled by default. Opt in at runtime for either the standalone BFF image or the integrated UI image:

```bash
docker run \
  -e NODE_USE_ENV_PROXY=1 \
  -e HTTPS_PROXY=http://proxy.example:8080 \
  -e NO_PROXY=localhost,127.0.0.1 \
  <image>
```

This runtime setting works with both the standalone `edc-bff-stage` image and the production image when `CX_EDC_BFF_ENABLED=true`.

### Use a real connector

For a real connector, replace:

- `CX_EDC_DEFAULT_MANAGEMENT_URL` with your own consumer EDC Management API URL.
- `CX_EDC_DEFAULT_API_KEY` with the local Management API key.
- `CX_EDC_ALLOWED_COUNTER_PARTY_ADDRESSES` with explicit provider DSP endpoint prefixes.
- `CX_EDC_ALLOWED_DATA_PLANE_ADDRESSES` with explicit provider data plane endpoint prefixes.

Example allowlists:

```bash
CX_EDC_ALLOWED_COUNTER_PARTY_ADDRESSES='https://counterparty-dsp.test/api/v1/dsp,https://other-counterparty-dsp.test/api/v1/dsp'
CX_EDC_ALLOWED_DATA_PLANE_ADDRESSES='https://counterparty-dataplane.test/api/public,https://other-counterparty-dataplane.test/api/public'
```

The data plane allowlist is separate because the provider names its data plane in the EDR, usually on another host or path than its DSP endpoint. Without it, the BFF reaches no data plane: loading DTR descriptors, Submodels and data, and sending data, fail with `502 DATA_PLANE_ADDRESS_NOT_ALLOWED`. The error names the refused origin. Redirects of a data plane are not followed: they fail with `502 DATA_PLANE_REDIRECT_REFUSED`, which names the origin of the data plane and of the redirect target.

The wildcards are convenient for local testing, but avoid them for shared or production-like environments.

### Use another port

If port `3001` is already in use, either stop the existing process or choose another BFF port.

To find the process:

```bash
lsof -nP -iTCP:3001 -sTCP:LISTEN
```

To stop it:

```bash
kill <PID>
```

Or run the BFF on another port:

```bash
CX_EDC_BFF_PORT=3002 \
CX_EDC_BFF_AUTH_MODE=none \
CX_EDC_DEFAULT_MANAGEMENT_URL=http://localhost:8182/management \
CX_EDC_DEFAULT_API_KEY=<EDC_MANAGEMENT_API_KEY> \
CX_EDC_ALLOWED_COUNTER_PARTY_ADDRESSES='*' \
CX_EDC_ALLOWED_DATA_PLANE_ADDRESSES='*' \
CX_EDC_ALLOW_INSECURE_COUNTER_PARTY_ADDRESSES=true \
pnpm bff:start
```

## 3. Run the UI Dev Server

In a second terminal, start Vite:

```bash
CX_EDC_BFF_UPSTREAM_URL=http://localhost:3001 pnpm dev
```

If you changed the BFF port, use the same port here:

```bash
CX_EDC_BFF_UPSTREAM_URL=http://localhost:3002 pnpm dev
```

The UI calls `/api/catena-x/edc/...`; Vite proxies those requests to the local BFF.

Open the UI, select the Catena-X infrastructure, and open CatenaXplorer. Choose a configured business partner or select **Use another partner…** and enter its counterparty ID and DSP address. Select **Load descriptors** to make the EDC request; changing the selection alone deliberately sends no request.

With editable endpoint configuration enabled, use **Settings → Manage Infrastructures** to manage multiple partners and their default. A successfully loaded runtime partner also offers **Save partner** in CatenaXplorer. Partner details are browser-local configuration, while Management API credentials and `CX_EDC_ALLOWED_COUNTER_PARTY_ADDRESSES` remain server-side.

## 4. Smoke Test Without a Real EDC

Status can be tested with only the BFF running:

```bash
curl http://localhost:3001/api/catena-x/edc/default/status
```

For discovery and catalog requests without a real connector, run a tiny mock Management API in another terminal:

```bash
node - <<'NODE'
import http from 'node:http'

http.createServer(async (req, res) => {
  let body = ''
  for await (const chunk of req) body += chunk

  res.setHeader('content-type', 'application/json')

  if (req.url === '/management/v4alpha/connectordiscovery/connectors') {
    res.end(JSON.stringify([{
      'edc:counterPartyId': 'TEST_COUNTERPARTY_ID',
      'edc:counterPartyAddress': 'https://counterparty-dsp.test/api/v1/dsp/2025-1',
      'edc:protocol': 'dataspace-protocol-http:2025-1'
    }]))
    return
  }

  if (req.url === '/management/v4alpha/connectordiscovery/dspversionparams') {
    res.end(JSON.stringify({
      'edc:counterPartyId': 'TEST_COUNTERPARTY_ID',
      'edc:counterPartyAddress': 'https://counterparty-dsp.test/api/v1/dsp/2025-1',
      'edc:protocol': 'dataspace-protocol-http:2025-1'
    }))
    return
  }

  if (req.url === '/management/v3/catalog/request') {
    res.end(JSON.stringify({
      '@type': 'Catalog',
      participantId: 'TEST_COUNTERPARTY_ID',
      dataset: [{ '@id': 'mock-asset', '@type': 'Dataset' }]
    }))
    return
  }

  res.statusCode = 404
  res.end(JSON.stringify({ status: 404, error: 'not found', body }))
}).listen(8182, () => {
  console.log('Mock EDC Management API listening on http://localhost:8182/management')
})
NODE
```

Then use the BFF command from step 2 with:

```bash
CX_EDC_DEFAULT_MANAGEMENT_URL=http://localhost:8182/management
CX_EDC_ALLOWED_COUNTER_PARTY_ADDRESSES='*'
CX_EDC_ALLOWED_DATA_PLANE_ADDRESSES='*'
CX_EDC_ALLOW_INSECURE_COUNTER_PARTY_ADDRESSES=true
```

## 5. Authorization

### How a request is checked

Every request to `/api/catena-x/edc/{proxyId}/…` passes these checks in this order. Each refusal names the check in its `code`, so the code of an error tells which step failed:

```mermaid
flowchart TD
  request["Request to /api/catena-x/edc/{proxyId}/…"] --> mode{"CX_EDC_BFF_AUTH_MODE"}
  mode -- none --> proxy
  mode -- jwt --> token{"Valid bearer token?"}
  token -- no --> e401["401, e.g. MISSING_BEARER_TOKEN"]
  token -- yes --> required{"One of CX_EDC_BFF_REQUIRED_ROLES?<br/>(when set)"}
  required -- no --> e403required["403 JWT_ROLE_MISSING"]
  required -- yes --> proxy{"Proxy {proxyId} configured?"}
  proxy -- "no, auth mode none" --> e404["404"]
  proxy -- "no, jwt" --> e403readRole
  proxy -- yes --> readRole{"jwt: one of the proxy's readRoles?<br/>(when set)"}
  readRole -- no --> e403readRole["403 EDC_PROXY_READ_ROLE_MISSING"]
  readRole -- "yes, or auth mode none" --> kind{"What does the request do?"}
  kind -- "status" --> status["Proxy status with the user's write permissions"]
  kind -- "query assets, policies, contracts" --> management["Management API of the EDC, with the proxy's API key"]
  kind -- "create, update, delete" --> writeFlag{"allowManagementWrites?"}
  writeFlag -- no --> e403writeFlag["403 EDC_MANAGEMENT_WRITES_DISABLED"]
  writeFlag -- yes --> writeRole{"jwt: one of managementWriteRoles?"}
  writeRole -- no --> e403writeRole["403 EDC_MANAGEMENT_WRITE_ROLE_MISSING"]
  writeRole -- "yes, or auth mode none" --> management
  kind -- "catalog, DTR, Submodels, fetch data" --> allowlists
  kind -- "push data" --> pushFlag{"allowDataPush?"}
  pushFlag -- no --> e403pushFlag["403 EDC_DATA_PUSH_DISABLED"]
  pushFlag -- yes --> pushRole{"jwt: one of dataPushRoles?"}
  pushRole -- no --> e403pushRole["403 EDC_DATA_PUSH_ROLE_MISSING"]
  pushRole -- "yes, or auth mode none" --> allowlists
  allowlists{"Partner DSP endpoint and data plane<br/>on the allowlists?"}
  allowlists -- no --> eAllowlist["400 EDC_COUNTER_PARTY_ADDRESS_NOT_ALLOWED,<br/>502 DATA_PLANE_ADDRESS_NOT_ALLOWED"]
  allowlists -- yes --> partner["Consumer EDC and partner data plane"]
```

The token checks run once per request and are the same for every proxy. Everything after them depends on the proxy in the request path. A user chooses the proxy ID in the browser, so a proxy gives no protection by itself: only its roles and flags do. A proxy without `readRoles` serves every user who passes the token checks, including the assets, policies and contracts of its EDC. To separate users or tenants, give each proxy its own `readRoles`.

### Auth modes

| | `none` | `jwt` (default) |
| --- | --- | --- |
| Who is asking | Unknown: the BFF trusts every client that reaches it | The user of the bearer token, checked against the JWKS and, when set, issuer and audience |
| Reading | Everyone, through every proxy; `readRoles` are ignored | Every user with one of `CX_EDC_BFF_REQUIRED_ROLES` (when set) and, on a proxy with `readRoles`, one of them |
| Writes and data push | Everyone, once the flag of the proxy is set; roles are ignored | Users who may read through the proxy and have one of its roles for the write, once its flag is set |
| Use for | Local development, or a UI that only trusted users can reach | Every UI that users reach through a shared network |

The roles add up: every request needs one of `CX_EDC_BFF_REQUIRED_ROLES`, a request to a proxy with `readRoles` one of them as well, and a write one of the proxy's roles for it on top. Roles are matched against the `roles` and `realm_access.roles` claims of the token and the roles of one client in `resource_access`: `CX_EDC_BFF_AUTH_CLIENT_ID`, by default `CX_EDC_BFF_AUTH_AUDIENCE`. Roles of other clients and the `scope` don't count, as other clients' roles are managed for other applications and users can request optional scopes themselves. In Keycloak, assign them as realm roles or as roles of that client; a composite role, e.g. `edc-admin` containing `tenant-a`, saves assigning both.

With `jwt`, the UI has to send a token: set the `security` of the infrastructure in `basyx-infra.yml` to `oauth2`, with the issuer and client of your identity provider. Without it, every request fails with `401 MISSING_BEARER_TOKEN`. The [CatenaXplorer EDC Standalone](../examples/CatenaXplorerEdcStandalone/README.md#optional-user-authentication) example shows both sides.

### Writes

Reading the catalog, the DTR and Submodels and fetching data works with every proxy the user may read through. Two kinds of writes are disabled by default, in every auth mode, and are allowed per proxy. With `CX_EDC_BFF_AUTH_MODE=jwt`, a write also needs one of the proxy's roles for it:

| Write | Flag (variable for the default proxy) | Roles with `jwt` (variable for the default proxy) | Refused with | Why it needs an opt-in |
| --- | --- | --- | --- | --- |
| Creating, updating and deleting assets, policies and contracts | `allowManagementWrites` (`CX_EDC_DEFAULT_ALLOW_MANAGEMENT_WRITES`) | `managementWriteRoles` (`CX_EDC_DEFAULT_MANAGEMENT_WRITE_ROLES`) | `403 EDC_MANAGEMENT_WRITES_DISABLED`, without the role `403 EDC_MANAGEMENT_WRITE_ROLE_MISSING` | The BFF sends these requests with its own Management API key. |
| Sending data to a partner's push asset (`data/push`, up to 16 MB) | `allowDataPush` (`CX_EDC_DEFAULT_ALLOW_DATA_PUSH`) | `dataPushRoles` (`CX_EDC_DEFAULT_DATA_PUSH_ROLES`) | `403 EDC_DATA_PUSH_DISABLED`, without the role `403 EDC_DATA_PUSH_ROLE_MISSING` | The data goes to the partner's system in the name of this connector. |

The flags and the roles are independent: a push is no management write, so neither `allowManagementWrites` nor a management write role allows it. A push is refused before the BFF reads the body or negotiates a contract.

With `CX_EDC_BFF_AUTH_MODE=jwt`, the BFF doesn't start when a proxy sets a flag without its roles. With `CX_EDC_BFF_AUTH_MODE=none` there are no users and the flags alone decide, so every client that reaches the BFF can write once a flag is set. Roles that are set are ignored then.

The proxy status reports `managementWritesAllowed` and `dataPushAllowed` for the user who asks: the flag, and with `jwt` one of its roles. The Eclipse Dataspace Connector module reads them: it offers create, edit and delete only when management writes are allowed and shows a lock with the reason otherwise, and it disables Send Data, with the reason as tooltip, when pushing isn't allowed.

Resource IDs containing `/` are refused with `400 EDC_ID_NOT_ADDRESSABLE`, also when creating a resource: Jetty in the EDC refuses an encoded `/` (`%2F`) in the request path, so such a resource could not be deleted (or, for a policy, updated) through the Management API.

## 6. Configuration Reference

The BFF reads environment variables. Variables named `CX_EDC_DEFAULT_*` configure the proxy `default`; the others apply to the whole BFF or to every proxy. For more than one proxy, see [Multiple proxies](#multiple-proxies): the column *JSON field* names the matching field there.

### Authentication

| Variable | Default | Purpose |
| --- | --- | --- |
| `CX_EDC_BFF_AUTH_MODE` | `jwt` | `jwt` or `none`, see [Auth modes](#auth-modes). |
| `CX_EDC_BFF_AUTH_JWKS_URL` | | URL of the identity provider's signing keys. Required with `jwt`. Tokens must be signed with RS256. |
| `CX_EDC_BFF_AUTH_ISSUER` | | When set, the `iss` claim of the token must match it. |
| `CX_EDC_BFF_AUTH_AUDIENCE` | | When set, the `aud` claim of the token must contain it. |
| `CX_EDC_BFF_AUTH_CLIENT_ID` | `CX_EDC_BFF_AUTH_AUDIENCE` | The client whose roles in `resource_access` count as roles of the user. When neither is set, only the `roles` and `realm_access.roles` claims count. |
| `CX_EDC_BFF_REQUIRED_ROLES` | | Comma-separated roles: every request, to every proxy, needs one of them. When unset, every valid token is accepted. Writes need a role per proxy as well, see [Writes](#writes). |

### EDC connection of the default proxy

| Variable | JSON field | Default | Purpose |
| --- | --- | --- | --- |
| `CX_EDC_DEFAULT_MANAGEMENT_URL` | `managementUrl` | | Server-side consumer EDC Management API URL. Required. |
| `CX_EDC_DEFAULT_API_KEY` | `apiKey` | | Server-side EDC Management API key. Required. |
| `CX_EDC_DEFAULT_API_KEY_HEADER` | `apiKeyHeader` | `X-Api-Key` | API key header. |
| `CX_EDC_DEFAULT_PARTICIPANT_ID` | `participantId` | | Own participant ID, shown in the status. |
| `CX_EDC_DEFAULT_DSP_ENDPOINT` | `dspEndpoint` | | Own DSP endpoint. The BFF reads its DSP versions to pick one the own connector speaks, see [9. Supported Tractus-X EDC Versions](#9-supported-tractus-x-edc-versions). |
| `CX_EDC_DEFAULT_DATA_PLANE_PROXY_URL` | `dataPlaneProxyUrl` | | Data plane proxy metadata for later phases. |

### Access of the default proxy

| Variable | JSON field | Default | Purpose |
| --- | --- | --- | --- |
| `CX_EDC_DEFAULT_READ_ROLES` | `readRoles` | | Comma-separated roles (a list in JSON), one of which a user needs for any request to the proxy, with `jwt`. When unset, every user who passes the token checks may use the proxy. Ignored with `none`. |
| `CX_EDC_DEFAULT_ALLOW_MANAGEMENT_WRITES` | `allowManagementWrites` | `false` | `true` allows creating, updating and deleting assets, policies and contracts, in every auth mode. |
| `CX_EDC_DEFAULT_MANAGEMENT_WRITE_ROLES` | `managementWriteRoles` | | Comma-separated roles (a list in JSON), one of which a user needs for management writes. Required with `jwt` when management writes are allowed, ignored with `none`. |
| `CX_EDC_DEFAULT_ALLOW_DATA_PUSH` | `allowDataPush` | `false` | `true` allows sending data to the push assets of partner connectors, in every auth mode. |
| `CX_EDC_DEFAULT_DATA_PUSH_ROLES` | `dataPushRoles` | | Comma-separated roles (a list in JSON), one of which a user needs to send data. Required with `jwt` when data push is allowed, ignored with `none`. |

### Allowlists of every proxy

The addresses in these variables are added to the list of every proxy.

| Variable | JSON field | Default | Purpose |
| --- | --- | --- | --- |
| `CX_EDC_ALLOWED_COUNTER_PARTY_ADDRESSES` | `allowedCounterPartyAddresses` | | Comma-separated provider DSP endpoint prefixes or `*`. Without it, no partner is reached. |
| `CX_EDC_ALLOWED_DATA_PLANE_ADDRESSES` | `allowedDataPlaneAddresses` | | Comma-separated provider data plane endpoint prefixes or `*`. Without it, no data plane is reached. |
| `CX_EDC_ALLOW_INSECURE_COUNTER_PARTY_ADDRESSES` | `allowInsecureCounterPartyAddresses` | `false` | Allows `http://` counterparty and data plane addresses for local testing. `true` in the variable or the JSON field allows them. |

### Timeouts and polling of every proxy

The variables set the value for every proxy; a JSON field of a proxy overrides it.

| Variable | JSON field | Default | Purpose |
| --- | --- | --- | --- |
| `CX_EDC_REQUEST_TIMEOUT_MS` | `requestTimeoutMs` | `30000` | Upstream EDC and data plane request timeout, 1000 to 120000. |
| `CX_EDC_EDR_POLLING_ATTEMPTS` | `edrPollingAttempts` | `30` | EDR polling attempts, 1 to 120. |
| `CX_EDC_EDR_POLLING_INTERVAL_MS` | `edrPollingIntervalMs` | `2000` | Delay between EDR polling attempts in milliseconds, 250 to 30000. |

The BFF answers a data transfer (`data/fetch`, `data/push`, DTR and Submodel requests) only once the contract
negotiation, the EDR polling and the data plane request are done: with the defaults, the EDR polling alone can take
about a minute. The BFF location in the web UI's `nginx.conf` therefore sets `proxy_read_timeout 300s`. If you raise
the polling or the request timeout, or run the BFF behind another proxy or ingress, set its read timeout above the
longest transfer as well.

`data/fetch` and `data/push` first look for an EDR your EDC already holds for the asset and partner (`POST /v3/edrs/request`
by `assetId` and `providerId`, newest first) and negotiate only if none of them can be refreshed anymore, e.g. after
the partner terminated its transfer process. Every negotiation adds a contract agreement on both connectors, and the
partner can't delete an asset that has one. The EDR names the partner by its BPN only: if one partner runs several
connectors offering the same asset ID, an EDR of another of its connectors may be reused. EDRs that name another asset
or partner, or none, are skipped. If your EDC refuses the lookup, e.g. as it doesn't know the filter or the sort, the
BFF negotiates and logs `EDR lookup of EDC proxy "<id>" failed (…), negotiating the asset instead`: then every transfer
adds a contract agreement.

When the client closes the connection before the answer, e.g. because a proxy timed out, the BFF stops the transfer:
it polls no more and sends nothing more to the EDC or the data plane. A push that was already posted to the data plane
may still reach the partner, so the UI says so when a push gets no answer. A catalog request stops the same way, with
its lookup of the partner's DSP versions.

The asset type filters *Push Asset*, *Digital Product Passport*, *Asset Administration Shell* and *Submodel* have no
`querySpec`, so the UI evaluates them in the browser: it requests the Assets or the partner's catalog in up to 10
pages of 500 entries at a time, until a page of the list is full. For each catalog request, the partner evaluates its
policies for every dataset. After 3 such batches in a row without a match, up to 15,000 entries, the list stops
loading by itself and offers *Load more*. A reload or another filter stops the requests of the previous list before
its next one.

### Server and network

| Variable | Default | Purpose |
| --- | --- | --- |
| `CX_EDC_BFF_PORT` | `3001` | BFF port. |
| `CX_EDC_PROXY_CONFIG_FILE`, `CX_EDC_PROXY_CONFIG_JSON` | | Proxy configuration as a JSON file or inline JSON, see [Multiple proxies](#multiple-proxies). |
| `NODE_USE_ENV_PROXY` | | Set to `1` before Node.js starts to opt in to `HTTP_PROXY`/`HTTPS_PROXY`/`NO_PROXY` and their lowercase equivalents for outgoing EDC requests. Local commands, VS Code, and container images leave proxy support disabled by default. |
| `CX_EDC_BFF_ENABLED` | `false` | UI container: `true` starts the BFF inside the UI container. |
| `CX_EDC_BFF_UPSTREAM_URL` | Vite: `http://localhost:3001`; UI container: `http://127.0.0.1:<CX_EDC_BFF_PORT>` with `CX_EDC_BFF_ENABLED=true`, otherwise `http://catena-x-edc-bff:3001` | UI side: where Vite or the UI container forwards `/api/catena-x/edc/...`. |

### Multiple proxies

For more than one EDC, or to separate tenants, configure the proxies as JSON: in a file named by `CX_EDC_PROXY_CONFIG_FILE`, or inline in `CX_EDC_PROXY_CONFIG_JSON`. Each entry takes the JSON fields of the tables above, and the infrastructure's `catenaX.edc.proxyId` selects one of them. The BFF doesn't start with a field it doesn't know, e.g. `readrole`, or a value of the wrong type: roles and addresses take a string or a list of strings, flags `true` or `false`, timeouts and polling values an integer. A typo must not leave a proxy open to every user.

The `CX_EDC_DEFAULT_*` variables that are set override the matching fields of the entry `default`, e.g. `CX_EDC_DEFAULT_ALLOW_MANAGEMENT_WRITES`. Without an entry `default`, they create one together with `CX_EDC_DEFAULT_MANAGEMENT_URL` or `CX_EDC_DEFAULT_API_KEY`.

#### Example: two tenants

Two tenants, each with their own EDC. Every user reaches only the EDC of their tenant, and in tenant A some users may also create, update and delete assets, policies and contracts.

`edc-proxies.json`:

```json
{
  "proxies": {
    "tenant-a": {
      "managementUrl": "https://edc-a.example.test/management",
      "apiKey": "<TENANT_A_MANAGEMENT_API_KEY>",
      "participantId": "<TENANT_A_PARTICIPANT_ID>",
      "allowedCounterPartyAddresses": ["https://partner-a.example.test/api/v1/dsp"],
      "allowedDataPlaneAddresses": ["https://partner-a-dataplane.example.test/api/public"],
      "readRoles": ["tenant-a"],
      "allowManagementWrites": true,
      "managementWriteRoles": ["tenant-a-admin"]
    },
    "tenant-b": {
      "managementUrl": "https://edc-b.example.test/management",
      "apiKey": "<TENANT_B_MANAGEMENT_API_KEY>",
      "participantId": "<TENANT_B_PARTICIPANT_ID>",
      "allowedCounterPartyAddresses": ["https://partner-b.example.test/api/v1/dsp"],
      "allowedDataPlaneAddresses": ["https://partner-b-dataplane.example.test/api/public"],
      "readRoles": ["tenant-b"]
    }
  }
}
```

Environment of the BFF:

```bash
CX_EDC_BFF_AUTH_MODE=jwt
CX_EDC_BFF_AUTH_JWKS_URL=https://identity.example.test/realms/catena-x/protocol/openid-connect/certs
CX_EDC_BFF_AUTH_ISSUER=https://identity.example.test/realms/catena-x
CX_EDC_BFF_AUTH_AUDIENCE=basyx-aas-web-ui
CX_EDC_PROXY_CONFIG_FILE=/config/edc-proxies.json
```

Leave out the `CX_EDC_DEFAULT_*` variables: `CX_EDC_DEFAULT_MANAGEMENT_URL` or `CX_EDC_DEFAULT_API_KEY` would add a proxy `default` without `readRoles`, which every user could use. Leave out `CX_EDC_ALLOWED_*` as well, as they would add their addresses to both tenants.

`basyx-infra.yml`, one infrastructure per tenant, both with sign-in:

```yaml
infrastructures:
  default: tenant-a

  tenant-a:
    name: Tenant A
    template: catena-x
    components: {}
    catenaX:
      accessMode: edc
      edc:
        proxyId: tenant-a
    security:
      type: oauth2
      config:
        flow: auth_code
        issuer: "https://identity.example.test/realms/catena-x"
        clientId: "basyx-aas-web-ui"
        scope: "openid profile email"

  tenant-b:
    name: Tenant B
    template: catena-x
    components: {}
    catenaX:
      accessMode: edc
      edc:
        proxyId: tenant-b
    security:
      type: oauth2
      config:
        flow: auth_code
        issuer: "https://identity.example.test/realms/catena-x"
        clientId: "basyx-aas-web-ui"
        scope: "openid profile email"
```

With these files:

| User's roles | Tenant A | Tenant B |
| --- | --- | --- |
| `tenant-a` | browse | `403 EDC_PROXY_READ_ROLE_MISSING` |
| `tenant-a`, `tenant-a-admin` | browse, create, update and delete | `403 EDC_PROXY_READ_ROLE_MISSING` |
| `tenant-b` | `403 EDC_PROXY_READ_ROLE_MISSING` | browse |
| `tenant-a-admin` only | `403 EDC_PROXY_READ_ROLE_MISSING`: a write role doesn't replace the read role | `403 EDC_PROXY_READ_ROLE_MISSING` |

Every user sees both infrastructures in the UI; the BFF refuses the one of the other tenant. `CX_EDC_BFF_REQUIRED_ROLES` isn't needed here, as the read roles already decide who may use which EDC.

To run this with the [CatenaXplorer EDC Standalone](../examples/CatenaXplorerEdcStandalone/README.md) example, mount the JSON file into the container and replace the `CX_EDC_DEFAULT_*` and `CX_EDC_ALLOWED_*` lines of its `docker-compose.yml`, which it requires, with `CX_EDC_PROXY_CONFIG_FILE`:

```yaml
    volumes:
      - ./basyx-infra.yml:/basyx-infra.yml:ro
      - ./edc-proxies.json:/config/edc-proxies.json:ro
    environment:
      # … the other variables of the example, without CX_EDC_DEFAULT_* and CX_EDC_ALLOWED_*
      CX_EDC_PROXY_CONFIG_FILE: /config/edc-proxies.json
```

## 7. Secrets in Assets

Asset queries never return the secrets of a data address, e.g. `authCode`, `oauth2:clientSecret` or the values of `header:*` properties, nor secret-like values in the private properties of an asset, also nested ones (e.g. `apiKey`, `password`, `token`). The BFF replaces them with `<redacted>`. Names of secrets in the EDC vault, such as `secretName` or `oauth2:clientSecretKey`, and URLs stay visible.

When an asset is updated with `<redacted>` still in place, the BFF takes the stored secret from the EDC. It does so only while the asset has the `@context` of the stored asset, as asset queries return it, and no `@context` below the top level: the context decides what the property names mean, so another one could e.g. map `apiKey` to `baseUrl`. In the data address it does so only while the rest of the data address is unchanged: a new `baseUrl`, any other changed property or a renamed, added or removed secret needs the secret to be entered again, so a stored secret never goes to a new target. In the private properties, which the EDC sends nowhere, it takes the stored secret at the same path. A placeholder the BFF can't resolve, also in a new asset, is refused with `400 EDC_REDACTED_SECRET`.

## 8. Troubleshooting

Every error answer of the BFF is JSON with `error`, `status` and `code`, and often `details` that say how to fix it.

### The BFF doesn't start

The BFF prints the reason and exits. In the UI container, `docker compose logs` shows it.

| Message | Fix |
| --- | --- |
| `CX_EDC_BFF_AUTH_JWKS_URL is required when CX_EDC_BFF_AUTH_MODE=jwt` | Set the JWKS URL, or `CX_EDC_BFF_AUTH_MODE=none` for local development. The auth mode defaults to `jwt`. |
| `CX_EDC_BFF_AUTH_MODE must be "jwt" or "none"` | Fix the value. |
| `EDC proxy "<id>" sets allowManagementWrites without managementWriteRoles, …` (or `allowDataPush` without `dataPushRoles`) | Set the roles of the proxy, or set the flag to `false`. See [Writes](#writes). |
| `EDC proxy "<id>" has the unknown key "<key>". Known keys: …` | Fix the spelling of the field in `CX_EDC_PROXY_CONFIG_*`, or remove it, e.g. a comment field. |
| `EDC proxy "<id>" sets <key> to <value>, but it must be …` | Fix the value in `CX_EDC_PROXY_CONFIG_*`, or the matching `CX_EDC_DEFAULT_*` variable for the default proxy. |

The BFF starts, but warns about a configuration that can't work:

| Warning | Fix |
| --- | --- |
| `EDC proxy "<id>" has no data plane allowlist, …` | Set `CX_EDC_ALLOWED_DATA_PLANE_ADDRESSES` or `allowedDataPlaneAddresses` of the proxy. Without it, every DTR, Submodel and data transfer request of the proxy fails with `502 DATA_PLANE_ADDRESS_NOT_ALLOWED`. |
| `EDC proxy "<id>" sets allowManagementWrites with CX_EDC_BFF_AUTH_MODE=none, …` (or `allowDataPush`) | Every client that reaches the BFF may write through the proxy. Use `CX_EDC_BFF_AUTH_MODE=jwt` with roles, see [Writes](#writes), or set the flag to `false`. Expected in local development, e.g. with the VS Code launch configuration. |

### Requests fail

| Status | `code` or `error` | Cause | Fix |
| --- | --- | --- | --- |
| 401 | `MISSING_BEARER_TOKEN` | Auth mode `jwt`, but the UI sends no token. | Set the `security` of the infrastructure to `oauth2`, see [Auth modes](#auth-modes). |
| 401 | `JWT_EXPIRED`, `JWT_EXPIRATION_MISSING`, `JWT_NOT_ACTIVE_YET`, `INVALID_JWT_FORMAT`, `UNSUPPORTED_JWT_HEADER`, `JWT_SIGNING_KEY_NOT_FOUND`, `INVALID_JWT_SIGNATURE` | The token is not accepted. A token without `exp` is never accepted. The BFF fetches the JWKS at most every 30 s, so a new signing key can take up to 30 s to be accepted. It fetches the JWKS again after 10 min, without making requests wait for it: a key the identity provider removed is refused once that fetch is done. | Sign in again. Check that `CX_EDC_BFF_AUTH_JWKS_URL` belongs to the identity provider of the UI and that it signs with RS256. |
| 401 | `JWT_ISSUER_MISMATCH`, `JWT_AUDIENCE_MISMATCH` | `iss` or `aud` of the token differ. The UI asks the user to sign in again, which doesn't help. | Check `CX_EDC_BFF_AUTH_ISSUER` and `CX_EDC_BFF_AUTH_AUDIENCE` against the value the BFF logs for the token. |
| 403 | `JWT_ROLE_MISSING` | The token has none of `CX_EDC_BFF_REQUIRED_ROLES`. | Assign one of them to the user, as a realm role or a role of `CX_EDC_BFF_AUTH_CLIENT_ID`: roles of other clients and scopes don't count, see [Auth modes](#auth-modes). |
| 403 | `EDC_PROXY_READ_ROLE_MISSING` | The proxy has `readRoles`, and the user has none of them. With `jwt`, also a proxy that doesn't exist, so users can't find out which proxy IDs do. | Assign one of the proxy's `readRoles` to the user, or select the infrastructure of another proxy. Check that `catenaX.edc.proxyId` in `basyx-infra.yml` names a proxy of the BFF. |
| 403 | `EDC_MANAGEMENT_WRITES_DISABLED`, `EDC_DATA_PUSH_DISABLED` | The write is not allowed for this proxy. | Set `allowManagementWrites` or `allowDataPush`, see [Writes](#writes). |
| 403 | `EDC_MANAGEMENT_WRITE_ROLE_MISSING`, `EDC_DATA_PUSH_ROLE_MISSING` | The write is allowed, but the user has none of the proxy's roles for it. | Assign one of `managementWriteRoles` or `dataPushRoles` to the user. |
| 400 | `EDC_COUNTER_PARTY_ADDRESS_NOT_ALLOWED` | The partner's DSP endpoint is not on the allowlist. | Add its prefix to `CX_EDC_ALLOWED_COUNTER_PARTY_ADDRESSES`. |
| 404 | Body with `"configured": false` | Auth mode `none`: no proxy with the `proxyId` of the infrastructure. | Match `catenaX.edc.proxyId` in `basyx-infra.yml` to a proxy of the BFF. |
| 500 | `Could not fetch JWKS: …`, `Could not parse JWKS` | The BFF can't load the signing keys, e.g. the identity provider doesn't answer within 10 s, or its answer holds no list of keys. It tries again at most every 30 s, and answers with the same error until then. Signing keys it fetched before stay in use while it can't fetch them, and the BFF logs `JWKS refresh from … failed: …`. | Check `CX_EDC_BFF_AUTH_JWKS_URL` and that the BFF can reach it. |
| 502 | `EDC_MANAGEMENT_API_UNAUTHORIZED` | The EDC answered the Management API request with 401 or 403. The BFF doesn't pass these on, as the UI would ask the user to sign in again. | Check the API key of the proxy and its header (`CX_EDC_DEFAULT_API_KEY`, `CX_EDC_DEFAULT_API_KEY_HEADER`). |
| 502 | `DATA_PLANE_ADDRESS_NOT_ALLOWED` | The partner's data plane is not on the allowlist. | Add the origin named in `details` to `CX_EDC_ALLOWED_DATA_PLANE_ADDRESSES`. |
| 502 | `DATA_PLANE_REDIRECT_REFUSED` | The partner's data plane redirected. | Ask the partner for the final data plane address. |
| 503 | `EDC proxy is not fully configured` | The proxy has no Management URL or API key. | Set both. |
| 504 | `EDC EDR was not available before polling timed out` | The contract negotiation didn't produce an EDR in time. | Check the policies of the partner's catalog and the EDC logs, or raise `CX_EDC_EDR_POLLING_ATTEMPTS`. |
| 504 | `EDC_REQUEST_TIMEOUT` | The EDC or data plane didn't answer in time. | Raise `CX_EDC_REQUEST_TIMEOUT_MS` or check the network. |

## 9. Supported Tractus-X EDC Versions

The BFF works with Tractus-X EDC **0.12.x and 0.13.x**. This was checked against the OpenAPI specs and the release
branches of [tractusx-edc](https://github.com/eclipse-tractusx/tractusx-edc).

| Endpoint used by the BFF | Available in |
| --- | --- |
| `/v3/assets`, `/v3/policydefinitions`, `/v3/contractdefinitions` | 0.8.0–0.13.0, deprecated in 0.13.0 |
| `/v3/catalog/request` | 0.8.0–0.13.0, deprecated in 0.13.0 |
| `/v3/edrs`, `/v3/edrs/request`, `/v3/edrs/{id}/dataaddress` | 0.8.0–0.13.0 |
| `/v4alpha/connectordiscovery/dspversionparams` | from 0.11.0, deprecated in 0.13.0 |
| `/v4alpha/connectordiscovery/connectors` | from 0.12.0, deprecated in 0.13.0 |

Older versions miss parts of the connector discovery, and versions before 0.11 do not support DSP 2025-1 or the
Catena-X 2025/9 policy context the policy templates use.

**Partner connectors** are asked which DSP versions they speak. Before a catalog or contract request, the BFF reads
`/.well-known/dspace-version` below the partner's DSP address (DSP 2025-1, Exposure of Versions), e.g.
`https://partner.test/api/v1/dsp/.well-known/dspace-version`, and picks the newest version that the own connector
lists at its `dspEndpoint` as well, with 2024/1 below 0.8 (see below). It sends the requests to the version's path with its protocol, e.g.
`https://partner.test/api/v1/dsp/2025-1` with `dataspace-protocol-http:2025-1`, or
`https://partner.test/api/v1/dsp` with `dataspace-protocol-http` for DSP 0.8.

- The lookup goes through `CX_EDC_ALLOWED_COUNTER_PARTY_ADDRESSES`, ends after `CX_EDC_REQUEST_TIMEOUT_MS` and
  doesn't follow redirects.
- A partner address with a version path, e.g. `…/api/v1/dsp/2025-1` or `…/api/v1/dsp/v0.8`, works as well: the BFF
  looks for the versions up to two path segments above it.
- Without `dspEndpoint`, or if the own connector doesn't answer, every version of the partner counts.
- Without a usable answer of the partner, the BFF tries DSP 2025-1 and, if the catalog request fails, DSP 0.8. For
  2025-1 it adds `/2025-1` to the path of the address, e.g. `https://partner.test/api/v1/dsp?tenant=a` becomes
  `https://partner.test/api/v1/dsp/2025-1?tenant=a`; for 0.8 it takes the address as it is. A version path at the end
  of the address (`/2025-1`, `/2024/1` or `/v0.8`) is removed first, and a version whose address is then off the
  allowlist isn't tried, so allow the address without version path. DSP 2024/1 isn't tried, as tractusx-edc speaks it
  only next to 0.8. The version that answered is used for the contract request and kept like a listed one. Only a
  failure that shows the version isn't spoken leads to 0.8: the own EDC has no dispatcher for it (`No provider
  dispatcher registered for protocol`), or the partner answers `404 Not Found`. Other failures, e.g. a missing
  credential, an unreachable partner or a DSP error, are returned at once.
- The answers are cached per proxy for 10 minutes, a failed lookup for 1 minute.

The BFF prefers DSP 0.8 to 2024/1 and takes 2024/1 only if it is the one version both connectors list: tractusx-edc
0.10 lists DSP 0.8 and 2024/1, but can't read the tokens of 0.11 in DSP 2024/1 (`Invalid JWS header`), so a consumer
EDC on 0.11 reaches partners on 0.10 with DSP 0.8, and connectors on 0.10 reach each other with DSP 0.8 as well.
A consumer EDC on 0.13.0 reads the catalog of a partner on 0.10 with DSP 0.8, but its contract negotiations end in
`TERMINATED`: it rejects the agreement of 0.10, which carries `odrl:assigner` and `odrl:assignee` without `@id`.

Between 0.12.x and 0.13.0 the request bodies of all endpoints above
are the same, and the policy validation for `/v3/policydefinitions` is unchanged.

0.13.0 also serves the connector discovery under `/v3/connectordiscovery` and marks `/v4alpha` as deprecated, to be
removed in a future release. `/v4alpha` still works on 0.13.0 and on the tractusx-edc `main` branch (0.14.0-SNAPSHOT),
so the BFF keeps using it.

The BFF therefore has no setting for the EDC version. A per-proxy version setting was tried and dropped, because it had
no effect yet. Add one when a supported version needs different paths or request bodies (for example once `/v4alpha`
is removed), or when the UI needs the version (for example for version-specific policy templates). Accept unknown
versions with a warning then, instead of refusing to start, so that an EDC upgrade does not stop the BFF.

## 10. Upgrading

### From a version before the EDC module

The Eclipse Dataspace Connector module ([#1286](https://github.com/eclipse-basyx/basyx-aas-web-ui/pull/1286)) changes
how the BFF reaches partners and their data planes. Before upgrading a BFF that serves the CatenaXplorer:

1. **Set `CX_EDC_ALLOWED_DATA_PLANE_ADDRESSES`**, e.g. to the public data plane endpoints of your partners
   (`https://partner-dataplane.example.com/api/public`). It has no default and doesn't inherit from
   `CX_EDC_ALLOWED_COUNTER_PARTY_ADDRESSES`. Without it, every DTR descriptor, Submodel and data transfer fails with
   `502 DATA_PLANE_ADDRESS_NOT_ALLOWED`, and the BFF warns about each such proxy at startup. With
   `CX_EDC_PROXY_CONFIG_*`, `allowedDataPlaneAddresses` of a proxy adds to the variable.
2. **Check the DSP versions of your partners.** The BFF picks the DSP version from the partner's
   `/.well-known/dspace-version` and falls back to DSP 2025-1, then 0.8, and a `protocol` in a request is ignored. Set
   `dspEndpoint` of each proxy, so the BFF picks only versions the own connector speaks. See
   [9. Supported Tractus-X EDC Versions](#9-supported-tractus-x-edc-versions).
3. **Use `http:` or `https:` addresses.** `CX_EDC_ALLOW_INSECURE_COUNTER_PARTY_ADDRESSES` used to let any scheme
   through. Now it allows only `http:` besides `https:`, for DSP and data plane addresses alike.
4. **Check the `default` entry of `CX_EDC_PROXY_CONFIG_*`**, if you combine it with `CX_EDC_DEFAULT_*` variables.
   The variables that are set now override only their own fields of the entry, and blank ones are ignored. Before,
   setting `CX_EDC_DEFAULT_MANAGEMENT_URL` or `CX_EDC_DEFAULT_API_KEY` cleared the entry's other fields.
5. **Check where your users get `CX_EDC_BFF_REQUIRED_ROLES` from**, with `jwt`. Only the `roles` and
   `realm_access.roles` claims and the roles of `CX_EDC_BFF_AUTH_CLIENT_ID` (by default `CX_EDC_BFF_AUTH_AUDIENCE`)
   count now. Before, the roles of every client and the `scope` of the token counted as well. A user who had a
   required role only as a scope or as a role of another client gets `403` after the upgrade: assign it as a realm
   role or as a role of that client, or set `CX_EDC_BFF_AUTH_CLIENT_ID` to the client that holds it.
6. **Check the fields of `CX_EDC_PROXY_CONFIG_*`.** The BFF now refuses to start with a field it doesn't know, e.g. a
   comment field or a typo, or a value of the wrong type, e.g. a number as role or `yes` as flag. Before, it ignored
   them. The error names the proxy and the field, see [The BFF doesn't start](#the-bff-doesnt-start).

The BFF also refuses more than before. Callers other than the UI may notice:

| Change | Answer |
| --- | --- |
| `catalog` accepts only the search by ID and the asset type filter of the UI, no free `querySpec`. The CatenaXplorer sends none. | `400 EDC_QUERY_SPEC_UNSUPPORTED` |
| A data plane that redirects is not followed. | `502 DATA_PLANE_REDIRECT_REFUSED` |
| Responses of the EDC and of a data plane are read up to 16 MiB. | `502 EDC_RESPONSE_TOO_LARGE`, `502 DATA_PLANE_RESPONSE_TOO_LARGE` |
| A data plane response has to be text, e.g. JSON: in the charset of its `Content-Type`, and UTF-8 without one. | `502 DATA_PLANE_RESPONSE_NOT_TEXT` |
| With `CX_EDC_BFF_AUTH_MODE=jwt`, a proxy ID the BFF doesn't know gets the same answer as a proxy the user may not read, no longer `404`. | `403 EDC_PROXY_READ_ROLE_MISSING` |
| A 401 or 403 of the EDC Management API, e.g. for a wrong API key, is no longer passed on, as the UI would ask the user to sign in again. | `502 EDC_MANAGEMENT_API_UNAUTHORIZED` |

The module's writes and data pushes are off by default and need no change when upgrading. To use them, see
[Writes](#writes).

### From v2-261215

With `CX_EDC_BFF_AUTH_MODE=jwt`, the BFF checks tokens more strictly
([#1697](https://github.com/eclipse-basyx/basyx-aas-web-ui/issues/1697)). The UI needs no change, as the tokens of
common identity providers, e.g. Keycloak, carry `exp`. Callers other than the UI may notice:

| Change | Answer |
| --- | --- |
| A token without `exp`, or with an `exp` that is no number, is refused. Before, it never expired. | `401 JWT_EXPIRATION_MISSING` |
| A token of another issuer or for another audience is not authenticated. Before, it got `403`. | `401 JWT_ISSUER_MISMATCH`, `401 JWT_AUDIENCE_MISMATCH` |
| The BFF fetches the JWKS at most every 30 s. Before, every token with a signing key ID that wasn't in the cached JWKS fetched it again, and so did every request while the JWKS couldn't be fetched. After a key rotation, tokens with the new key can get `401` for up to 30 s. | `401 JWT_SIGNING_KEY_NOT_FOUND`, `500 Could not fetch JWKS: …` |
| The BFF fetches the JWKS again after 10 min. Before, it kept the keys until it restarted, so a key the identity provider removed was still accepted. | `401 JWT_SIGNING_KEY_NOT_FOUND` |
