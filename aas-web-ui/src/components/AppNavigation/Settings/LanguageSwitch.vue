<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-container class="px-2 pt-2 pb-0" :lang="locale">
    <v-list-subheader>{{ t('settings.language.title') }}</v-list-subheader>

    <v-select
      density="compact"
      hide-details
      item-title="title"
      item-value="value"
      :items="localeOptions"
      :label="t('settings.language.label')"
      :menu-props="{ contentProps: { lang: locale } }"
      :model-value="locale"
      variant="outlined"
      @update:model-value="changeLocale"
    />
  </v-container>
</template>

<script lang="ts" setup>
  import { useI18n } from 'vue-i18n'
  import { isSupportedLocale, setLocale } from '@/i18n'

  const { locale, t } = useI18n({ useScope: 'global' })

  const localeOptions = computed(() => [
    { title: t('settings.language.english'), value: 'en' },
    { title: t('settings.language.korean'), value: 'ko' },
  ])

  function changeLocale (value: string): void {
    if (isSupportedLocale(value)) setLocale(value)
  }
</script>
