<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <div class="d-flex flex-grow-1 overflow-x-hidden overflow-y-auto">
    <div class="list-panel">
      <DefinitionsList @create="openDialog" />
    </div>

    <div class="detail-panel d-flex flex-column flex-1-1 ga-0">
      <DefinitionDetail />
    </div>
  </div>

  <DefinitionDialog ref="definitionDialog" />

</template>

<script setup lang="ts">
  import type { DefinitionDialogProps } from '../../types/definitions'
  import { DEFINITION_DIALOG_KEY } from '../../constants/inject'
  import DefinitionDialog from './DefinitionDialog.vue'
  import DefinitionDetail from './detail/DefinitionDetail.vue'
  import DefinitionsList from './list/DefinitionsList.vue'

  const definitionDialog = useTemplateRef<InstanceType<typeof DefinitionDialog>>('definitionDialog')

  function openDialog (props: DefinitionDialogProps): void {
    definitionDialog.value?.open(props)
  }

  provide(DEFINITION_DIALOG_KEY, openDialog)
</script>

<style scoped>
.detail-panel { min-width: 0; }
.list-panel {
  width: 35vw;
  min-width: 280px;
  max-width: 360px;
  flex-shrink: 1;
  height: 100%;
  border-right: 1px solid rgba(var(--v-border-color), 0.12);
}
</style>
