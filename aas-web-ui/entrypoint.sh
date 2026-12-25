#!/bin/sh

# SPDX-FileCopyrightText: 2024 the Eclipse BaSyx Authors
#
# SPDX-License-Identifier: MIT

# Check if BASE_PATH is set, otherwise use default '/'
: "${BASE_PATH:=/}"

# Define other environment variables, with defaults if not provided
: "${LOGO_PATH:=}"
: "${LOGO_LIGHT_PATH:=Logo_light.svg}"
: "${LOGO_DARK_PATH:=Logo_dark.svg}"
: "${COPYRIGHT_NAME:=}"
: "${LEGAL_NOTICE_URL:=}"
: "${PRIVACY_POLICY_URL:=}"
: "${AAS_DISCOVERY_PATH:=}"
: "${AAS_REGISTRY_PATH:=}"
: "${SUBMODEL_REGISTRY_PATH:=}"
: "${AAS_REPO_PATH:=}"
: "${SUBMODEL_REPO_PATH:=}"
: "${CD_REPO_PATH:=}"
: "${COMPANY_LOOKUP_PATH:=}"
: "${DPP_API_PATH:=}"
: "${PRIMARY_COLOR:=}"
: "${PRIMARY_LIGHT_COLOR:=#0cb2f0}"
: "${PRIMARY_DARK_COLOR:=#f69222}"
: "${INFLUXDB_TOKEN:=}"
: "${KEYCLOAK_URL:=}"
: "${KEYCLOAK_REALM:=}"
: "${KEYCLOAK_CLIENT_ID:=}"
: "${FEATURE_CONTROL_CLAIM_MAPPINGS:=}"
: "${OIDC_URL:=}"
: "${OIDC_SCOPE:=}"
: "${OIDC_CLIENT_ID:=}"
: "${PRECONFIGURED_AUTH_CLIENT_SECRET:=}"
: "${ENDPOINT_CONFIG_AVAILABLE:=true}"
: "${SINGLE_AAS:=false}"
: "${SINGLE_AAS_REDIRECT:=}"
: "${SM_VIEWER_EDITOR:=true}"
: "${SINGLE_SM:=false}"
: "${SINGLE_SM_REDIRECT:=}"
: "${ALLOW_EDITING:=true}"
: "${ALLOW_UPLOADING:=true}"
: "${ALLOW_LOGOUT:=true}"
: "${BASIC_AUTH_USERNAME:=}"
: "${BASIC_AUTH_PASSWORD:=}"
: "${EDITOR_ID_PREFIX:=https://example.com/}"
: "${AUTHORIZATION_HEADER_PREFIX:=Bearer}"
: "${AUTHORIZATION_HEADER_DESCRIPTION_ENDPOINT_EXEMPTION:=true}"
: "${START_PAGE_ROUTE_NAME:=}"
: "${COMPANY_LOOKUP_DOMAIN:=}"
: "${CX_EDC_BFF_ENABLED:=false}"
: "${CX_EDC_BFF_PORT:=3001}"

if [ "$CX_EDC_BFF_ENABLED" = "true" ] && [ -z "${CX_EDC_BFF_UPSTREAM_URL+x}" ]; then
    CX_EDC_BFF_UPSTREAM_URL="http://127.0.0.1:${CX_EDC_BFF_PORT}"
fi

# Encode JSON before inserting it into the compiled JavaScript string.
FEATURE_CONTROL_CLAIM_MAPPINGS_BASE64=$(printf '%s' "$FEATURE_CONTROL_CLAIM_MAPPINGS" | base64 | tr -d '\n')

: "${CX_EDC_BFF_UPSTREAM_URL:=http://catena-x-edc-bff:3001}"

# Replace ${BASE_PATH} in the NGINX config template (without trailing slash)
BASE_PATH_NGINX_PREFIX=$(echo "$BASE_PATH" | sed 's|/*$||')
export BASE_PATH_NGINX_PREFIX
export CX_EDC_BFF_UPSTREAM_URL
export CX_EDC_BFF_PORT
envsubst '${BASE_PATH_NGINX_PREFIX} ${CX_EDC_BFF_UPSTREAM_URL}' < /etc/nginx/nginx.conf.template > /etc/nginx/nginx.conf

