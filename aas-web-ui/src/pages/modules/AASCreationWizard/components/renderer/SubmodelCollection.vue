<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-card
    v-if="isRepeatable"
    class="collection-segment pa-4"
    rounded="lg"
    variant="flat"
  >
    <div class="d-flex justify-space-between align-center mb-4">
      <div>
        <div class="text-subtitle-1 font-weight-medium">
          {{ getDisplayLabel() }}
        </div>

        <div class="text-body-2 text-medium-emphasis">
          {{ repeatableItems.length }} item<span v-if="repeatableItems.length !== 1">s</span>
        </div>
      </div>

      <v-btn
        color="primary"
        prepend-icon="mdi-plus"
        variant="tonal"
        @click="onAddRepeatableCollection"
      >
        Add New
      </v-btn>
    </div>

    <div v-if="repeatableItems.length === 0" class="text-body-2 text-medium-emphasis">
      No entries added yet.
    </div>

    <v-expansion-panels
      v-else
      v-model="openPanel"
      class="collection-segment pa-4"
      multiple
    >
      <v-expansion-panel
        v-for="(item, index) in repeatableItems"
        :key="`${element.idShort}-${index}`"
        :value="index"
      >
        <v-expansion-panel-title>
          <div class="d-flex justify-space-between align-center w-100 pr-2">
            <div class="text-subtitle-2 font-weight-medium">
              {{ getDisplayLabel() }} {{ index + 1 }}
            </div>

            <v-btn
              color="error"
              prepend-icon="mdi-delete"
              variant="text"
              @click.stop="onRemoveRepeatableCollection(index)"
            >
              Remove
            </v-btn>
          </div>
        </v-expansion-panel-title>

        <v-expansion-panel-text>
          <SubmodelRenderer
            :elements="element.value"
            :form-state="item"
            :show-validation="props.showValidation"
            @update:form-state="onUpdateRepeatableCollection(index, $event)"
          />
        </v-expansion-panel-text>
      </v-expansion-panel>
    </v-expansion-panels>
  </v-card>

  <v-card
    v-else-if="isOptionalSingle && !isPresent"
    class="pa-4"
    rounded="lg"
    variant="flat"
  >
    <div class="d-flex justify-space-between align-center">
      <div class="text-subtitle-1 font-weight-medium">
        {{ getDisplayLabel() }}
      </div>

      <v-btn
        color="primary"
        prepend-icon="mdi-plus"
        variant="tonal"
        @click="onAddCollection"
      >
        Add New
      </v-btn>
    </div>
  </v-card>

  <!-- <v-card v-else class="pa-4"> -->
  <v-expansion-panels v-else v-model="openPanel" multiple>
    <v-expansion-panel :value="0">
      <v-expansion-panel-title>
        <div class="d-flex justify-space-between align-center w-100 pr-2">
          <div class="text-subtitle-1 font-weight-medium">
            {{ getDisplayLabel() }}
          </div>

          <v-btn
            v-if="isOptionalSingle"
            color="error"
            prepend-icon="mdi-delete"
            variant="text"
            @click.stop="onRemoveCollection"
          >
            Remove
          </v-btn>
        </div>
      </v-expansion-panel-title>

      <v-expansion-panel-text>
        <SubmodelRenderer
          :elements="element.value"
          :form-state="collectionValue"
          :show-validation="props.showValidation"
          @update:form-state="onCollectionUpdate"
        />
      </v-expansion-panel-text>
    </v-expansion-panel>
  </v-expansion-panels>
  <!-- </v-card> -->
</template>

<script lang="ts" setup>
  import type { FormStateObject, FormStateValue } from '../../types/form'
  import type { SubmodelElementCollectionElement } from '../../types/template'
  import {
    isOptionalSingleElement,
    isRepeatableElement,
  } from '../../utils/cardinalityUtils'
  import { createInitialFormState } from '../../utils/createInitialFormState'
  import { asFormStateObject,
           asFormStateObjectArray,
           formatLabel,
           formatRepeatedElementBaseLabel,
  } from '../../utils/formFieldUtils'
  import { addopenPanelIndex, appendListItem, removeAndReindexOpenPanels, removeListItem, updateListItem } from '../../utils/subModelListUtils'
  import SubmodelRenderer from './SubmodelRenderer.vue'

  const props = defineProps<{
    element: SubmodelElementCollectionElement
    modelValue: FormStateValue
    showValidation?: boolean
  }>()

  const emit = defineEmits<{
    (e: 'update:model-value', value: FormStateValue): void
  }>()

  const openPanel = ref<number[]>([0])

  const collectionValue = computed<FormStateObject>(() => {
    return asFormStateObject(props.modelValue)
  })

  function onCollectionUpdate (value: FormStateObject): void {
    emit('update:model-value', value)
  }

  // helpers to check cardinality
  const isOptionalSingle = computed<boolean>(() => {
    return isOptionalSingleElement(props.element)
  })

  const isRepeatable = computed<boolean>(() => {
    return isRepeatableElement(props.element)
  })

  const isPresent = computed<boolean>(() => {
    return props.modelValue !== null
  })
  const repeatableItems = computed<FormStateObject[]>(() => {
    return asFormStateObjectArray(props.modelValue)
  })

  function createCollectionInstance (): FormStateObject {
    return Array.isArray(props.element.value) ? createInitialFormState(props.element.value) : {}
  }
  async function onAddCollection (): Promise<void> {
    emit('update:model-value', createCollectionInstance())
    await nextTick()
    openPanel.value = [0]
  }

  function onRemoveCollection (): void {
    emit('update:model-value', null)
    openPanel.value = []
  }
  // rendering {0..*} collection items
  async function onAddRepeatableCollection (): Promise<void> {
    const newItem = createCollectionInstance()
    const updated = appendListItem(repeatableItems.value, newItem)

    emit('update:model-value', updated)

    await nextTick()
    const newIndex = updated.length - 1
    openPanel.value = addopenPanelIndex(openPanel.value, newIndex)
  }

  function onRemoveRepeatableCollection (index: number): void {
    const updated = removeListItem(repeatableItems.value, index)
    emit('update:model-value', updated)

    openPanel.value = removeAndReindexOpenPanels(openPanel.value, index)
  }

  function onUpdateRepeatableCollection (index: number, value: FormStateObject): void {
    const updated = updateListItem(repeatableItems.value, index, value)
    emit('update:model-value', updated)
  }

  function getDisplayLabel (): string {
    if (isRepeatable.value) {
      return formatRepeatedElementBaseLabel(props.element.idShort)
    }

    return formatLabel(props.element.idShort)
  }
</script>
