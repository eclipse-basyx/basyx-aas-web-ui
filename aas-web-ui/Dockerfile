# SPDX-FileCopyrightText: 2024 the Eclipse BaSyx Authors
#
# SPDX-License-Identifier: MIT

# Build Stage
FROM --platform=$BUILDPLATFORM node:24.24.0-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8 AS build-stage
ARG HTTP_PROXY
ARG HTTPS_PROXY
ARG NODE_OPTIONS=--max-old-space-size=8192
ARG VITE_APP_VERSION
ARG VITE_APP_COMMIT_SHA
ARG VITE_APP_BUILD_DATE
ENV NODE_OPTIONS=$NODE_OPTIONS
ENV VITE_APP_VERSION=$VITE_APP_VERSION
ENV VITE_APP_COMMIT_SHA=$VITE_APP_COMMIT_SHA
ENV VITE_APP_BUILD_DATE=$VITE_APP_BUILD_DATE
# Set working directory
WORKDIR /app
# Copy package manifests and pnpm config used during install
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
# Enable pnpm via Corepack
RUN corepack enable
# Install dependencies
RUN --mount=type=cache,target=/root/.local/share/pnpm/store \
  pnpm install --frozen-lockfile
# Copy project files
COPY . .
# Build the application
ENV NODE_OPTIONS=--max-old-space-size=4096
RUN pnpm build
RUN pnpm bff:build

# Catena-X EDC BFF Stage
FROM node:24.24.0-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8 AS edc-bff-stage
ARG HTTP_PROXY
ARG HTTPS_PROXY
WORKDIR /usr/src/app
ENV NODE_ENV=production
ENV CX_EDC_BFF_PORT=3001
COPY --from=build-stage /app/dist-bff /usr/src/app/dist-bff
EXPOSE 3001
CMD ["node", "/usr/src/app/dist-bff/edc-bff/server.js"]

# Production Stage
FROM nginx:1.31.11-alpine-slim@sha256:4914b6d4001f5e5b0543ff428395c5ed68f636cd0316559d5f510bc2ec07f8ca AS production-stage
ARG HTTP_PROXY
ARG HTTPS_PROXY
# Set working directory
WORKDIR /usr/src/app
# Apply pending Alpine security patches to base packages (e.g. brotli-libs), then install jq, gettext for envsubst, and nodejs for the optional integrated Catena-X EDC BFF
RUN apk upgrade --no-cache && \
  apk add --no-cache jq gettext 'nodejs~24'
# Create a non-root user and group
RUN addgroup -g 1000 -S mygroup && \
  adduser -u 1000 -D -S -G mygroup myuser
# Copy the dist folder from the build stage to the production stage
COPY --from=build-stage /app/dist /usr/src/app/dist
# Copy the compiled Catena-X EDC BFF so the UI container can optionally run it internally
COPY --from=build-stage /app/dist-bff /usr/src/app/dist-bff
# Replace the default Nginx configuration file with a custom one
COPY nginx.conf /etc/nginx/nginx.conf.template
# Copy the entrypoint script and make it executable
COPY entrypoint.sh /usr/src/app/entrypoint.sh
RUN chmod +x /usr/src/app/entrypoint.sh
# Change the ownership of the /usr/src/app, /var/cache/nginx and /tmp directories to the non-root user
RUN chown -R myuser:mygroup /usr/src/app /var/cache/nginx /tmp /etc/nginx /usr/share/nginx/html
# Give the myuser/mygroup/other read/write/execute permissions to the /usr/src/app, /var/cache/nginx and /tmp directories
RUN chmod -R 777 /usr/src/app /var/cache/nginx /tmp /etc/nginx
# Switch to the non-root user
USER myuser
# Set the entrypoint
ENTRYPOINT ["/usr/src/app/entrypoint.sh"]
