<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

# CatenaXplorer EDC Standalone Deployment

This example deploys the BaSyx AAS Web UI as an internal Catena-X Explorer for an existing decentralized Catena-X dataspace setup. It is intended for companies that already operate or can access a consumer EDC and want an internal UI for browsing AAS descriptors from partner DTR assets.

The default setup does not require a separate user identity provider for the UI. It assumes the UI is used inside a trusted company network, VPN, or protected platform route. EDC authentication remains server-side and is configured through container environment variables.

## What This Deploys

- One `aas-web-ui` container.
- The UI starts directly on the CatenaXplorer page.
- The same container serves the browser application and runs an internal server-side EDC backend.
- The browser can request AAS descriptors from partner DTR assets through EDC.
- Optionally, the Eclipse Dataspace Connector module can create, update and delete assets, policies and contracts, and send data to partner connectors. Both are off by default.
- EDC Management API URL, EDC API key, EDR tokens, and provider data-plane authorization stay server-side inside the container.
- No DTR or Submodel Service endpoint is exposed directly to the browser in EDC mode.

This example does not deploy an EDC, DTR, Submodel Service, IAM, or reverse proxy. It connects to existing services.

## Required External Services

Before starting the container, collect these values from your Catena-X environment.

Consumer EDC:

- EDC Management API base URL, ending at `/management`.
- Management API key.
- Management API key header name, usually `X-Api-Key`.
- Optional own participant ID.
- Optional own DSP endpoint.

Provider/partner:

- Provider participant ID.
- Provider DSP endpoint.
- Provider DSP endpoint prefix for the backend allowlist.

Network:

- The container must be able to reach the consumer EDC Management API.
- The container must be able to reach provider data-plane endpoints returned by EDR data addresses.
- Users should reach the UI only through a trusted internal network, VPN, platform route, or reverse proxy.
- If the UI is exposed outside a trusted network, terminate HTTPS and add access control before traffic reaches the container.

## Security Model

The browser only talks to the BaSyx UI host:

```text
Browser
  -> http(s)://<your-ui-host>/api/catena-x/edc/...
  -> aas-web-ui nginx on port 3000
  -> internal EDC backend on 127.0.0.1:3001
  -> consumer EDC Management API and provider data plane
```

Important rules:

- Publish only the UI port `3000`.
- Do not publish the internal backend port `3001`.
- Do not put the EDC Management API URL or API key in `basyx-infra.yml`.
- Do not put client credentials or API keys into browser-facing configuration.
- Keep the UI reachable only by authorized internal users or protect it with your ingress/reverse proxy.

The default example sets `CX_EDC_BFF_AUTH_MODE=none`. That means the internal backend trusts requests that reach the UI container. This is appropriate only when access to the UI itself is controlled by the deployment environment.