# Add a trailing slash to BASE_PATH for the replacement in files
BASE_PATH_WITH_SLASH=$(echo "$BASE_PATH" | sed 's|/*$|/|')

# Process YAML infrastructure configuration if present
YAML_CONFIG_PATH="/basyx-infra.yml"
CONFIG_OUTPUT_DIR="/usr/src/app/dist/config"
YAML_OUTPUT_PATH="$CONFIG_OUTPUT_DIR/basyx-infra.yml"

if [ -f "$YAML_CONFIG_PATH" ]; then
    echo "========================================="
    echo "Processing infrastructure configuration"
    echo "========================================="
    echo "YAML config found at: $YAML_CONFIG_PATH"

    # Create config directory if it doesn't exist
    mkdir -p "$CONFIG_OUTPUT_DIR"

    # Copy YAML file to config directory (will be parsed by the application)
    if cp "$YAML_CONFIG_PATH" "$YAML_OUTPUT_PATH"; then
        echo "Successfully copied YAML configuration"
        echo "Output written to: $YAML_OUTPUT_PATH"
        echo "Configuration will be parsed by the application"
    else
        echo "ERROR: Failed to copy YAML configuration"
        echo "Infrastructure configuration will not be available"
    fi
    echo
else
    echo "No infrastructure configuration file found at $YAML_CONFIG_PATH"
    echo "Skipping infrastructure configuration processing"
    echo
fi

# Set LOGO_LIGHT_PATH and LOGO_DARK_PATH based on LOGO_PATH
if [ -n "$LOGO_PATH" ]; then
    LOGO_LIGHT_PATH="$LOGO_PATH"
    LOGO_DARK_PATH="$LOGO_PATH"
fi

# Set PRIMARY_LIGHT_COLOR and PRIMARY_DARK_COLOR based on PRIMARY_COLOR
if [ -n "$PRIMARY_COLOR" ]; then
    PRIMARY_LIGHT_COLOR="$PRIMARY_COLOR"
    PRIMARY_DARK_COLOR="$PRIMARY_COLOR"
fi

# Automatically set KEYCLOAK_ACTIVE if URL, REALM, and CLIENT_ID are set
if [ -n "$KEYCLOAK_URL" ] && [ -n "$KEYCLOAK_REALM" ] && [ -n "$KEYCLOAK_CLIENT_ID" ]; then
    KEYCLOAK_ACTIVE=true
else
    KEYCLOAK_ACTIVE=false
fi

# Automatically set OIDC_ACTIVE if URL and CLIENT_ID are set
if [ -n "$OIDC_URL" ] && [ -n "$OIDC_CLIENT_ID" ]; then
    OIDC_ACTIVE=true
else
    OIDC_ACTIVE=false
fi

# Automatically set BASIC_AUTH_ACTIVE if BASIC_AUTH_USERNAME and BASIC_AUTH_PASSWORD are set
if [ -n "$BASIC_AUTH_USERNAME" ] && [ -n "$BASIC_AUTH_PASSWORD" ]; then
    BASIC_AUTH_ACTIVE=true
else
    BASIC_AUTH_ACTIVE=false
fi

# Automatically set PRECONFIGURED_AUTH if PRECONFIGURED_AUTH_USERNAME and PRECONFIGURED_AUTH_PASSWORD are set
if [ -n "$PRECONFIGURED_AUTH_USERNAME" ] && [ -n "$PRECONFIGURED_AUTH_PASSWORD" ]; then
    PRECONFIGURED_AUTH=true
else
    PRECONFIGURED_AUTH=false
fi

# Informational message
echo "========================================="
echo "Starting NGINX with base path: $BASE_PATH"
echo "========================================="
echo

echo "nginx configuration:"
echo "----------------------------------------------------------------"
cat /etc/nginx/nginx.conf
echo
echo "----------------------------------------------------------------"
echo

