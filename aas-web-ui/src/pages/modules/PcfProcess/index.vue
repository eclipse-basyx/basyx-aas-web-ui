<!--
SPDX-FileCopyrightText: 2025 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-container class="pa-3" fluid>
    <PcfProductSelection v-if="step === 1" v-model="step" @finished="finishedSelection" />
    <PcfMaterialComposition v-if="step === 2" v-model="step" :shell="newShell" />
  </v-container>
</template>

<script lang="ts" setup>
  import PcfMaterialComposition from './PcfMaterialComposition.vue'
  import PcfProductSelection from './PcfProductSelection.vue'

  defineOptions({
    inheritAttrs: false,
    isDesktopModule: true,
    isMobileModule: true,
    moduleTitle: 'PCF Process',
    supportedInfrastructureTemplates: ['full', 'mono-repo', 'mono-all'],
  })

  const step = ref(1)
  const newShell = ref<any>(undefined)

  function finishedSelection (shell: any): void {
    newShell.value = shell
  }
</script>
