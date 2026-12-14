<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-dialog v-model="open" :fullscreen="isMobile" :max-width="isMobile ? undefined : '600px'">
    <v-sheet
      border
      class="d-flex flex-column"
      :rounded="isMobile ? undefined : 'lg'"
      :style="isMobile ? { height: '100vh' } : undefined"
    >
      <v-card-title class="bg-cardHeader">FCIL template</v-card-title>
      <v-divider />

      <v-card-text
        class="d-flex flex-column ga-4 overflow-y-auto"
        :style="isMobile ? { flex: '1 1 auto', minHeight: '0' } : undefined"
      >
        <p class="text-body-medium">
          The export fills in the Fire Certificate Inventory List template of UNIFE (TGFS.06, revision 06).
          UNIFE's terms of use do not allow passing it on, so it is not part of this application: download it from the
          UNIFE website and select it here. This browser remembers it for the next exports.
        </p>

        <p class="text-body-medium">
          Only the <strong>English</strong> version works. The German version has other sheet names, list entries and
          rows, so it is rejected.
        </p>

        <div>
          <v-btn
            append-icon="mdi-open-in-new"
            :href="FCIL_TEMPLATE_PAGE"
            rel="noopener noreferrer"
            size="small"
            target="_blank"
            variant="tonal"
          >
            UNIFE Fire Safety List
          </v-btn>
        </div>

        <v-file-input
          v-model="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          density="compact"
          hide-details="auto"
          label="FCIL template, English (.xlsx)"
          prepend-icon=""
          prepend-inner-icon="mdi-microsoft-excel"
          variant="outlined"
        />

        <v-alert
          v-if="error"
          density="compact"
          :text="error"
          type="error"
          variant="tonal"
        />
      </v-card-text>

      <v-divider />

      <v-card-actions>
        <v-spacer />
        <v-btn rounded="lg" text="Cancel" @click="open = false" />

        <v-btn
          class="text-buttonText"
          color="primary"
          :disabled="!file"
          :loading="loading"
          rounded="lg"
          text="Download FCIL"
          variant="flat"
          @click="file && emit('select', file)"
        />
      </v-card-actions>
    </v-sheet>
  </v-dialog>
</template>

<script lang="ts" setup>
  import { useNavigationStore } from '@/store/NavigationStore'
  import { FCIL_TEMPLATE_PAGE } from '../utils/templateStorage'

  defineOptions({
    name: 'RailwayFireProtectionFcilTemplateDialog',
  })

  // Props
  defineProps<{
    /** Why the last template could not be used */
    error: string
    loading: boolean
  }>()

  // Emits
  const emit = defineEmits<{
    select: [file: File]
  }>()

  // Stores
  const navigationStore = useNavigationStore()

  // Reactive data
  const open = defineModel<boolean>({ required: true })
  const file = ref<File | null>(null)

  // Computed properties
  const isMobile = computed(() => navigationStore.getIsMobile)

  // Watchers
  watch(open, isOpen => {
    if (!isOpen) {
      file.value = null
    }
  })
</script>
