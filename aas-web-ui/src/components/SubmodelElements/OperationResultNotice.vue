<!-- SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors -->
<!-- SPDX-License-Identifier: MIT -->

<template>
  <div class="d-flex align-center ga-2 text-body-small text-medium-emphasis" role="status">
    <v-icon icon="mdi-history" size="small" />

    <div class="d-flex flex-wrap">
      <span class="me-2">Last run · <time :datetime="completedAt" :title="completedAt">{{ formatDate(new Date(completedAt)) }}</time></span>
      <span>{{ readOnly ? 'Temporary, read-only result.' : 'Temporary result.' }} Reloading clears it.</span>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { formatDate } from '@/utils/DateUtils'

  defineProps<{ completedAt: string, readOnly?: boolean }>()
</script>
