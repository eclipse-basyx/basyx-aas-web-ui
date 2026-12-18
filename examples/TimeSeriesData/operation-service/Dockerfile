# SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
#
# SPDX-License-Identifier: MIT

FROM node:24-alpine
WORKDIR /app
COPY package.json server.ts initialize.ts operation.json readrecords.json ./
USER node
EXPOSE 8080
CMD ["node", "server.ts"]
