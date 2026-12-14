<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-dialog v-model="dialog" fullscreen :opacity="0.84">
    <v-card class="d-flex flex-column" color="transparent">
      <v-toolbar class="pl-3" color="transparent">
        <v-icon :color="fileTypeIcon.color">{{ fileTypeIcon.icon }}</v-icon>

        <v-toolbar-title class="text-title-medium text-white">
          {{ fileName }}
        </v-toolbar-title>

        <v-spacer />
        <v-btn v-if="!loading && !error" color="white" icon="mdi-download" @click="handleDownload" />
        <v-btn color="white" icon="mdi-close" @click="closeDialog" />
      </v-toolbar>

      <v-card-text class="d-flex flex-column fill-height" @click.self="closeDialog">
        <!-- Loading State -->
        <div v-if="loading" class="d-flex align-center justify-center fill-height" @click.self="closeDialog">
          <v-progress-circular color="primary" indeterminate size="64" />
        </div>

        <!-- Error State -->
        <div v-else-if="error" class="d-flex align-center justify-center fill-height" @click.self="closeDialog">
          <v-sheet class="mx-auto pa-6" elevation="8" max-width="500" rounded="lg">
            <v-empty-state
              color="error"
              icon="mdi-alert-circle"
              :text="errorMessage"
              title="Failed to Load File"
            />
          </v-sheet>
        </div>

        <!-- Content Container with click to close -->
        <div v-else class="d-flex align-center justify-center fill-height" @click.self="closeDialog">
          <!-- Image Preview -->
          <img
            v-if="fileContentType === 'image'"
            :alt="fileName"
            class="preview-image"
            :src="previewFileUrl"
          >

          <!-- PDF Preview -->
          <iframe
            v-else-if="fileContentType === 'pdf'"
            class="preview-pdf"
            frameborder="0"
            :src="previewFileUrl"
            type="application/pdf"
          />

          <!-- JSON Preview -->
          <v-sheet v-else-if="fileContentType === 'json'" class="preview-code" elevation="4" rounded="lg">
            <JSONPreview :submodel-element-data="submodelElementData" />
          </v-sheet>

          <!-- XML Preview -->
          <v-sheet v-else-if="fileContentType === 'xml'" class="preview-code" elevation="4" rounded="lg">
            <XMLPreview :submodel-element-data="submodelElementData" />
          </v-sheet>

          <!-- Video Preview -->
          <video
            v-else-if="fileContentType === 'video'"
            class="preview-video"
            controls
            :src="previewFileUrl"
          />

          <!-- Unsupported File Type -->
          <v-sheet
            v-else
            class="mx-auto pa-6"
            elevation="8"
            max-width="500"
            rounded="lg"
          >
            <v-empty-state
              icon="mdi-file-eye-outline"
              text="This file type cannot be previewed in the browser, but you can download it to view it locally."
              title="No Preview Available"
            >
              <template #actions>
                <v-btn
                  class="text-buttonText"
                  color="primary"
                  prepend-icon="mdi-download"
                  rounded="lg"
                  text="Download File"
                  @click="handleDownload"
                />
              </template>
            </v-empty-state>
          </v-sheet>
        </div>
      </v-card-text>

      <v-toolbar color="transparent" />
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
  import { useRoute } from 'vue-router'
  import { useSMEFile } from '@/composables/AAS/SubmodelElements/File'
  import { useSMRepositoryClient } from '@/composables/Client/SMRepositoryClient'
  import { checkContentType, mimeToExtension, rasterImageBlobType, videoContentType } from '@/utils/FileHandling'

  // Props
  interface Props {
    previewDialog: boolean
    previewFile: {
      idShort: string
      contentType: string
    } | null
    fileSubmodel: {
      path: string
    }
  }

  const props = defineProps<Props>()

  // Emits
  const emit = defineEmits<{
    'update:preview-dialog': [value: boolean]
  }>()

  // Composables
  const route = useRoute()
  const { fetchAttachmentFile } = useSMRepositoryClient()
  const { downloadFile: downloadSMEFile } = useSMEFile()

  // State
  const dialog = ref(false)
  const previewFileUrl = ref('')
  const fileBlob = ref<Blob | null>(null)
  const loading = ref(false)
  const error = ref(false)
  const errorMessage = ref('')

  // Computed Properties
  const fileContentType = computed(() => {
    if (!props.previewFile?.contentType) return 'unknown'
    const contentType = props.previewFile.contentType.toLowerCase()
    if (contentType === 'application/pdf') return 'pdf'
    if (contentType.includes('json')) return 'json'
    if (contentType.includes('xml')) return 'xml'
    return checkContentType(contentType)
  })

  const fileTypeIcon = computed(() => {
    switch (fileContentType.value) {
      case 'pdf': {
        return { icon: 'mdi-file-pdf-box', color: 'red' }
      }
      case 'image': {
        return { icon: 'mdi-image', color: 'blue-darken-2' }
      }
      case 'video': {
        return { icon: 'mdi-video', color: 'orange-darken-1' }
      }
      case 'json': {
        return { icon: 'mdi-code-json', color: 'yellow-darken-2' }
      }
      case 'xml': {
        return { icon: 'mdi-xml', color: 'green-darken-2' }
      }
      default: {
        return { icon: 'mdi-file', color: 'grey' }
      }
    }
  })

  const fileName = computed(() => {
    if (!props.previewFile?.idShort) return 'Unknown File'
    const extension = mimeToExtension(props.previewFile.contentType)
    return `${props.previewFile.idShort}.${extension}`
  })

  const filePath = computed(() => {
    if (!props.previewFile) return ''
    const currentPath = (route.query.filePath as string) || ''
    const idShortPath = currentPath ? `${currentPath}.${props.previewFile.idShort}` : props.previewFile.idShort
    return `${props.fileSubmodel.path}/submodel-elements/${idShortPath}`
  })

  /**
   * Constructs a SubmodelElement-like object that can be passed to the Preview components.
   * The Preview components expect an object with modelType, contentType, and path.
   */
  const submodelElementData = computed(() => ({
    modelType: 'File',
    idShort: props.previewFile?.idShort || '',
    contentType: props.previewFile?.contentType || '',
    value: filePath.value + '/attachment',
    path: filePath.value,
  }))

  /**
   * Determines if the file type requires blob loading (image, video, pdf).
   * JSON and XML previews handle their own loading via the Preview components.
   */
  const requiresBlobLoading = computed(() => {
    return ['image', 'video', 'pdf'].includes(fileContentType.value)
  })

  // Watchers
  watch(
    () => props.previewDialog,
    newValue => {
      dialog.value = newValue
      if (newValue) {
        loadFile()
      } else {
        resetState()
      }
    },
  )

  watch(dialog, newValue => {
    emit('update:preview-dialog', newValue)
    if (!newValue) {
      resetState()
    }
  })

  // Methods
  async function loadFile (): Promise<void> {
    // Guard against null previewFile
    if (!props.previewFile) {
      loading.value = false
      return
    }

    // Only load blob for types that need direct blob URL (image, video, pdf)
    // JSON/XML previews handle their own loading
    if (!requiresBlobLoading.value) {
      loading.value = false
      return
    }

    loading.value = true
    error.value = false
    errorMessage.value = ''

    try {
      const blob = await fetchAttachmentFile(filePath.value)

      const type = blob ? await previewType(blob) : undefined
      if (blob && type) {
        fileBlob.value = blob
        previewFileUrl.value = URL.createObjectURL(blob.slice(0, blob.size, type))
      } else if (blob) {
        error.value = true
        errorMessage.value = 'The file content does not match a previewable type. Download it to view it locally.'
      } else {
        error.value = true
        errorMessage.value = 'Could not retrieve the file. Please check if the file exists and try again.'
      }
    } catch (error_) {
      console.error('Error loading file:', error_)
      error.value = true
      errorMessage.value = 'An unexpected error occurred while loading the file.'
    } finally {
      loading.value = false
    }
  }

  // Object URLs share the Web UI origin, so they get a fixed media type that cannot run script when opened as a document.
  async function previewType (blob: Blob): Promise<string | undefined> {
    switch (fileContentType.value) {
      case 'image': {
        return rasterImageBlobType(blob)
      }
      case 'pdf': {
        return 'application/pdf'
      }
      case 'video': {
        return videoContentType(props.previewFile?.contentType ?? '')
      }
    }
  }

  function handleDownload (): void {
    downloadSMEFile(submodelElementData.value)
  }

  function closeDialog (): void {
    dialog.value = false
  }

  function resetState (): void {
    if (previewFileUrl.value) {
      URL.revokeObjectURL(previewFileUrl.value)
      previewFileUrl.value = ''
    }
    fileBlob.value = null
    error.value = false
    errorMessage.value = ''
  }
</script>

<style scoped>
    .preview-image {
        max-height: calc(100vh - 168px);
        max-width: calc(100vw - 64px);
        width: auto;
        height: auto;
        object-fit: contain;
    }

    .preview-video {
        max-height: calc(100vh - 168px);
        max-width: calc(100vw - 64px);
        object-fit: contain;
    }

    .preview-pdf {
        width: 100%;
        max-width: 1000px;
        height: calc(100vh - 168px);
    }

    .preview-code {
        width: 100%;
        max-width: 1200px;
        max-height: calc(100vh - 168px);
        overflow: auto;
    }
</style>
