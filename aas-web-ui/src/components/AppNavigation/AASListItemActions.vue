<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-badge
    v-if="item.status === 'offline'"
    color="error"
    icon="mdi-network-strength-4-alert"
    inline
    text-color="buttonText"
  />

  <v-menu v-if="editorMode">
    <template #activator="{ props }">
      <v-btn
        color="listItemText"
        icon
        size="x-small"
        :style="appendButtonPosition"
        variant="plain"
        v-bind="props"
        @click.prevent
      >
        <v-icon size="x-small">mdi-dots-vertical</v-icon>
      </v-btn>
    </template>

    <v-sheet border>
      <v-list class="py-0" dense density="compact" slim>
        <v-list-item @click="emit('download')">
          <template #prepend>
            <v-icon size="x-small">mdi-download</v-icon>
          </template>

          <v-list-item-subtitle>Download AAS</v-list-item-subtitle>
        </v-list-item>

        <v-divider />
        <!-- Open AAS edit dialog -->
        <v-list-item @click="emit('edit')">
          <template #prepend>
            <v-icon size="x-small">mdi-pencil</v-icon>
          </template>

          <v-list-item-subtitle>Edit AAS</v-list-item-subtitle>
        </v-list-item>
        <!-- Delete AAS -->
        <v-list-item @click="emit('delete')">
          <template #prepend>
            <v-icon size="x-small">mdi-delete</v-icon>
          </template>

          <v-list-item-subtitle>Delete AAS</v-list-item-subtitle>
        </v-list-item>

        <v-list-item v-if="infrastructureStore.supportsResourceAccess('AASRepo')" @click="emit('access', 'aas')">
          <template #prepend>
            <v-icon size="x-small">mdi-account-lock</v-icon>
          </template>

          <v-list-item-subtitle>Share</v-list-item-subtitle>
        </v-list-item>

        <v-list-item v-if="canManageDescriptorAccess" @click="emit('access', 'aas-descriptor')">
          <template #prepend>
            <v-icon size="x-small">mdi-file-key</v-icon>
          </template>

          <v-list-item-subtitle>Manage descriptor access</v-list-item-subtitle>
        </v-list-item>

        <v-divider
          v-if="
            item.assetKind === 'Type' ||
              item.assetInformation?.assetKind === 'Type'
          "
        />
        <!-- Create Instance from Type -->
        <v-list-item
          v-if="
            item.assetKind === 'Type' ||
              item.assetInformation?.assetKind === 'Type'
          "
          @click="emit('instance')"
        >
          <template #prepend>
            <v-icon size="x-small">mdi-file-plus</v-icon>
          </template>

          <v-list-item-subtitle>Create Instance from Type</v-list-item-subtitle>
        </v-list-item>

        <v-divider />
        <!-- Copy AAS Endpoint to clipboard -->
        <v-list-item
          @click.stop="
            copyToClipboard(item.path, 'AAS Endpoint', copyIconAsRef)
          "
        >
          <template #prepend>
            <v-icon size="x-small">{{ copyIcon }} </v-icon>
          </template>

          <v-list-item-subtitle>Copy AAS Endpoint</v-list-item-subtitle>
        </v-list-item>
      </v-list>
    </v-sheet>
  </v-menu>

  <template v-else>
    <!-- Download AAS -->
    <v-btn
      v-if="aasRepoURL"
      color="listItemText"
      icon
      size="x-small"
      style="z-index: 9000"
      :style="appendButtonPosition"
      variant="plain"
      @click.stop="emit('download')"
    >
      <v-icon size="x-small">mdi-download</v-icon>
    </v-btn>
  </template>
</template>

<script lang="ts" setup>
  import { useRoute } from 'vue-router'
  import { useClipboardUtil } from '@/composables/ClipboardUtil'
  import { useInfrastructureStore } from '@/store/InfrastructureStore'

  // Status badge and actions of an AAS of AASList, for the append slot of AASListItem
  defineProps<{
    item: any
    canManageDescriptorAccess: boolean
  }>()

  const emit = defineEmits<{
    download: []
    edit: []
    delete: []
    access: [kind: 'aas' | 'aas-descriptor']
    instance: [] // Create an instance from this type AAS
  }>()

  // Vue Router
  const route = useRoute()

  // Composables
  const { copyToClipboard } = useClipboardUtil()

  // Stores
  const infrastructureStore = useInfrastructureStore()

  // Data
  const copyIcon = ref<string>('mdi-clipboard-file-outline')
  // Puts the 14 px icon of the 24 px button 8 px from the text and as close to the border as the selection circle:
  // the margin takes back 10 px of the 8 px gap and the button, left moves the 5 px around the icon into the padding
  const appendButtonPosition = { width: '24px', maxWidth: 'none', height: '24px', marginLeft: '-10px', left: '5px' }

  // Computed Properties
  const aasRepoURL = computed(() => infrastructureStore.getAASRepoURL) // Get the AAS Repository URL from the Store
  const editorMode = computed(() => route.name === 'AASEditor') // Check if the current Route is the AAS Editor
  const copyIconAsRef = computed(() => copyIcon)
</script>
