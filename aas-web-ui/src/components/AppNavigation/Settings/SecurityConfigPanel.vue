<!--
SPDX-FileCopyrightText: 2025 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-expansion-panels class="border rounded" :elevation="0">
    <v-expansion-panel>
      <v-expansion-panel-title v-slot="{ expanded }">
        <v-row no-gutters>
          <v-col class="d-flex justify-start align-center" cols="4">
            <v-icon class="mr-2" size="small">mdi-lock</v-icon>
            Security Configuration
          </v-col>

          <v-col class="text-grey" cols="8">
            <v-fade-transition leave-absolute>
              <span v-if="expanded">Applies to all components</span>

              <span v-else class="d-flex flex-row align-center">
                <div class="d-flex flex-row align-center">
                  <span class="mr-2">Type:</span>

                  <v-chip
                    border
                    color="primary"
                    label
                    size="small"
                    variant="tonal"
                  >{{
                    auth.securityType || 'No Authentication'
                  }}</v-chip>
                </div>

                <v-spacer />

                <template v-if="auth.securityType === 'OAuth2'">
                  <span class="mr-3">{{
                    authFlowOptions.find((opt) => opt.value === oAuth2AuthFlow)?.text
                  }}</span>
                </template>
              </span>
            </v-fade-transition>
          </v-col>
        </v-row>
      </v-expansion-panel-title>

      <v-expansion-panel-text>
        <!-- Authentication Type Selection -->
        <v-select
          class="mb-2"
          density="compact"
          :items="securityTypes"
          label="Authentication Type"
          :model-value="auth.securityType"
          variant="outlined"
          @update:model-value="handleSecurityTypeChange"
        />

        <!-- Basic Auth -->
        <template v-if="auth.securityType === 'Basic Authentication'">
          <v-text-field
            class="mb-2"
            density="compact"
            label="Username"
            :model-value="basicAuthUsername"
            variant="outlined"
            @update:model-value="$emit('update:basic-auth-username', $event)"
          />

          <v-text-field
            class="mb-2"
            density="compact"
            label="Password"
            :model-value="basicAuthPassword"
            type="password"
            variant="outlined"
            @update:model-value="$emit('update:basic-auth-password', $event)"
          />
        </template>

        <!-- Bearer Token -->
        <template v-if="auth.securityType === 'Bearer Token'">
          <v-textarea
            class="mb-2"
            density="compact"
            label="Bearer Token"
            :model-value="bearerToken"
            rows="3"
            variant="outlined"
            @update:model-value="$emit('update:bearer-token', $event)"
          />
        </template>

        <!-- Custom Header -->
        <template v-if="auth.securityType === 'Custom Header'">
          <v-alert
            class="mb-2"
            density="compact"
            icon="mdi-alert"
            prominent
            type="warning"
            variant="tonal"
          >
            <strong>Security Warning:</strong> The header value is stored as a static secret in the
            browser's localStorage. This exposes it in the browser context and should
            <strong>only be used for development/testing</strong>. For production, use a backend
            service that injects the header.
          </v-alert>

          <v-text-field
            class="mb-2"
            density="compact"
            label="Custom Header Name"
            :model-value="customHeaderName"
            placeholder="X-API-KEY"
            :rules="[validateCustomHeaderName]"
            variant="outlined"
            @update:model-value="$emit('update:custom-header-name', $event)"
          />

          <v-text-field
            class="mb-2"
            density="compact"
            label="Custom Header Value"
            :model-value="customHeaderValue"
            :rules="[validateCustomHeaderValue]"
            type="password"
            variant="outlined"
            @update:model-value="$emit('update:custom-header-value', $event)"
          />
        </template>

        <!-- OAuth2 -->
        <template v-if="auth.securityType === 'OAuth2'">
          <v-select
            class="mb-2"
            density="compact"
            item-title="text"
            item-value="value"
            :items="authFlowOptions"
            label="Auth Flow"
            :model-value="oAuth2AuthFlow"
            variant="outlined"
            @update:model-value="$emit('update:o-auth2-auth-flow', $event)"
          />

          <v-alert
            v-if="oAuth2AuthFlow === 'client-credentials'"
            class="mb-2"
            density="compact"
            icon="mdi-alert"
            prominent
            type="warning"
            variant="tonal"
          >
            <strong>Security Warning:</strong> Client credentials flow stores the client secret in the
            browser's localStorage. This exposes the secret in the browser context and should
            <strong>only be used for development/testing</strong>. For production, use Authorization Code
            flow or implement a backend service.
          </v-alert>

          <v-text-field
            class="mb-2"
            density="compact"
            label="OAuth2 Host"
            :model-value="oauth2Data.host"
            placeholder="https://oauth.example.com"
            variant="outlined"
            @update:model-value="$emit('update:oauth2-host', $event)"
          />

          <v-text-field
            class="mb-2"
            density="compact"
            label="Client ID"
            :model-value="oauth2Data.clientId"
            variant="outlined"
            @update:model-value="$emit('update:oauth2-client-id', $event)"
          />

          <v-text-field
            v-if="oAuth2AuthFlow === 'client-credentials'"
            class="mb-2"
            density="compact"
            label="Client Secret"
            :model-value="oauth2Data.clientSecret"
            type="password"
            variant="outlined"
            @update:model-value="$emit('update:oauth2-client-secret', $event)"
          />

          <v-text-field
            v-if="oAuth2AuthFlow === 'password'"
            class="mb-2"
            density="compact"
            label="Username"
            :model-value="oauth2Data.username"
            variant="outlined"
            @update:model-value="$emit('update:oauth2-username', $event)"
          />

          <v-text-field
            v-if="oAuth2AuthFlow === 'password'"
            class="mb-2"
            density="compact"
            label="Password"
            :model-value="oauth2Data.password"
            type="password"
            variant="outlined"
            @update:model-value="$emit('update:oauth2-password', $event)"
          />

          <v-text-field
            class="mb-2"
            density="compact"
            label="Scope (optional)"
            :model-value="oauth2Data.scope"
            variant="outlined"
            @update:model-value="$emit('update:oauth2-scope', $event)"
          />

          <v-row v-if="oAuth2AuthFlow === 'client-credentials'" class="mb-2">
            <v-col>
              <v-btn
                v-if="!oauth2Token"
                block
                color="primary"
                :loading="oauth2Loading"
                variant="tonal"
                @click="$emit('authenticate-oauth2')"
              >
                Authenticate
              </v-btn>

              <v-btn
                v-else
                block
                color="success"
                prepend-icon="mdi-check-circle"
                variant="tonal"
                @click="$emit('authenticate-oauth2')"
              >
                Authenticated
              </v-btn>
            </v-col>
          </v-row>

          <v-row v-if="oAuth2AuthFlow === 'auth-code'" class="mb-2">
            <v-col>
              <v-btn
                block
                color="primary"
                prepend-icon="mdi-login"
                variant="tonal"
                @click="$emit('authenticate-oauth2')"
              >
                Login with OAuth2 Provider
              </v-btn>
            </v-col>
          </v-row>
        </template>
      </v-expansion-panel-text>
    </v-expansion-panel>
  </v-expansion-panels>
