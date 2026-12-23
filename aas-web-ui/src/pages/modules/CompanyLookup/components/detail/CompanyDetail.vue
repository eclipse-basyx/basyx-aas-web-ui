<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <div v-if="company">

    <template v-if="!props.detailsOnly">
      <v-card class="h-100 d-flex flex-column" variant="flat">

        <v-card-title class="d-flex align-center justify-space-between" style="gap: 12px; height: 64px;">
          <v-btn-toggle
            v-model="view"
            color="primary"
            density="compact"
            divided
            mandatory
            style="height: 32px"
            variant="outlined"
            @update:model-value="onChangeView"
          >
            <v-btn :value="VIEW.DETAILS">
              <v-icon start>mdi-folder-edit-outline</v-icon>
              <span class="hidden-sm-and-down">{{ t('detail.view.details') }}</span>
            </v-btn>

            <v-btn :value="VIEW.JSON">
              <v-icon start>mdi-code-block-braces</v-icon>
              <span class="hidden-sm-and-down">{{ t('detail.view.json') }}</span>
            </v-btn>
          </v-btn-toggle>

          <CompanyOptions :company="company" :read-only="props.detailsOnly" />
        </v-card-title>
      </v-card>

      <v-divider />
    </template>

    <div class="flex-grow-1 overflow-y-auto py-2 px-2">
      <template v-if="view === VIEW.DETAILS">
        <v-card>
          <v-list nav>
            <IdentificationElement
              :default-name="company.name ?? t('detail.fallbackName')"
              :id-short-title="t('detail.fields.idShort')"
              :identification-object="identification"
              :identification-title="t('detail.fields.domain')"
              :v-chip-content="t('detail.fallbackName')"
            />

            <v-divider v-if="company.administration" class="mt-2" />

            <AdministrativeInformationElement
              v-if="company.administration"
              :administrative-information-object="company.administration"
              :administrative-information-title="t('detail.fields.administration')"
              :small="false"
            />

            <v-divider v-if="hasItems(company.displayName)" class="mt-2" />

            <DisplayNameElement
              v-if="hasItems(company.displayName)"
              :display-name-array="company.displayName"
              :display-name-title="t('detail.fields.displayName')"
              :small="false"
            />

            <v-divider v-if="hasItems(company.description)" class="mt-2" />

            <DescriptionElement
              v-if="hasItems(company.description)"
              collapsible
              :description-array="company.description"
              :description-title="t('detail.fields.description')"
              multiline
              :small="false"
            />

            <v-divider v-if="hasItems(company.nameOptions)" class="mt-2" />

            <CompanyProperty hide-divider :title="t('detail.fields.nameOptions')" :value="company.nameOptions" />

            <v-divider v-if="hasItems(company.assetIdRegexPatterns)" class="mt-2" />

            <CompanyProperty
              hide-divider
              :title="t('detail.fields.assetIdRegexPatterns')"
              :value="company.assetIdRegexPatterns"
            />

            <v-divider v-if="hasItems(company.endpoints)" class="mt-2" />

            <v-list-item v-if="hasItems(company.endpoints)">
              <v-list-item-title class="text-title-small">
                {{ t('detail.fields.endpoints') }}:
              </v-list-item-title>

              <v-row v-for="({interface:inter, protocolInformation}, i) in company.endpoints" :key="inter" class="align-center ga-0 mt-0">
                <v-col cols="auto">
                  <v-chip border label size="x-small">{{ protocolInformation.endpointProtocol ?? "—" }}</v-chip>
                </v-col>

                <v-col>
                  <CompanyProperty :hide-divider="i === company.endpoints.length-1" :title="inter" :value="protocolInformation.href" />
                </v-col>
              </v-row>
            </v-list-item>
          </v-list>
        </v-card>
      </template>

      <template v-else-if="view === VIEW.JSON">
        <CompanyJsonView :company="company" />
      </template>
    </div>
  </div>

  <v-container v-else-if="isLoading" class="h-100 d-flex align-center justify-center">
    <v-progress-circular color="primary" indeterminate />
  </v-container>

  <v-container v-else class="h-100 d-flex flex-column align-center justify-center text-grey">
    <v-icon class="mb-4" size="128">mdi-office-building-cog</v-icon>
    <h2 class="text-h5">{{ t('detail.empty') }}</h2>
  </v-container>
</template>

<script setup lang="ts">
  import type { ViewType } from '../../constants/view'
  import { useRoute, useRouter } from 'vue-router'
  import { useGetCompany } from '@/composables/Client/CompanyLookup/queries/useGetCompany'
  import { hasItems } from '@/utils/array'
  import CompanyOptions from '../../components/options/CompanyOptions.vue'
  import { VIEW, VIEWS } from '../../constants/view'
  import { useCompanyLookupI18n } from '../../i18n/useCompanyLookupI18n'
  import CompanyJsonView from './CompanyJsonView.vue'
  import CompanyProperty from './CompanyProperty.vue'

  const props = withDefaults(defineProps<{
    detailsOnly?: boolean
  }>(), {
    detailsOnly: false,
  })

  const { t } = useCompanyLookupI18n()
  const route = useRoute()
  const router = useRouter()

  const view = ref<ViewType>(
    !props.detailsOnly && VIEWS.includes(route.query.view as string)
      ? (route.query.view as ViewType)
      : VIEW.DETAILS,
  )

  const selectedId = computed(() => {
    const paramId = route.query.id as string | undefined
    return paramId ? decodeURIComponent(paramId) : undefined
  })

  const { data: company, isLoading } = useGetCompany(selectedId)

  const identification = computed(() => ({
    id: company.value?.domain,
    idShort: company.value?.idShort,
    displayName: company.value?.displayName,
  }))

  watch(
    [() => route.query.view, () => props.detailsOnly],
    ([v, detailsOnly]) => {
      if (detailsOnly) {
        view.value = VIEW.DETAILS
      } else if (v && VIEWS.includes(v as string)) {
        view.value = v as ViewType
      } else {
        view.value = VIEW.DETAILS
      }
    },
  )

  function onChangeView (value: string): void {
    if (route.query.view === value) return
    router.replace({ query: { ...route.query, view: value } })
  }
</script>