The default example allows no writes. With `CX_EDC_BFF_AUTH_MODE=none`, a write flag set to `true` allows that write to every user who reaches the UI: there are no users and no roles to check. The backend logs a warning for each such flag at startup. To allow writes only to some users, use `jwt` with roles, see [Optional User Authentication](#optional-user-authentication).

## Files

- `docker-compose.yml`: one-container BaSyx UI deployment with the integrated EDC backend enabled.
- `.env.example`: placeholder runtime values without sign-in.
- `.env.jwt.example`: placeholder runtime values with sign-in and write roles.
- `basyx-infra.yml`: Catena-X infrastructure shown in the UI, without sign-in.
- `basyx-infra.jwt.yml`: the same infrastructure with sign-in, used by `.env.jwt.example`.
- `.gitignore`: prevents a local `.env` file from being committed.

## Configure Runtime Values

Copy the placeholder file of your setup:

| Setup | Command |
| --- | --- |
| No sign-in: the network protects the UI, everyone browses, no writes | `cp .env.example .env` |
| Sign-in with an identity provider: everyone with a role browses, only some users write | `cp .env.jwt.example .env`, see [Optional User Authentication](#optional-user-authentication) |

Edit `.env`.

UI:

- `PUBLIC_UI_PORT`: host port mapped to container port `3000`.
- `PUBLIC_BASE_PATH`: URL base path if the UI is served below a path, otherwise `/`.

Internal backend:

- `CX_EDC_BFF_AUTH_MODE`: `none` in `.env.example` for internal deployments without a UI identity provider, `jwt` in `.env.jwt.example`.
- `BASYX_INFRA_FILE`: the infrastructure file mounted into the container, `./basyx-infra.yml` by default and `./basyx-infra.jwt.yml` in `.env.jwt.example`.
- `CX_EDC_DEFAULT_ALLOW_MANAGEMENT_WRITES`: `true` to allow creating, updating and deleting assets, policies and contracts. Default `false`.
- `CX_EDC_DEFAULT_ALLOW_DATA_PUSH`: `true` to allow sending data to the push assets of partner connectors. Default `false`.
- `CX_EDC_DEFAULT_MANAGEMENT_WRITE_ROLES`, `CX_EDC_DEFAULT_DATA_PUSH_ROLES`: comma-separated roles for these writes. Required with `jwt` when the matching flag is `true`, ignored with `none`.
- `CX_EDC_DEFAULT_READ_ROLES`: optional comma-separated roles for any request to the EDC, on top of `CX_EDC_BFF_REQUIRED_ROLES`. They matter for a BFF with [several proxies](../../Docs/CatenaXEdcBffDevelopment.md#multiple-proxies); with the one proxy of this example, `CX_EDC_BFF_REQUIRED_ROLES` is enough.

Consumer EDC:

- `CX_EDC_DEFAULT_MANAGEMENT_URL`: consumer EDC Management API base URL.
- `CX_EDC_DEFAULT_API_KEY`: consumer EDC Management API key.
- `CX_EDC_DEFAULT_API_KEY_HEADER`: Management API key header, usually `X-Api-Key`.
- `CX_EDC_DEFAULT_PARTICIPANT_ID`: optional own participant ID.
- `CX_EDC_DEFAULT_DSP_ENDPOINT`: optional own DSP endpoint.

Partner allowlist:

- `CX_EDC_ALLOWED_COUNTER_PARTY_ADDRESSES`: comma-separated HTTPS provider DSP endpoint prefixes.
- `CX_EDC_ALLOWED_DATA_PLANE_ADDRESSES`: comma-separated HTTPS provider data plane endpoint prefixes. The provider names its data plane in the EDR, usually on another host than its DSP endpoint. Without a matching prefix, loading descriptors and Submodels fails.
- `CX_EDC_ALLOW_INSECURE_COUNTER_PARTY_ADDRESSES`: keep `false` except for local test systems.

EDR polling:

- `CX_EDC_REQUEST_TIMEOUT_MS`: timeout for upstream EDC/data-plane requests.
- `CX_EDC_EDR_POLLING_ATTEMPTS`: number of EDR polling attempts.
- `CX_EDC_EDR_POLLING_INTERVAL_MS`: wait time between EDR polling attempts.

## Configure the UI Infrastructure

Edit `basyx-infra.yml`, or `basyx-infra.jwt.yml` with sign-in.

Keep these settings (with sign-in, `security` is `oauth2`, see [Optional User Authentication](#optional-user-authentication)):

```yaml
template: catena-x
components: {}
catenaX:
  accessMode: edc
  edc:
    proxyId: default
security:
  type: none
```

Replace the partner placeholders:

```yaml
defaultCounterPartyId: "<COUNTERPARTY_ID>"
defaultCounterPartyAddress: "https://counterparty-edc.example.test/api/v1/dsp"
partners:
  - id: provider-a
    name: Provider A
    counterPartyId: "<COUNTERPARTY_ID>"
    counterPartyAddress: "https://counterparty-edc.example.test/api/v1/dsp"
```

The provider DSP endpoint in `basyx-infra.yml` must match one of the prefixes in `CX_EDC_ALLOWED_COUNTER_PARTY_ADDRESSES`.

When `VITE_ENDPOINT_CONFIG_AVAILABLE=true`, partners can also be managed from **Settings → Manage Infrastructures**. Edit the Catena-X EDC infrastructure, then add, edit, remove, or choose the default business partner. These UI changes are stored in the current browser; server credentials and the DSP address allowlist remain deployment settings.

In CatenaXplorer, selecting a partner prepares the new context and clears results from the previous provider. Select **Load descriptors** to start the EDC request. To use an unconfigured provider, select **Use another partner…**, enter its counterparty ID and DSP address, and load it. After a successful request, the partner is remembered in that browser and can be saved to the editable infrastructure.

## Optional User Authentication

If your company does have an identity provider and wants the backend to validate browser users before EDC access, start from `.env.jwt.example`:

```bash
cp .env.jwt.example .env
```

Sign-in needs both sides switched together: the backend checks tokens with `CX_EDC_BFF_AUTH_MODE=jwt`, and the UI only sends a token with `security.type: oauth2` in its infrastructure. With only the backend switched, every request fails with `401 MISSING_BEARER_TOKEN`. `.env.jwt.example` switches both: it sets `BASYX_INFRA_FILE=./basyx-infra.jwt.yml`.

The sign-in and role settings in `.env.jwt.example`:

```bash
CX_EDC_BFF_AUTH_MODE=jwt
CX_EDC_BFF_AUTH_JWKS_URL=https://identity.example.test/realms/catena-x/protocol/openid-connect/certs
CX_EDC_BFF_AUTH_ISSUER=https://identity.example.test/realms/catena-x
CX_EDC_BFF_AUTH_AUDIENCE=basyx-aas-web-ui
CX_EDC_BFF_REQUIRED_ROLES=catena-xplorer

# Writes, each only for users with one of its roles
CX_EDC_DEFAULT_ALLOW_MANAGEMENT_WRITES=true
CX_EDC_DEFAULT_MANAGEMENT_WRITE_ROLES=edc-admin
CX_EDC_DEFAULT_ALLOW_DATA_PUSH=true
CX_EDC_DEFAULT_DATA_PUSH_ROLES=edc-admin,edc-push
```

With these values:

| User's roles | Browse partners and load descriptors | Create, update and delete assets, policies and contracts | Send data to partner connectors |
| --- | --- | --- | --- |
| `catena-xplorer` | yes | no | no |
| `catena-xplorer`, `edc-push` | yes | no | yes |
| `catena-xplorer`, `edc-admin` | yes | yes | yes |
| `edc-admin` only | no, every request needs `catena-xplorer` | no | no |

- Every request needs one of `CX_EDC_BFF_REQUIRED_ROLES`. A write needs one of its own roles as well.
- If a write flag is `true` without its roles, the backend doesn't start, and `docker compose logs aas-web-ui` names the missing variable. Set a write flag to `false` to turn that write off for everyone.
- The Eclipse Dataspace Connector module offers create, edit and delete, and enables **Send Data**, only to users who may do so. Other users see a lock with the reason instead of the create menu.

How the backend checks each request, and which token claims it reads the roles from: [Authorization](../../Docs/CatenaXEdcBffDevelopment.md#5-authorization).

The sign-in of the UI in `basyx-infra.jwt.yml`. Its `issuer` has to match `CX_EDC_BFF_AUTH_ISSUER`, and the access tokens of its client have to contain `CX_EDC_BFF_AUTH_AUDIENCE` in `aud`:

```yaml
security:
  type: oauth2
  config:
    flow: auth_code
    issuer: "https://identity.example.test/realms/catena-x"
    clientId: "basyx-aas-web-ui"
    scope: "openid profile email"
```

Do not use OAuth client credentials in the browser. If an EDC setup later needs client credentials, configure them only server-side in the backend.

## Start

From this folder:

```bash
docker compose up -d --build
```

For local testing:

```text
http://localhost:3000
```

For production-like deployment, expose the same container through your internal platform route, ingress, load balancer, or reverse proxy.

## Verify

Check that the container is healthy:

```bash
docker compose ps
```

Check logs:

```bash
docker compose logs -f aas-web-ui
```

In the browser:

1. Open the UI.
2. The CatenaXplorer page should open by default.
3. Select the configured partner or choose **Use another partner…** and enter an allowed runtime partner.
4. Select **Load descriptors**.

With sign-in (`.env.jwt.example`), check the roles as well:

1. Sign in as a user with `catena-xplorer` only. Loading descriptors works. In the Eclipse Dataspace Connector module, the Assets, Policies and Contracts tabs show a lock instead of the create menu; its tooltip says why.
2. Sign in as a user with `catena-xplorer` and `edc-admin`. The tabs show the create menu, and each item can be edited and deleted.
3. To see what the backend allows the signed-in user, open the developer tools of the browser, tab **Network**, and select the request to `/api/catena-x/edc/default/status`. Its answer shows `managementWritesAllowed` and `dataPushAllowed` for this user.

## Troubleshooting

The [error table of the BFF guide](../../Docs/CatenaXEdcBffDevelopment.md#8-troubleshooting) lists every error code with its cause and fix. The most common ones in this example:

`401` from `/api/catena-x/edc/...`:

- This should only happen when `CX_EDC_BFF_AUTH_MODE=jwt`.
- The browser token is missing, expired, or not accepted by the backend.
- Check that `BASYX_INFRA_FILE` points to `./basyx-infra.jwt.yml`, and its `security.config.issuer` and `security.config.clientId`.
- Check `CX_EDC_BFF_AUTH_JWKS_URL`, `CX_EDC_BFF_AUTH_ISSUER`, `CX_EDC_BFF_AUTH_AUDIENCE`, and required roles in `.env`.

`403` from `/api/catena-x/edc/...`:

- The `code` of the answer names the check that failed, e.g. `JWT_ROLE_MISSING` or `EDC_MANAGEMENT_WRITE_ROLE_MISSING`. See the [error table](../../Docs/CatenaXEdcBffDevelopment.md#8-troubleshooting).

Container restarts after switching to `jwt`:

- A write flag is `true` without its roles. `docker compose logs aas-web-ui` shows e.g. `EDC proxy "default" sets allowManagementWrites without managementWriteRoles, which CX_EDC_BFF_AUTH_MODE=jwt requires`.
- Set `CX_EDC_DEFAULT_MANAGEMENT_WRITE_ROLES` or `CX_EDC_DEFAULT_DATA_PUSH_ROLES`, or set the flag to `false`.

`502 EDC_MANAGEMENT_API_UNAUTHORIZED` from `/api/catena-x/edc/...`:

- The EDC refused the Management API key of the backend.
- Check `CX_EDC_DEFAULT_API_KEY` and `CX_EDC_DEFAULT_API_KEY_HEADER` in `.env`.

Allowlist error:

- For `400 EDC_COUNTER_PARTY_ADDRESS_NOT_ALLOWED`, add the exact provider DSP endpoint prefix to `CX_EDC_ALLOWED_COUNTER_PARTY_ADDRESSES`.
- For `502 DATA_PLANE_ADDRESS_NOT_ALLOWED`, add the data plane origin named in the error to `CX_EDC_ALLOWED_DATA_PLANE_ADDRESSES`.

EDR polling timeout:

- Contract negotiation did not produce an EDR before the timeout.
- Check provider catalog policy compatibility, EDC logs, and increase `CX_EDC_EDR_POLLING_ATTEMPTS` if negotiation is slow.

Data address or descriptor fetch error:

- The EDR data address may not expose the expected DTR API path.
- The provider asset must allow the backend to call `/shell-descriptors` through the returned data-plane endpoint.

## Stop

```bash
docker compose down
```