</template>

<script lang="ts" setup>
  import type { AuthTokenState, InfrastructureAuth } from '@/types/Infrastructure'
  import { validateCustomHeaderName, validateCustomHeaderValue } from '@/utils/CustomHeaderUtils'

  // Props
  defineProps<{
    auth: InfrastructureAuth
    securityTypes: string[]
    authFlowOptions: Array<{ text: string, value: string }>
    // Basic Auth
    basicAuthUsername: string
    basicAuthPassword: string
    // Bearer Token
    bearerToken: string
    // Custom Header
    customHeaderName: string
    customHeaderValue: string
    // OAuth2
    oAuth2AuthFlow: string
    oauth2Data: {
      host: string
      clientId: string
      clientSecret: string
      username: string
      password: string
      scope: string
    }
    oauth2Token: AuthTokenState | null
    oauth2Loading: boolean
  }>()

  // Emits
  const emit = defineEmits<{
    'update:security-type': [value: string]
    'update:basic-auth-username': [value: string]
    'update:basic-auth-password': [value: string]
    'update:bearer-token': [value: string]
    'update:custom-header-name': [value: string]
    'update:custom-header-value': [value: string]
    'update:o-auth2-auth-flow': [value: string]
    'update:oauth2-host': [value: string]
    'update:oauth2-client-id': [value: string]
    'update:oauth2-client-secret': [value: string]
    'update:oauth2-username': [value: string]
    'update:oauth2-password': [value: string]
    'update:oauth2-scope': [value: string]
    'authenticate-oauth2': []
  }>()

  function handleSecurityTypeChange (value: string): void {
    emit('update:security-type', value)
  }
</script>
