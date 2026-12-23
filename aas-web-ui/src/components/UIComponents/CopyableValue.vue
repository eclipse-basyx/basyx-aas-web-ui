<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <span data-testid="copyable-value">
    <slot name="prepend" />
    <!-- Before the value, so truncated values keep it visible; negative margin keeps the line height -->
    <v-btn
      v-if="hasContent(value)"
      :aria-label="copyTitle ? `Copy ${copyTitle}` : 'Copy'"
      class="mr-1 my-n1 text-medium-emphasis"
      density="comfortable"
      icon
      size="x-small"
      variant="text"
      @click="copy"
    >
      <v-icon :icon="copyIcon" size="x-small" />
    </v-btn>

    <span>{{ value }}</span>
  </span>
</template>

<script setup lang="ts">
  import { useClipboardUtil } from '@/composables/ClipboardUtil'
  import { hasContent } from '@/utils/StringUtils'

  // Composables
  const { copyToClipboard } = useClipboardUtil()

  // Props
  const props = defineProps({
    value: {
      type: String,
      default: '',
    },
    copyTitle: {
      type: String,
      default: '',
    },
  })

  // Data
  const copyIcon = ref<string>('mdi-clipboard-file-outline')

  // Methods
  function copy (): void {
    copyToClipboard(props.value, props.copyTitle, copyIcon)
  }
</script>