echo "Environment variables:"
echo "-------------------------------------------------------------------------------------------------------------------------"
printf "%-38s %s\n" "Logo light path:" "$LOGO_LIGHT_PATH"
printf "%-38s %s\n" "Logo dark path:" "$LOGO_DARK_PATH"
printf "%-38s %s\n" "Copyright name:" "$COPYRIGHT_NAME"
printf "%-38s %s\n" "Legal notice URL:" "$LEGAL_NOTICE_URL"
printf "%-38s %s\n" "Privacy policy URL:" "$PRIVACY_POLICY_URL"
printf "%-38s %s\n" "AAS Discovery path:" "$AAS_DISCOVERY_PATH"
printf "%-38s %s\n" "AAS Registry path:" "$AAS_REGISTRY_PATH"
printf "%-38s %s\n" "Submodel Registry path:" "$SUBMODEL_REGISTRY_PATH"
printf "%-38s %s\n" "AAS Repository path:" "$AAS_REPO_PATH"
printf "%-38s %s\n" "Submodel Repository path:" "$SUBMODEL_REPO_PATH"
printf "%-38s %s\n" "Concept Description Repository path:" "$CD_REPO_PATH"
printf "%-38s %s\n" "Company Lookup path:" "$COMPANY_LOOKUP_PATH"
printf "%-38s %s\n" "DPP API path:" "$DPP_API_PATH"
printf "%-38s %s\n" "Primary light color:" "$PRIMARY_LIGHT_COLOR"
printf "%-38s %s\n" "Primary dark color:" "$PRIMARY_DARK_COLOR"
printf "%-38s %s\n" "Keycloak active:" "$KEYCLOAK_ACTIVE"
printf "%-38s %s\n" "Keycloak URL:" "$KEYCLOAK_URL"
printf "%-38s %s\n" "Keycloak realm:" "$KEYCLOAK_REALM"
printf "%-38s %s\n" "Keycloak client ID:" "$KEYCLOAK_CLIENT_ID"
printf "%-38s %s\n" "Feature control claim mappings:" "$FEATURE_CONTROL_CLAIM_MAPPINGS"
printf "%-38s %s\n" "OIDC active:" "$OIDC_ACTIVE"
printf "%-38s %s\n" "OIDC URL:" "$OIDC_URL"
printf "%-38s %s\n" "OIDC scope:" "$OIDC_SCOPE"
printf "%-38s %s\n" "OIDC client ID:" "$OIDC_CLIENT_ID"
printf "%-38s %s\n" "Preconfigured auth:" "$PRECONFIGURED_AUTH"
printf "%-38s %s\n" "Preconfigured auth client secret:" "*********"
printf "%-38s %s\n" "InfluxDB token:" "$INFLUXDB_TOKEN"
printf "%-38s %s\n" "Endpoint config available:" "$ENDPOINT_CONFIG_AVAILABLE"
printf "%-38s %s\n" "Single AAS:" "$SINGLE_AAS"
printf "%-38s %s\n" "Single AAS redirect:" "$SINGLE_AAS_REDIRECT"
printf "%-38s %s\n" "SM Viewer/Editor:" "$SM_VIEWER_EDITOR"
printf "%-38s %s\n" "Single SM:" "$SINGLE_SM"
printf "%-38s %s\n" "Single SM redirect:" "$SINGLE_SM_REDIRECT"
printf "%-38s %s\n" "Allow editing:" "$ALLOW_EDITING"
printf "%-38s %s\n" "Allow uploading:" "$ALLOW_UPLOADING"
printf "%-38s %s\n" "Allow logout:" "$ALLOW_LOGOUT"
printf "%-38s %s\n" "Basic Auth active:" "$BASIC_AUTH_ACTIVE"
printf "%-38s %s\n" "Basic Auth username:" "$BASIC_AUTH_USERNAME"
printf "%-38s %s\n" "Basic Auth password:" "$BASIC_AUTH_PASSWORD"
printf "%-38s %s\n" "Editor ID prefix:" "$EDITOR_ID_PREFIX"
printf "%-38s %s\n" "Authorization header prefix:" "$AUTHORIZATION_HEADER_PREFIX"
printf "%-38s %s\n" "Authorization header description endpoint exemption:" "$AUTHORIZATION_HEADER_DESCRIPTION_ENDPOINT_EXEMPTION"
printf "%-38s %s\n" "Start page route name:" "$START_PAGE_ROUTE_NAME"
printf "%-38s %s\n" "Company Lookup Domain:" "$COMPANY_LOOKUP_DOMAIN"
printf "%-38s %s\n" "Integrated Catena-X EDC BFF:" "$CX_EDC_BFF_ENABLED"
printf "%-38s %s\n" "Catena-X EDC BFF upstream:" "$CX_EDC_BFF_UPSTREAM_URL"
echo "-------------------------------------------------------------------------------------------------------------------------"

