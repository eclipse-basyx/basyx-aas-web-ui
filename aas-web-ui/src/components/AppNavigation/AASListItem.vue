<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-list-item
    :active="selected"
    base-color="listItem"
    :border="selected ? `primary ${pinned ? 'md' : 'sm'}` : 'listItem sm'"
    class="mt-2 mx-2"
    :class="{ 'fade-selection': fadeSelection }"
    color="primarySurface"
    :prepend-gap="8"
    :ripple="{ class: 'text-primarySurface' }"
    :style="{
      'border-color': borderColor(selected),
      '--fade-border-color': borderColor(false),
    }"
    variant="tonal"
    @click="emit('select')"
  >
    <template #prepend>
      <v-icon
        :class="selected ? undefined : 'opacity-60'"
        :color="selected ? 'primary' : 'listItem'"
        :icon="selected ? 'mdi-check-circle' : 'mdi-circle-outline'"
        size="20"
      />
    </template>

    <!-- Tooltip with idShort and id -->
    <v-tooltip v-if="!isMobile" activator="parent" transition="slide-x-transition">
      <!-- AAS ID -->
      <div v-if="item.id" class="text-body-small">
        <span class="font-weight-bold">{{ 'ID: ' }}</span>
        {{ item.id }}
      </div>
      <!-- AAS idShort -->
      <div v-if="item.idShort" class="text-body-small">
        <span class="font-weight-bold"> {{ 'idShort: ' }}</span>
        {{ item.idShort }}
      </div>

      <v-divider v-if="item.administration?.version" class="my-1" />
      <!-- AAS administrative information -->
      <div v-if="item.administration?.version" class="text-body-small">
        <span class="font-weight-bold">{{ 'Version: ' }}</span>
        {{ versionRevisionToDisplay(item.administration.version, item.administration.revision) }}
      </div>
    </v-tooltip>

    <v-list-item-title class="text-primary">
      {{ nameToDisplay(item) }}
    </v-list-item-title>

    <v-list-item-subtitle class="text-listItemText">{{ item.id }}</v-list-item-subtitle>

    <template v-if="$slots.append" #append>
      <slot name="append" />
    </template>
  </v-list-item>
</template>

<script lang="ts" setup>
  import { useTheme } from 'vuetify'
  import { useReferableUtils } from '@/composables/AAS/ReferableUtils'
  import { useNavigationStore } from '@/store/NavigationStore'
  import { versionRevisionToDisplay } from '@/utils/AAS/SemanticIdUtils'

  // One AAS of an AAS list, in the list or as the selected AAS above it; the append slot takes its actions
  defineProps<{
    item: any
    selected: boolean
    pinned?: boolean // Shown above the list, with a thicker border
    fadeSelection?: boolean // Fades background and border in from unselected
  }>()

  const emit = defineEmits<{
    select: [] // Selects the AAS, or deselects it if selected
  }>()

  // Composables
  const { nameToDisplay } = useReferableUtils()

  // Stores
  const navigationStore = useNavigationStore()

  // Vuetify
  const theme = useTheme()

  // Computed Properties
  const isMobile = computed(() => navigationStore.getIsMobile)
  const primaryColor = computed(() => theme.current.value.colors.primary)
  const listItemColor = computed(() => theme.current.value.colors.listItem)

  // Methods
  function borderColor (selectedState: boolean): string {
    return String(selectedState ? primaryColor.value : listItemColor.value)
  }
</script>

<style scoped>
  /* Fades background and border in from unselected, see fadeSelection */
  .fade-selection {
    animation: fade-selection-border 0.3s ease-out;
  }

  .fade-selection > :deep(.v-list-item__underlay),
  .fade-selection > :deep(.v-list-item__overlay) {
    animation: fade-selection-background 0.3s ease-out;
  }

  @keyframes fade-selection-border {
    from {
      border-color: var(--fade-border-color);
      border-width: 1px;
    }
  }

  @keyframes fade-selection-background {
    from {
      background: rgb(var(--v-theme-listItem));
    }
  }
</style>
