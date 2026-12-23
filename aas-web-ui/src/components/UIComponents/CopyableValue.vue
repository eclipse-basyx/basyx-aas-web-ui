<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <span
    :class="isHovering ? 'cursor-pointer' : ''"
    data-testid="copyable-value"
    @click="copy"
    @mouseenter="isHovering = true"
    @mouseleave="isHovering = false"
  >
    <slot name="prepend" />
    <v-icon v-if="isHovering" class="mr-1" color="subtitleText" size="x-small">{{ copyIcon }}</v-icon>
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
  const isHovering = ref(false)
  const copyIcon = ref<string>('mdi-clipboard-file-outline')

  // Methods
  function copy (): void {
    if (hasContent(props.value)) {
      copyToClipboard(props.value, props.copyTitle, copyIcon)
    }
  }
</script>
