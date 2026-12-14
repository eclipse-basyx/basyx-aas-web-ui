<!--
SPDX-FileCopyrightText: 2024 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-list-item class="pt-0">
    <v-list-item-title :class="isOperationVariable ? 'pt-2' : ''">
      <v-text-field
        v-model="newStringValue"
        auto-grow
        :clearable="(isFocused || stringValue.value != newStringValue) && !isOperationVariable && isEditable"
        density="compact"
        :focused="isFocused"
        :hide-details="isOperationVariable ? true : false"
        :hint="stringValue.value == newStringValue ? '' : 'Current value not yet saved.'"
        :label="isOperationVariable ? stringValue.idShort : ''"
        :readonly="isOutputVariable || !isEditable"
        :rows="1"
        variant="outlined"
        @keydown.enter="updateValue()"
        @update:focused="setFocus(!isFocused)"
        @update:model-value="setFocus(true)"
      >
        <!-- Update Value Button -->
        <template #append-inner>
          <v-btn
            v-if="(isFocused || stringValue.value != newStringValue) && !isOperationVariable && isEditable"
            class="text-buttonText"
            color="primary"
            size="small"
            style="right: -4px"
            variant="elevated"
            @click.stop="updateValue()"
          >
            <v-icon>mdi-upload</v-icon>
          </v-btn>
        </template>
      </v-text-field>
    </v-list-item-title>
  </v-list-item>
</template>

<script lang="ts" setup>
  import { useSMEHandling } from '@/composables/AAS/SMEHandling'
  import { useRequestHandling } from '@/composables/RequestHandling'
  import { useAASStore } from '@/store/AASDataStore'

  // Stores
  const aasStore = useAASStore()

  // Composables
  const { patchRequest } = useRequestHandling()
  const { fetchAndDispatchSme } = useSMEHandling()

  const props = defineProps({
    stringValue: {
      type: Object,
      default: () => ({}),
    },
    isOperationVariable: {
      type: Boolean,
      default: false,
    },
    variableType: {
      type: String,
      default: 'number',
    },
    isEditable: {
      type: Boolean,
      default: true,
    },
  })

  const emit = defineEmits<{
    (event: 'update-value', updatedStringValue: any): void
  }>()

  // Data
  const newStringValue = ref<string>('')
  const isFocused = ref<boolean>(false)
  const lastSubmittedValue = ref<unknown>()

  // Computed Properties
  const selectedNode = computed(() => aasStore.getSelectedNode)
  const isOperationVariable = computed(() => {
    return props.isOperationVariable == undefined ? false : props.isOperationVariable
  })
  const isOutputVariable = computed(() => {
    return props.isOperationVariable == undefined ? false : props.variableType == 'outputVariables'
  })

  // Watchers
  watch(
    () => selectedNode.value,
    selectedNodeValue => {
      newStringValue.value = selectedNodeValue && Object.keys(selectedNodeValue).length > 0 ? props.stringValue.value : ''
      setFocus(false)
    },
  )

  watch(
    () => props.stringValue,
    propsStringValue => {
      newStringValue.value = propsStringValue.value
      lastSubmittedValue.value = propsStringValue.value
    },
    { deep: true },
  )

  onMounted(() => {
    newStringValue.value = props.stringValue.value
    lastSubmittedValue.value = props.stringValue.value
  })

  function updateValue (): void {
    if (isOperationVariable.value) {
      if (newStringValue.value === props.stringValue.value || newStringValue.value === lastSubmittedValue.value) return
      lastSubmittedValue.value = newStringValue.value
      emit('update-value', newStringValue.value)
      return
    }

    const path = `${props.stringValue.path}/$value`
    const content = JSON.stringify(newStringValue.value)
    const headers = new Headers()
    headers.append('Content-Type', 'application/json')
    const context = `updating ${props.stringValue.modelType} "${props.stringValue.idShort}"`
    const disableMessage = false
    patchRequest(path, content, headers, context, disableMessage).then((response: any) => {
      if (response.success) {
        // After successful patch request fetch and dispatch updated SME
        fetchAndDispatchSme(selectedNode.value.path, false)
      }
    })
  }

  function setFocus (isFocusedToSet: boolean): void {
    if (isOperationVariable.value && !isFocusedToSet) {
      updateValue()
    }
    isFocused.value = isFocusedToSet
    if (!isFocusedToSet) newStringValue.value = props.stringValue.value // set input to current value in the AAS if the input field is not focused
  }
</script>
