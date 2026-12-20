<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-list-item
    :active="selected"
    base-color="listItem"
    :border="selected ? 'primary sm' : 'listItem sm'"
    class="mt-2 mx-0"
    color="primarySurface"
    :style="{ 'border-color': borderColor }"
    variant="tonal"
    @click="emit('select')"
  >
    <template #prepend>
      <v-btn
        class="edc-resource-icon ml-n1"
        color="primary"
        :icon="icon"
        size="x-small"
        variant="plain"
        @click.stop
      />
    </template>

    <v-tooltip
      activator="parent"
      transition="slide-x-transition"
    >
      <!-- ID -->
      <div v-if="resourceId" class="text-body-small">
        <span class="font-weight-bold">{{ 'ID: ' }}</span>
        {{ resourceId }}
      </div>

      <!-- Created At -->
      <div v-if="resource['createdAt']" class="text-body-small mt-1">
        <span class="font-weight-bold">{{ 'Created: ' }}</span>
        {{ new Date(resource['createdAt']).toISOString() }}
      </div>

      <slot name="tooltip" />
    </v-tooltip>

    <v-list-item-title class="text-primary">
      <slot name="title" />
    </v-list-item-title>

    <v-list-item-subtitle class="text-listItemText">
      <slot name="subtitle" />
    </v-list-item-subtitle>

    <template #append>
      <v-menu>
        <template #activator="{ props: menuProps }">
          <v-btn
            color="listItemText"
            icon
            size="x-small"
            variant="plain"
            v-bind="menuProps"
            @click.prevent
          >
            <v-icon size="x-small">mdi-dots-vertical</v-icon>
          </v-btn>
        </template>

        <v-sheet border>
          <v-list class="py-0" density="compact" slim>

            <template v-if="editable">
              <!-- Update -->
              <v-list-item @click="emit('edit')">
                <template #prepend>
                  <v-icon size="x-small">mdi-pencil</v-icon>
                </template>

                <v-list-item-subtitle>Edit {{ label }}</v-list-item-subtitle>
              </v-list-item>

              <!-- Delete -->
              <v-list-item @click="emit('delete')">
                <template #prepend>
                  <v-icon size="x-small">mdi-delete</v-icon>
                </template>

                <v-list-item-subtitle>Delete {{ label }}</v-list-item-subtitle>
              </v-list-item>

              <v-divider />
            </template>
            <!-- Copy ID to clipboard -->
            <v-list-item @click.stop="copyId()">
              <template #prepend>
                <v-icon size="x-small">{{ copyIcon }} </v-icon>
              </template>

              <v-list-item-subtitle>Copy {{ label }} ID</v-list-item-subtitle>
            </v-list-item>
          </v-list>
        </v-sheet>
      </v-menu>
    </template>
  </v-list-item>
</template>

<script lang="ts" setup>
  import { useTheme } from 'vuetify'
  import { useClipboardUtil } from '@/composables/ClipboardUtil'
  import { edcResourceId } from '@/pages/modules/EclipseDataspaceConnector/composables/EdcResourceId'

  const props = defineProps<{
    resource: any
    label: string // e.g. `Asset`, used in the menu texts
    icon: string
    selected: boolean
    editable?: boolean // Offers Edit and Delete, only when the EDC BFF allows writes
  }>()

  const emit = defineEmits<{
    (event: 'select' | 'edit' | 'delete'): void
  }>()

  // Composables
  const { copyToClipboard } = useClipboardUtil()

  // Vuetify
  const theme = useTheme()

  // Data
  const copyIcon = ref<string>('mdi-clipboard-file-outline')

  // Computed properties
  const resourceId = computed(() => edcResourceId(props.resource))

  const borderColor = computed(() => {
    const colors = theme.current.value.colors
    return `${props.selected ? colors.primary : colors.listItem} !important`
  })

  function copyId (): void {
    copyToClipboard(resourceId.value, `${props.label} ID`, copyIcon)
  }
</script>

<style scoped>
  .edc-resource-icon {
    z-index: 9000;
  }
</style>