# Finish discovery before sed -i replaces directory entries. On older Btrfs
# kernels, modifying files during find can cause them to be visited indefinitely.
PLACEHOLDER_WORK_DIR=$(mktemp -d) || exit 1
trap 'rm -rf "$PLACEHOLDER_WORK_DIR"' EXIT
find /usr/src/app/dist -type f \( -name '*.js' -o -name '*.html' -o -name '*.css' \) -print0 > "$PLACEHOLDER_WORK_DIR/files" || exit 1

# Keep replacement values out of xargs arguments: BusyBox limits their total size.
printf '%s\n' \
    "s|/__BASE_PATH_PLACEHOLDER__/|$BASE_PATH_WITH_SLASH|g" \
    "s|/__LOGO_LIGHT_PATH_PLACEHOLDER__/|$LOGO_LIGHT_PATH|g" \
    "s|/__LOGO_DARK_PATH_PLACEHOLDER__/|$LOGO_DARK_PATH|g" \
    "s|/__COPYRIGHT_NAME_PLACEHOLDER__/|$COPYRIGHT_NAME|g" \
    "s|/__LEGAL_NOTICE_URL_PLACEHOLDER__/|$LEGAL_NOTICE_URL|g" \
    "s|/__PRIVACY_POLICY_URL_PLACEHOLDER__/|$PRIVACY_POLICY_URL|g" \
    "s|/__AAS_DISCOVERY_PATH_PLACEHOLDER__/|$AAS_DISCOVERY_PATH|g" \
    "s|/__AAS_REGISTRY_PATH_PLACEHOLDER__/|$AAS_REGISTRY_PATH|g" \
    "s|/__SUBMODEL_REGISTRY_PATH_PLACEHOLDER__/|$SUBMODEL_REGISTRY_PATH|g" \
    "s|/__AAS_REPO_PATH_PLACEHOLDER__/|$AAS_REPO_PATH|g" \
    "s|/__SUBMODEL_REPO_PATH_PLACEHOLDER__/|$SUBMODEL_REPO_PATH|g" \
    "s|/__CD_REPO_PATH_PLACEHOLDER__/|$CD_REPO_PATH|g" \
    "s|/__COMPANY_LOOKUP_PATH_PLACEHOLDER__/|$COMPANY_LOOKUP_PATH|g" \
    "s|/__DPP_API_PATH_PLACEHOLDER__/|$DPP_API_PATH|g" \
    "s|/__PRIMARY_LIGHT_COLOR_PLACEHOLDER__/|$PRIMARY_LIGHT_COLOR|g" \
    "s|/__PRIMARY_DARK_COLOR_PLACEHOLDER__/|$PRIMARY_DARK_COLOR|g" \
    "s|/__INFLUXDB_TOKEN_PLACEHOLDER__/|$INFLUXDB_TOKEN|g" \
    "s|/__KEYCLOAK_ACTIVE_PLACEHOLDER__/|$KEYCLOAK_ACTIVE|g" \
    "s|/__KEYCLOAK_URL_PLACEHOLDER__/|$KEYCLOAK_URL|g" \
    "s|/__KEYCLOAK_REALM_PLACEHOLDER__/|$KEYCLOAK_REALM|g" \
    "s|/__KEYCLOAK_CLIENT_ID_PLACEHOLDER__/|$KEYCLOAK_CLIENT_ID|g" \
    "s|/__FEATURE_CONTROL_CLAIM_MAPPINGS_BASE64_PLACEHOLDER__/|$FEATURE_CONTROL_CLAIM_MAPPINGS_BASE64|g" \
    "s|/__OIDC_ACTIVE_PLACEHOLDER__/|$OIDC_ACTIVE|g" \
    "s|/__OIDC_URL_PLACEHOLDER__/|$OIDC_URL|g" \
    "s|/__OIDC_SCOPE_PLACEHOLDER__/|$OIDC_SCOPE|g" \
    "s|/__OIDC_CLIENT_ID_PLACEHOLDER__/|$OIDC_CLIENT_ID|g" \
    "s|/__PRECONFIGURED_AUTH_PLACEHOLDER__/|$PRECONFIGURED_AUTH|g" \
    "s|/__PRECONFIGURED_AUTH_CLIENT_SECRET_PLACEHOLDER__/|$PRECONFIGURED_AUTH_CLIENT_SECRET|g" \
    "s|/__ENDPOINT_CONFIG_AVAILABLE_PLACEHOLDER__/|$ENDPOINT_CONFIG_AVAILABLE|g" \
    "s|/__SINGLE_AAS_PLACEHOLDER__/|$SINGLE_AAS|g" \
    "s|/__SINGLE_AAS_REDIRECT_PLACEHOLDER__/|$SINGLE_AAS_REDIRECT|g" \
    "s|/__SM_VIEWER_EDITOR_PLACEHOLDER__/|$SM_VIEWER_EDITOR|g" \
    "s|/__SINGLE_SM_PLACEHOLDER__/|$SINGLE_SM|g" \
    "s|/__SINGLE_SM_REDIRECT_PLACEHOLDER__/|$SINGLE_SM_REDIRECT|g" \
    "s|/__ALLOW_EDITING_PLACEHOLDER__/|$ALLOW_EDITING|g" \
    "s|/__ALLOW_UPLOADING_PLACEHOLDER__/|$ALLOW_UPLOADING|g" \
    "s|/__ALLOW_LOGOUT_PLACEHOLDER__/|$ALLOW_LOGOUT|g" \
    "s|/__BASIC_AUTH_ACTIVE_PLACEHOLDER__/|$BASIC_AUTH_ACTIVE|g" \
    "s|/__BASIC_AUTH_USERNAME_PLACEHOLDER__/|$BASIC_AUTH_USERNAME|g" \
    "s|/__BASIC_AUTH_PASSWORD_PLACEHOLDER__/|$BASIC_AUTH_PASSWORD|g" \
    "s|/__EDITOR_ID_PREFIX_PLACEHOLDER__/|$EDITOR_ID_PREFIX|g" \
    "s|/__AUTHORIZATION_HEADER_PREFIX_PLACEHOLDER__/|$AUTHORIZATION_HEADER_PREFIX|g" \
    "s|/__AUTHORIZATION_HEADER_DESCRIPTION_ENDPOINT_EXEMPTION_PLACEHOLDER__/|$AUTHORIZATION_HEADER_DESCRIPTION_ENDPOINT_EXEMPTION|g" \
    "s|/__START_PAGE_ROUTE_NAME_PLACEHOLDER__/|$START_PAGE_ROUTE_NAME|g" \
    "s|/__COMPANY_LOOKUP_DOMAIN_PLACEHOLDER__/|$COMPANY_LOOKUP_DOMAIN|g" \
    > "$PLACEHOLDER_WORK_DIR/replacements.sed" || exit 1

