<!--
SPDX-FileCopyrightText: 2025 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-container class="pa-0" fluid>
    <v-list class="py-0">
      <v-list-item>
        <v-list-item-subtitle>
          <span class="text-body-small">
            <v-icon light size="small">mdi-autorenew</v-icon>
            {{ 'Last sync:' }}
          </span>

          <span
            class="text-body-small ml-2"
            :class="timestamp === 'no sync' ? 'text-error' : 'text-subtitleText'"
          >{{ timestamp }}</span>
        </v-list-item-subtitle>
      </v-list-item>
    </v-list>
  </v-container>
</template>

<script lang="ts" setup>
  defineProps({
    timestamp: {
      type: String,
      default: 'no sync',
    },
  })
</script>
