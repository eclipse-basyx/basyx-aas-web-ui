<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-container />
</template>

<script lang="ts" setup>
  import { useRouter } from 'vue-router'
  import { useEnvStore } from '@/store/EnvironmentStore'

  const router = useRouter()
  const envStore = useEnvStore()

  defineOptions({
    inheritAttrs: false,
    moduleTitle: 'Company Data',
    needsInfrastructureEndpoints: ['CompanyLookup'],
    needsEnvVariables: ['COMPANY_LOOKUP_DOMAIN'],
    needsModules: ['CompanyLookup'],
  })

  const companyId = computed(() => envStore.getCompanyLookupDomain)

  onMounted(() => {
    // CompanyLookup is a separate module and may have been removed
    if (companyId.value && router.hasRoute('CompanyLookup')) {
      router.replace({
        name: 'CompanyLookup',
        query: {
          id: encodeURIComponent(companyId.value),
          view: 'detailsOnly',
        },
      })
    }
  })
</script>