# Replace placeholders using the saved, NUL-delimited list of files.
xargs -0 -r sed -i -f "$PLACEHOLDER_WORK_DIR/replacements.sed" < "$PLACEHOLDER_WORK_DIR/files" || exit 1

rm -rf "$PLACEHOLDER_WORK_DIR"
trap - EXIT

BFF_PID=""
NGINX_PID=""

stop_processes() {
    if [ -n "$NGINX_PID" ]; then
        kill "$NGINX_PID" 2>/dev/null || true
    fi
    if [ -n "$BFF_PID" ]; then
        kill "$BFF_PID" 2>/dev/null || true
    fi
}

trap stop_processes INT TERM

if [ "$CX_EDC_BFF_ENABLED" = "true" ]; then
    echo "Starting integrated Catena-X EDC BFF on port $CX_EDC_BFF_PORT"
    node /usr/src/app/dist-bff/edc-bff/server.js &
    BFF_PID="$!"
fi

# Start Nginx
nginx -g 'daemon off;' &
NGINX_PID="$!"

while :; do
    if ! kill -0 "$NGINX_PID" 2>/dev/null; then
        wait "$NGINX_PID"
        EXIT_CODE="$?"
        break
    fi

    if [ -n "$BFF_PID" ] && ! kill -0 "$BFF_PID" 2>/dev/null; then
        wait "$BFF_PID"
        EXIT_CODE="$?"
        stop_processes
        break
    fi

    sleep 2
done

if [ -n "$BFF_PID" ]; then
    kill "$BFF_PID" 2>/dev/null || true
    wait "$BFF_PID" 2>/dev/null || true
fi

exit "$EXIT_CODE"
