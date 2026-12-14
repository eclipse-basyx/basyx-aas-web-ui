<!--
SPDX-FileCopyrightText: 2024 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-container class="pa-0" fluid>
    <v-card>
      <v-img
        v-if="imageUrl"
        contain
        max-height="100%"
        max-width="100%"
        :src="imageUrl"
        @error="errorLoadingImage = true"
      />
      <!-- Error Message -->
      <v-alert
        v-if="errorLoadingImage || (!imageUrl && !loading)"
        density="compact"
        text="No Image found at given Path!"
        type="warning"
        variant="outlined"
      />
    </v-card>
  </v-container>
</template>

<script lang="ts" setup>
  import { useSMEFile } from '@/composables/AAS/SubmodelElements/File'

  const props = defineProps<{ submodelElementData: { modelType?: string, contentType?: string, path?: string, value?: unknown } }>()
  const { valueBlob } = useSMEFile()
  const imageUrl = ref('')
  const loading = ref(false)
  const errorLoadingImage = ref(false)

  watchEffect(async onCleanup => {
    let active = true
    let url = ''
    onCleanup(() => {
      active = false
      if (url.startsWith('blob:')) URL.revokeObjectURL(url)
    })

    imageUrl.value = ''
    errorLoadingImage.value = false
    loading.value = true
    const element = props.submodelElementData
    try {
      if (element.modelType === 'File') {
        url = await valueBlob(element)
        if (!active) {
          if (url.startsWith('blob:')) URL.revokeObjectURL(url)
          return
        }
      } else if (element.modelType === 'Blob' && typeof element.value === 'string') {
        url = `data:${element.contentType};base64,${atob(element.value)}`
      }
      imageUrl.value = url
    } catch {
      // Invalid base64 has no preview.
    } finally {
      if (active) loading.value = false
    }
  })
</script>
