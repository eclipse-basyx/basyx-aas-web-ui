<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-dialog
    v-model="dialogModel"
    :fullscreen="smAndDown"
    max-width="500"
    :persistent="loading"
  >
    <v-sheet
      :border="!smAndDown"
      :rounded="smAndDown ? undefined : 'lg'"
      :style="smAndDown ? { height: '100vh' } : undefined"
    >
      <v-card-title class="bg-cardHeader">{{ title }}</v-card-title>

      <v-divider />

      <v-card-text>
        <slot>
          Delete descriptor
          <span class="font-weight-medium text-break">{{ descriptor?.id }}</span>
          from the Digital Twin Registry?
        </slot>
      </v-card-text>

      <v-divider />

      <v-card-actions>
        <v-spacer />
        <v-btn :disabled="loading" rounded="lg" text="Cancel" @click="dialogModel = false" />

        <v-btn
          class="text-buttonText"
          color="error"
          :loading="loading"
          rounded="lg"
          text="Delete"
          variant="flat"
          @click="emit('delete')"
        />
      </v-card-actions>
    </v-sheet>
  </v-dialog>
</template>

<script lang="ts" setup>
  import { useDisplay } from 'vuetify'

  const props = withDefaults(
    defineProps<{
      descriptor?: any | null
      loading?: boolean
      modelValue: boolean
      title?: string
    }>(),
    {
      descriptor: null,
      loading: false,
      title: 'Delete AAS Descriptor',
    },
  )

  const emit = defineEmits<{
    (event: 'delete'): void
    (event: 'update:model-value', value: boolean): void
  }>()

  const { smAndDown } = useDisplay()

  const dialogModel = computed({
    get: () => props.modelValue,
    set: value => emit('update:model-value', value),
  })
</script>
