# Catena-X EDC BFF Local Development

This guide explains how to run the Catena-X EDC backend-for-frontend (BFF) locally while using the Vite dev server for the BaSyx AAS Web UI.

The important security rule is: the browser only knows an EDC `proxyId`. The EDC Management API URL and `x-api-key` stay in the local BFF process.

Local BFF development requires Node.js 24 LTS. Native environment proxy support is disabled by default. Enable it explicitly only when outgoing EDC requests must use an `HTTP_PROXY` or `HTTPS_PROXY`.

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

Only `proxyId` and optional UI defaults belong in this file. Do not add the EDC Management API URL or API key here.

## 2. Run the BFF

From `aas-web-ui`, build the BFF once:

```bash
pnpm bff:build
```

Start it with local development auth disabled:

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

The data plane allowlist is separate because the provider names its data plane in the EDR, usually on another host or path than its DSP endpoint. Without it, the BFF reaches no data plane: loading DTR descriptors, Submodels and data, and sending data, fail with `403 DATA_PLANE_ADDRESS_NOT_ALLOWED`. The error names the refused origin. Redirects of a data plane are not followed: they fail with `502 DATA_PLANE_REDIRECT_REFUSED`, which names the origin of the data plane and of the redirect target.

The wildcards are convenient for local testing, but avoid them for shared or production-like environments.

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

## 5. Useful BFF Environment Variables

