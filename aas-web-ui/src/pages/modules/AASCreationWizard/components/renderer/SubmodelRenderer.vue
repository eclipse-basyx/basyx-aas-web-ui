<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-row>
    <v-col v-for="(element, index) in visibleElements" :key="element.idShort" cols="12" :md="getMdCols(element, index, visibleElements)">
      <!-- Leaf fields -->
      <SubmodelDataElement
        v-if="isLeafElement(element)"
        :element="element"
        :model-value="props.formState[element.idShort]"
        :show-validation="props.showValidation"
        @update:model-value="updateFieldValue(element.idShort, $event)"
      />

      <!-- Collection  -->
      <SubmodelCollection
        v-else-if="isSubmodelElementCollectionElement(element)"
        :element="element"
        :model-value="props.formState[element.idShort]"
        :show-validation="props.showValidation"
        @update:model-value="updateFieldValue(element.idShort, $event)"
      />

      <!-- List elements -->
      <SubmodelList
        v-else-if="isSubmodelElementListElement(element)"
        :element="element"
        :model-value="props.formState[element.idShort]"
        :show-validation="props.showValidation"
        @update:model-value="updateFieldValue(element.idShort, $event)"
      />
    </v-col>
  </v-row>
</template>

<script lang="ts" setup>
  import type { FormStateObject, FormStateValue } from '../../types/form'
  import type { TemplateElement } from '../../types/template'
  import {
    isLeafElement,
    isSubmodelElementCollectionElement,
    isSubmodelElementListElement,
  } from '../../utils/checkTemplateFields'
  import SubmodelCollection from './SubmodelCollection.vue'
  import SubmodelDataElement from './SubmodelDataElement.vue'
  import SubmodelList from './SubmodelList.vue'

  const props = defineProps<{
    elements: TemplateElement[]
    formState: FormStateObject
    showValidation?: boolean
  }>()

  const emit = defineEmits<{
    (e: 'update:form-state', value: FormStateObject): void
  }>()

  const visibleElements = computed(() => {
    return props.elements.filter(element => !shouldHideElement(element))
  })

  function updateFieldValue (idShort: string, value: FormStateValue): void {
    emit('update:form-state', {
      ...props.formState,
      [idShort]: value,
    })
  }

  function isHalfWidthElement (element: TemplateElement): boolean {
    return element.modelType === 'Property' || element.modelType === 'File'
  }

  function getMdCols (element: TemplateElement, index: number, elements: TemplateElement[]): number {
    if (!isHalfWidthElement(element)) {
      return 12
    }

    const prevElement = elements[index - 1]
    const nextElement = elements[index + 1]

    const nextIsFullWidth = nextElement && !isHalfWidthElement(nextElement)
    const prevIsFullWidth = prevElement && !isHalfWidthElement(prevElement)

    if (nextIsFullWidth || prevIsFullWidth) {
      return 12
    }

    return 6
  }
  function shouldHideElement (element: TemplateElement): boolean {
    return element.idShort === 'AssetSpecificProperties'
  }
</script>
