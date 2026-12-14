<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <!-- Menu, only when the EDC BFF allows writes -->
  <v-menu v-if="managementWritesAllowed">
    <template #activator="{ props: menuProps }">
      <v-btn
        v-bind="menuProps"
        class="mx-0"
        icon="mdi-dots-vertical"
        variant="plain"
      />
    </template>

    <v-sheet border>
      <v-list class="py-0" density="compact">

        <!-- Create Dialogs -->
        <v-tooltip
          v-for="createAction in createActions"
          :key="createAction.title"
          location="bottom"
        >
          <template #activator="{ props: tooltipProps }">
            <v-list-item slim v-bind="tooltipProps" @click="createAction.onClick()">
              <template #prepend>
                <v-icon size="small">mdi-plus</v-icon>
              </template>
              {{ createAction.title }}
            </v-list-item>
          </template>

          <span>{{ createAction.tooltip }}</span>
        </v-tooltip>

      </v-list>
    </v-sheet>
  </v-menu>

  <!-- Instead of the menu, when the EDC BFF allows no writes for this user, with the reason as tooltip -->
  <v-tooltip
    v-else-if="statusLoaded"
    location="bottom"
    max-width="400"
    :text="readOnlyText"
  >
    <template #activator="{ props: tooltipProps }">
      <v-icon
        v-bind="tooltipProps"
        :aria-label="readOnlyText"
        class="mx-3"
        icon="mdi-lock-outline"
        size="small"
      />
    </template>
  </v-tooltip>
</template>

<script lang="ts" setup>
  // Create menu of an EDC resource tab, or a lock when the user may not write to the EDC
  const props = defineProps<{
    labelPlural: string // e.g. `Assets`
    proxyId: string
    createActions: Array<{ title: string, tooltip: string, onClick: () => void }>
    managementWritesAllowed: boolean
    statusLoaded: boolean // Without the status, neither menu nor lock is shown
  }>()

  // Computed properties
  // The BFF reports the permission of the signed-in user: the proxy's flag and, with JWT auth, one of its roles
  const readOnlyText = computed(() => `Read-only: you may not create, edit or delete ${props.labelPlural} through the EDC proxy "${props.proxyId}". `
    + 'The EDC BFF allows it when allowManagementWrites is set for this proxy and, with JWT auth, you have one of its managementWriteRoles.')
</script>
