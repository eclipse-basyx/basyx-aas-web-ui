<!-- SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors -->
<!-- SPDX-License-Identifier: MIT -->

<template>
  <div class="pa-3">
    <div v-if="!recordTable" class="text-title-small mb-2">{{ resultTitle }}</div>

    <div v-if="metadataNotice" class="text-caption mb-2" role="status">{{ metadataNotice }}</div>

    <div v-if="recordTable && recordTable.undeclaredFields.length > 0" class="text-caption mb-2" role="status">
      Additional returned fields not declared in Record metadata: {{ recordTable.undeclaredFields.join(', ') }}
    </div>

    <OperationRecordsTable v-if="recordTable" :columns="recordColumns" :rows="recordTable.items" :title="nameToDisplay(element)" />

    <v-data-table
      v-else
      density="compact"
      :headers="headers"
      item-value="path"
      :items="rows"
      :items-per-page="10"
    >
      <template #item.value="{ item }">
        <span class="text-break">{{ item.value }}</span>
      </template>
    </v-data-table>
  </div>
</template>

<script setup lang="ts">
  import type { OperationResultElement } from '@/types/OperationResult'
  import type { RecordColumn } from '@/utils/AAS/RecordTableUtils'
  import { useOperationRecordMetadata } from '@/composables/AAS/OperationRecordMetadata'
  import { useReferableUtils } from '@/composables/AAS/ReferableUtils'
  import { operationRecordTable, operationResultRows, recordFieldKey } from '@/utils/AAS/OperationResultUtils'

  const props = defineProps<{ element: OperationResultElement, operationPath?: string }>()
  const { nameToDisplay } = useReferableUtils()
  const headers = [
    { title: 'Element', key: 'path' },
    { title: 'Value', key: 'value' },
    { title: 'Type', key: 'valueType' },
  ]
  const rows = computed(() => operationResultRows(props.element))
  const resultTitle = computed(() => {
    const name = nameToDisplay(props.element)
    if (props.element.idShort === 'Records' && Array.isArray(props.element.value)) {
      return `${name} (${props.element.value.length})`
    }
    return name
  })
  const returnedTable = computed(() => operationRecordTable(props.element, undefined, false))
  const { units, notice: metadataNotice, schema } = useOperationRecordMetadata(
    () => props.operationPath,
    () => props.element.idShort === 'Records' && props.element.modelType === 'SubmodelElementCollection'
      ? returnedTable.value?.fields ?? []
      : undefined,
  )
  const recordTable = computed(() => operationRecordTable(props.element, schema.value))
  const recordColumns = computed<RecordColumn[]>(() => [
    { key: 'record', title: 'Record' },
    ...(recordTable.value?.fields ?? []).map(field => ({
      key: recordFieldKey(field.idShort!),
      title: `${nameToDisplay(field)}${recordTable.value?.undeclaredFields.includes(field.idShort ?? '') ? ' (undeclared)' : ''}`,
      valueType: field.valueType, unit: units.value[field.idShort ?? ''],
    })),
  ])
</script>
