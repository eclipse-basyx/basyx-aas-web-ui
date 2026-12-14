<!--
SPDX-FileCopyrightText: 2024 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-container class="pa-0" fluid>
    <v-card class="pdfCard" style="transform: translateY(0px)">
      <iframe
        v-if="pdfUrl"
        frameBorder="0"
        height="600px"
        :src="pdfUrl"
        style="margin-bottom: -5px"
        title="PDF preview"
        width="100%"
      />

      <v-alert v-else-if="!loading" density="compact" type="warning" variant="outlined">
        PDF preview unavailable.
        <a v-if="originalUrl" :href="originalUrl" rel="noopener noreferrer" target="_blank">Open original document</a>
      </v-alert>
    </v-card>
  </v-container>
</template>

<script lang="ts" setup>
  import { useSMEFile } from '@/composables/AAS/SubmodelElements/File'
  import { useSMRepositoryClient } from '@/composables/Client/SMRepositoryClient'
  import { isPdfContentType } from '@/utils/FileHandling'

  interface PreviewElement {
    modelType?: string
    contentType?: string
    path?: string
    value?: unknown
  }

  const props = defineProps<{ submodelElementData: PreviewElement }>()
  const { valueUrl } = useSMEFile()
  const { fetchAttachmentFile } = useSMRepositoryClient()
  const pdfUrl = ref('')
  const loading = ref(false)

  const originalUrl = computed(() => {
    const element = props.submodelElementData
    if (!isPdfContentType(element.contentType) || typeof element.value !== 'string') return
    const { url, isExternal } = valueUrl(element)
    if (isExternal) {
      const original = new URL(url)
      if (original.origin !== window.location.origin) return original.href
    }
  })

  watchEffect(async onCleanup => {
    let active = true
    let objectUrl = ''
    onCleanup(() => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    })

    pdfUrl.value = ''
    loading.value = true
    const element = props.submodelElementData
    try {
      if (!isPdfContentType(element.contentType) || typeof element.value !== 'string' || !element.value) return

      if (element.modelType === 'Blob') {
        // Older Blob elements wrap an already base64-encoded PDF in another layer of base64.
        const decoded = atob(element.value)
        if (decoded.startsWith('%PDF-')) {
          pdfUrl.value = 'data:application/pdf;base64,' + element.value
        } else if (atob(decoded).startsWith('%PDF-')) {
          pdfUrl.value = 'data:application/pdf;base64,' + decoded
        }
      } else if (element.modelType === 'File') {
        const blob = await loadFile(element)
        if (!active || !blob || !isPdfContentType(blob.type)) return
        const signature = await blob.slice(0, 5).text()
        if (active && signature === '%PDF-') {
          objectUrl = URL.createObjectURL(blob.slice(0, blob.size, 'application/pdf'))
          pdfUrl.value = objectUrl
        }
      }
    } catch {
      // Invalid base64 and unreadable external files have no preview.
    } finally {
      if (active) loading.value = false
    }
  })

  async function loadFile (element: PreviewElement): Promise<Blob | undefined> {
    const { url, isExternal } = valueUrl(element)
    if (!url) return
    if (isExternal) {
      const response = await fetch(url, { credentials: 'omit' })
      return response.ok ? response.blob() : undefined
    }
    if (element.path) return fetchAttachmentFile(element.path, 'blob')
  }
</script>
