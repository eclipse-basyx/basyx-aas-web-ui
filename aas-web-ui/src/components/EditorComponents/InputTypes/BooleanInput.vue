<!--
SPDX-FileCopyrightText: 2025 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-checkbox v-model="booleanValue" density="comfortable" :label="label" />
</template>

<script lang="ts" setup>

  const props = defineProps<{
    label: string
    modelValue: boolean | string
  }>()

  const emit = defineEmits<{
    (event: 'update:model-value', value: boolean): void
  }>()

  const booleanValue = ref<boolean>(
    typeof props.modelValue === 'string' ? props.modelValue.toLowerCase() === 'true' : props.modelValue,
  )

  watch(booleanValue, newValue => {
    emit('update:model-value', newValue)
  })

  watch(
    () => props.modelValue,
    newValue => {
      booleanValue.value = typeof newValue === 'string' ? newValue.toLowerCase() === 'true' : newValue
    },
  )
</script>