| Variable | Purpose |
| --- | --- |
| `CX_EDC_BFF_PORT` | BFF port, default `3001`. |
| `CX_EDC_BFF_AUTH_MODE` | `jwt` or `none`. Use `none` for local unauthenticated dev. |
| `CX_EDC_BFF_AUTH_JWKS_URL` | Required when `CX_EDC_BFF_AUTH_MODE=jwt`. |
| `CX_EDC_BFF_AUTH_ISSUER` | Optional JWT issuer check. |
| `CX_EDC_BFF_AUTH_AUDIENCE` | Optional JWT audience check. |
| `CX_EDC_BFF_REQUIRED_ROLES` | Comma-separated roles/scopes: every request, to every proxy, needs one of them. Writes need a role per proxy as well, see [Writes](#writes). |
| `CX_EDC_DEFAULT_MANAGEMENT_URL` | Server-side consumer EDC Management API URL. |
| `CX_EDC_DEFAULT_API_KEY` | Server-side EDC Management API key. |
| `CX_EDC_DEFAULT_API_KEY_HEADER` | API key header, default `X-Api-Key`. |
| `CX_EDC_DEFAULT_PARTICIPANT_ID` | Optional own participant ID shown in status. |
| `CX_EDC_DEFAULT_DSP_ENDPOINT` | Optional own DSP endpoint metadata. |
| `CX_EDC_DEFAULT_DATA_PLANE_PROXY_URL` | Optional data plane proxy metadata for later phases. |
| `CX_EDC_ALLOWED_COUNTER_PARTY_ADDRESSES` | Comma-separated provider DSP endpoint prefixes or `*`. |
| `CX_EDC_ALLOWED_DATA_PLANE_ADDRESSES` | Comma-separated provider data plane endpoint prefixes or `*`. No default: without it, no data plane is reached. |
| `CX_EDC_ALLOW_INSECURE_COUNTER_PARTY_ADDRESSES` | Allows `http://` counterparty and data plane addresses for local testing. |
| `CX_EDC_DEFAULT_ALLOW_MANAGEMENT_WRITES` | Set to `true` to allow creating, updating and deleting assets, policies and contracts through the default proxy. Default `false`, in every auth mode. |
| `CX_EDC_DEFAULT_MANAGEMENT_WRITE_ROLES` | Comma-separated roles/scopes, one of which a user needs for management writes through the default proxy. Required with `CX_EDC_BFF_AUTH_MODE=jwt` when management writes are allowed. |
| `CX_EDC_DEFAULT_ALLOW_DATA_PUSH` | Set to `true` to allow sending data to the push assets of partner connectors through the default proxy. Default `false`, in every auth mode. |
| `CX_EDC_DEFAULT_DATA_PUSH_ROLES` | Comma-separated roles/scopes, one of which a user needs to send data through the default proxy. Required with `CX_EDC_BFF_AUTH_MODE=jwt` when data push is allowed. |
| `CX_EDC_REQUEST_TIMEOUT_MS` | Upstream EDC request timeout, default `30000`. |
| `CX_EDC_EDR_POLLING_ATTEMPTS` | EDR polling attempts, default `30`. |
| `CX_EDC_EDR_POLLING_INTERVAL_MS` | Delay between EDR polling attempts in milliseconds, default `2000`. |
| `NODE_USE_ENV_PROXY` | Set to `1` before Node.js starts to opt in to `HTTP_PROXY`/`HTTPS_PROXY`/`NO_PROXY` and their lowercase equivalents for outgoing EDC requests. Local commands, VS Code, and container images leave proxy support disabled by default. |

For multiple proxy IDs, use `CX_EDC_PROXY_CONFIG_JSON` or `CX_EDC_PROXY_CONFIG_FILE`:

```json
{
  "proxies": {
    "default": {
      "managementUrl": "http://localhost:8182/management",
      "apiKey": "<EDC_MANAGEMENT_API_KEY>",
      "allowedCounterPartyAddresses": ["https://counterparty-dsp.test/api/v1/dsp"],
      "allowedDataPlaneAddresses": ["https://counterparty-dataplane.test/api/public"],
      "allowManagementWrites": true,
      "managementWriteRoles": ["edc-admin"],
      "allowDataPush": true,
      "dataPushRoles": ["edc-admin"]
    },
    "partner-test": {
      "managementUrl": "https://consumer-test.example/management",
      "apiKey": "<EDC_MANAGEMENT_API_KEY>",
      "participantId": "TEST_PARTICIPANT_ID"
    }
  }
}
```

The infrastructure `catenaX.edc.proxyId` selects one of these server-side proxy entries. The `CX_EDC_DEFAULT_*` variables that are set override the matching fields of the `default` entry, e.g. `CX_EDC_DEFAULT_ALLOW_MANAGEMENT_WRITES`; without a `default` entry they create one only together with `CX_EDC_DEFAULT_MANAGEMENT_URL` or `CX_EDC_DEFAULT_API_KEY`.

### Writes

Reading the catalog, the DTR and Submodels and fetching data works with every configured proxy. Two kinds of writes are disabled by default, in every auth mode, and are allowed per proxy. With `CX_EDC_BFF_AUTH_MODE=jwt`, a write also needs one of the proxy's roles for it:

| Write | Flag (variable for the default proxy) | Roles with `jwt` (variable for the default proxy) | Refused with | Why it needs an opt-in |
| --- | --- | --- | --- | --- |
| Creating, updating and deleting assets, policies and contracts | `allowManagementWrites` (`CX_EDC_DEFAULT_ALLOW_MANAGEMENT_WRITES`) | `managementWriteRoles` (`CX_EDC_DEFAULT_MANAGEMENT_WRITE_ROLES`) | `403 EDC_MANAGEMENT_WRITES_DISABLED`, without the role `403 EDC_MANAGEMENT_WRITE_ROLE_MISSING` | The BFF sends these requests with its own Management API key. |
| Sending data to a partner's push asset (`data/push`, up to 16 MB) | `allowDataPush` (`CX_EDC_DEFAULT_ALLOW_DATA_PUSH`) | `dataPushRoles` (`CX_EDC_DEFAULT_DATA_PUSH_ROLES`) | `403 EDC_DATA_PUSH_DISABLED`, without the role `403 EDC_DATA_PUSH_ROLE_MISSING` | The data goes to the partner's system in the name of this connector. |

The flags and the roles are independent: a push is no management write, so neither `allowManagementWrites` nor a management write role allows it. A push is refused before the BFF reads the body or negotiates a contract.

The roles are checked against the proxy in the request path. A user chooses the proxy ID in the browser, so a separate proxy without the flags doesn't keep a user read-only: only the roles do. Like `CX_EDC_BFF_REQUIRED_ROLES`, they match the `roles`, `realm_access.roles` and `resource_access.*.roles` claims and the `scope` of the token. With `CX_EDC_BFF_AUTH_MODE=jwt`, the BFF doesn't start when a proxy sets a flag without its roles. With `CX_EDC_BFF_AUTH_MODE=none` there are no users and the flags alone decide, so every client that reaches the BFF can write once a flag is set. Roles that are set are ignored then. For a complete `jwt` setup with write roles, see [CatenaXplorer EDC Standalone](../examples/CatenaXplorerEdcStandalone/README.md#optional-user-authentication).

The proxy status reports `managementWritesAllowed` and `dataPushAllowed` for the user who asks: the flag, and with `jwt` one of its roles. The Eclipse Dataspace Connector module reads them: it offers create, edit and delete only when management writes are allowed, and disables Send Data, with the reason as tooltip, when pushing isn't allowed.

Resource IDs containing `/` are refused with `400 EDC_ID_NOT_ADDRESSABLE`, also when creating a resource: Jetty in the EDC refuses an encoded `/` (`%2F`) in the request path, so such a resource could not be deleted (or, for a policy, updated) through the Management API.

### Secrets in assets

Asset queries never return the secrets of a data address, e.g. `authCode`, `oauth2:clientSecret` or the values of `header:*` properties, nor secret-like values in the private properties of an asset, also nested ones (e.g. `apiKey`, `password`, `token`). The BFF replaces them with `<redacted>`. Names of secrets in the EDC vault, such as `secretName` or `oauth2:clientSecretKey`, and URLs stay visible.

When an asset is updated with `<redacted>` still in place, the BFF takes the stored secret from the EDC. It does so only while the asset has the `@context` of the stored asset, as asset queries return it, and no `@context` below the top level: the context decides what the property names mean, so another one could e.g. map `apiKey` to `baseUrl`. In the data address it does so only while the rest of the data address is unchanged: a new `baseUrl`, any other changed property or a renamed, added or removed secret needs the secret to be entered again, so a stored secret never goes to a new target. In the private properties, which the EDC sends nowhere, it takes the stored secret at the same path. A placeholder the BFF can't resolve, also in a new asset, is refused with `400 EDC_REDACTED_SECRET`.

## 6. Supported Tractus-X EDC Versions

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

**Partner connectors** have to support DSP 2025-1 as well, i.e. tractusx-edc 0.11 or later (0.12.3 or later is
recommended, as it fixes a security issue). The BFF sends all catalog and contract requests with
`dataspace-protocol-http:2025-1` and adds the version path `/2025-1` to the path of a partner's DSP address, e.g.
`https://partner.test/api/v1/dsp?tenant=a` becomes `https://partner.test/api/v1/dsp/2025-1?tenant=a`. Partners that
only speak DSP 0.8 can't be reached. Between 0.12.x and 0.13.0 the request bodies of all endpoints
above are the same, and the policy validation for `/v3/policydefinitions` is unchanged.

0.13.0 also serves the connector discovery under `/v3/connectordiscovery` and marks `/v4alpha` as deprecated, to be
removed in a future release. `/v4alpha` still works on 0.13.0 and on the tractusx-edc `main` branch (0.14.0-SNAPSHOT),
so the BFF keeps using it.

The BFF therefore has no setting for the EDC version. A per-proxy version setting was tried and dropped, because it had
no effect yet. Add one when a supported version needs different paths or request bodies (for example once `/v4alpha`
is removed), or when the UI needs the version (for example for version-specific policy templates). Accept unknown
versions with a warning then, instead of refusing to start, so that an EDC upgrade does not stop the BFF.
