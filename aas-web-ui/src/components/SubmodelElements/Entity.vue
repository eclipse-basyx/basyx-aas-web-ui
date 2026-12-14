<!--
SPDX-FileCopyrightText: 2024 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-container class="pa-0" fluid>
    <!-- entityType -->
    <v-list-item class="px-1 pb-1 pt-2">
      <v-list-item-title>
        <span class="text-title-small mr-2">{{ 'Entity Type: ' }}</span>

        <v-chip
          border
          color="primary"
          label
          size="x-small"
          style="margin-top: -3px"
        >{{
          entityObject.entityType
        }}</v-chip>
      </v-list-item-title>
    </v-list-item>

    <v-divider v-if="entityObject?.globalAssetId" />
    <!-- globalAssetId -->
    <v-hover v-slot="{ isHovering, props: hoverProps }">
      <v-list-item v-if="entityObject?.globalAssetId" class="px-1 pb-1 py-2 mb-3">
        <template #title>
          <div class="text-title-small mt-2">{{ 'Global Asset ID: ' }}</div>
        </template>

        <template #append>
          <v-btn
            class="mr-2 text-buttonText"
            color="primary"
            :disabled="isDisabled(entityObject.globalAssetId)"
            :loading="isLoading(entityObject.globalAssetId)"
            size="small"
            @click="jump(entityObject.globalAssetId)"
          >Jump</v-btn>
        </template>

        <template #subtitle>
          <div
            v-if="entityObject.globalAssetId"
            v-bind="hoverProps"
            :class="isHovering ? 'cursor-pointer' : ''"
            @click="copyToClipboard(entityObject.globalAssetId, 'Global Asset ID', getCopyIconAsRef())"
          >
            <v-icon v-if="isHovering" class="mr-1" color="subtitleText" size="x-small">{{
              copyIcon
            }}</v-icon>

            <span>{{ entityObject.globalAssetId ? entityObject.globalAssetId : '' }}</span>
          </div>
        </template>
      </v-list-item>
    </v-hover>

    <v-divider v-if="entityObject.specificAssetIds && entityObject.specificAssetIds.length > 0" />
    <!-- specificAssetIds -->
    <v-list-item
      v-if="entityObject.specificAssetIds && entityObject.specificAssetIds.length > 0"
      class="px-1 pb-1 py-2 mb-3"
    >
      <template #title>
        <div class="text-title-small mt-2">{{ 'Specific Asset IDs: ' }}</div>
      </template>

      <template #subtitle>
        <div v-for="specificAssetId in entityObject.specificAssetIds" :key="specificAssetId.name" class="pt-2">
          <v-btn
            class="mr-2 text-buttonText"
            color="primary"
            :disabled="isDisabled(specificAssetId.value)"
            :loading="isLoading(specificAssetId.value)"
            size="small"
            @click="jump(specificAssetId.value)"
          >Jump</v-btn>

          <v-chip
            border
            class="mr-2"
            color="primary"
            label
            size="x-small"
            style="margin-top: -3px"
          >{{
            specificAssetId.name
          }}</v-chip>

          <span>{{ specificAssetId.value }}</span>
        </div>
      </template>
    </v-list-item>
    <!-- Group of contained SubmodelElements -->
    <SubmodelElementGroup
      :sme-locator="'statements'"
      :sme-object="entityObject"
      :top-margin="'mt-1'"
    />
  </v-container>
</template>

<script lang="ts" setup>
  import type { Ref } from 'vue'
  import { useAASHandling } from '@/composables/AAS/AASHandling'
  import { useAASDiscoveryClient } from '@/composables/Client/AASDiscoveryClient'
  import { useClipboardUtil } from '@/composables/ClipboardUtil'
  import { useJumpHandling } from '@/composables/JumpHandling'

  const props = defineProps({
    entityObject: {
      type: Object,
      default: () => ({}),
    },
  })

  // Composables
  const { getAasId } = useAASDiscoveryClient()
  const { fetchAasDescriptor } = useAASHandling()
  const { copyToClipboard } = useClipboardUtil()
  const { jumpToAasByAasDescriptor } = useJumpHandling()

  const disabledStates = ref<any>({})
  const loadingStates = ref<any>({})
  const aasDescriptors = ref<any>({})
  const copyIcon = ref<string>('mdi-clipboard-file-outline')
  function getCopyIconAsRef (): Ref {
    return copyIcon
  }

  // Watchers
  watch(
    () => props.entityObject,
    () => {
      if (props.entityObject.globalAssetId) {
        checkAndSetDisabledState(props.entityObject.globalAssetId)
        loadingStates.value[props.entityObject.globalAssetId] = false
      }
      if (props.entityObject.specificAssetIds) {
        for (const specificAssetId of props.entityObject.specificAssetIds) {
          checkAndSetDisabledState(specificAssetId.name)
          loadingStates.value[specificAssetId.name] = false
        }
      }
    },
  )

  onMounted(() => {
    // initialize disabledStates, loadingStates and
    if (props.entityObject.globalAssetId) {
      checkAndSetDisabledState(props.entityObject.globalAssetId)
      loadingStates.value[props.entityObject.globalAssetId] = false
    }
    if (props.entityObject.specificAssetIds) {
      for (const specificAssetId of props.entityObject.specificAssetIds) {
        checkAndSetDisabledState(specificAssetId.name)
        loadingStates.value[specificAssetId.name] = false
      }
    }
  })

  function checkAndSetDisabledState (assetId: string): void {
    if (props.entityObject.entityType === 'CoManagedEntity') return
    loadingStates.value[assetId] = true
    getAasId(assetId)
      .then(async (aasId: string) => {
        loadingStates.value[assetId] = false
        if (aasId && aasId.trim() !== '') {
          disabledStates.value[assetId] = false
          aasDescriptors.value[assetId] = await fetchAasDescriptor(aasId)
        } else {
          disabledStates.value[assetId] = true
        }
      })
      .catch(() => {
        loadingStates.value[assetId] = false
        disabledStates.value[assetId] = true
      })
  }

  function isDisabled (assetId: string): boolean {
    if (props.entityObject?.entityType && props.entityObject?.entityType === 'CoManagedEntity') return true
    return disabledStates.value[assetId] || false
  }

  function isLoading (assetId: string): boolean {
    return loadingStates.value[assetId] || false
  }

  function jump (assetId: string): void {
    // console.log('Jump to AAS with assetId: ', assetId);
    const aasDescriptor = aasDescriptors.value[assetId]
    jumpToAasByAasDescriptor(aasDescriptor)
  }
</script>
