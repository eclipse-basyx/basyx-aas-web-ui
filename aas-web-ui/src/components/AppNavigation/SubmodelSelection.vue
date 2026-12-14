<!--
SPDX-FileCopyrightText: 2025 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-sheet border class="mt-4" rounded>
    <v-data-table-virtual
      v-model="selectedSubmodels"
      density="compact"
      fixed-header
      :headers="headers"
      item-value="smId"
      :items="submodelIds"
      :loading="loading"
      show-select
      style="overflow-y: auto; max-height: 300px"
    >
      <template #[`header.smId`]>
        <div class="font-weight-bold">Submodel</div>
      </template>

      <template #[`item.smId`]="{ item }">
        <div>
          {{ nameToDisplay(item.submodel) }}
        </div>

        <div class="opacity-60">
          {{ item.smId }}
        </div>
      </template>
    </v-data-table-virtual>
  </v-sheet>
</template>

<script setup lang="ts">
  import { useReferableUtils } from '@/composables/AAS/ReferableUtils'

  const { nameToDisplay } = useReferableUtils()

  const props = defineProps<{
    selected: string[]
    submodelIds: any[]
    loading?: boolean
  }>()

  const selectedSubmodels = ref<string[]>([])
  const headers = [{ title: 'Submodel', align: 'start', sortable: false, key: 'smId' }] as any

  watch(
    () => selectedSubmodels.value,
    value => {
      emit('update:selected', value)
    },
  )

  watch(
    () => props.selected,
    value => {
      selectedSubmodels.value = value
    },
    { immediate: true },
  )

  const emit = defineEmits<{
    (event: 'update:selected', value: string[]): void
  }>()
</script>
