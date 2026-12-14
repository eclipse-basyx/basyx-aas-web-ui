<!--
SPDX-FileCopyrightText: 2025 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-text-field
    v-model="textValue"
    :append-icon="showDeleteButton ? 'mdi-delete' : undefined"
    bg-color="surface"
    density="comfortable"
    :error-messages="errorMessages"
    :label="label"
    variant="outlined"
    @click:append="handleAppendClick"
  >
    <template #append-inner>
      <v-btn
        v-if="showGenerateIriButton"
        border

        color="primary"
        size="small"
        slim
        text="Generate IRI"
        variant="text"
        @click.stop="textValue = generateIri(type!)"
      />
    </template>
  </v-text-field>
</template>

<script lang="ts" setup>
  import { useIDUtils } from '@/composables/IDUtils'

  // Composables
  const { generateIri } = useIDUtils()

  type Props = {
    label: string
    modelValue: string | null
    errorMessages?: string | string[] | null
    showDeleteButton?: boolean
  } & ({ showGenerateIriButton: true, type: string } | { showGenerateIriButton?: false, type?: never })

  const props = defineProps<Props>()

  const emit = defineEmits<{
    (event: 'update:model-value', value: string | null): void
    (event: 'click:delete'): void
  }>()

  const textValue = ref<string | null>(props.modelValue)

  watch(textValue, newValue => {
    if (newValue === '') {
      emit('update:model-value', null)
      textValue.value = null
    } else {
      emit('update:model-value', newValue)
    }
  })

  watch(
    () => props.modelValue,
    newValue => {
      textValue.value = newValue
    },
  )

  function handleAppendClick (): void {
    if (props.showDeleteButton) {
      emit('click:delete')
    }
  }
</script>
