<!-- SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors -->
<!-- SPDX-License-Identifier: MIT -->

<template>
  <template v-if="showCollapsedToggle">
    <v-list-item
      :aria-expanded="expanded ? 'true' : 'false'"
      prepend-gap="4"
      :title="`Favorites (${entries.length})`"
      @click.stop="expanded = !expanded"
    >
      <template #prepend>
        <v-icon icon="mdi-star-outline" size="small" />
      </template>

      <template #append>
        <v-icon :icon="expanded ? 'mdi-chevron-up' : 'mdi-chevron-down'" size="small" />
      </template>
    </v-list-item>
  </template>

  <template v-if="!collapsed || expanded || !!favoritesStore.loadError">
    <v-list-subheader v-if="!collapsed">Favorites</v-list-subheader>

    <v-alert
      v-if="favoritesStore.loadError"
      class="ma-2"
      density="compact"
      role="alert"
      type="error"
      variant="tonal"
    >
      {{ favoritesStore.loadError }}
    </v-alert>

    <v-list-item v-if="!collapsed && entries.length === 0" disabled title="No saved query favorites" />

    <v-list-item
      v-for="entry in visibleEntries"
      :key="entry.favorite.id"
      :aria-label="entry.reason ? `${entry.favorite.name}, unavailable: ${entry.reason}` : (running ? `${entry.favorite.name}, query running` : `Run ${entry.favorite.name}`)"
      class="py-0"
      :lines="false"
      :link="!running && !entry.reason"
      prepend-gap="4"
      :subtitle="entry.reason || entry.targetLabel"
      @click="select(entry.favorite, entry.reason)"
    >
      <template #prepend>
        <v-icon :class="running || entry.reason ? 'text-disabled' : undefined" icon="mdi-star-outline" size="small" />
      </template>

      <template #title>
        <span
          :aria-disabled="running || !!entry.reason ? 'true' : undefined"
          :class="running || entry.reason ? 'text-disabled' : undefined"
          :title="entry.favorite.name"
        >{{ entry.favorite.name }}</span>
      </template>

      <template #subtitle>
        <span :class="entry.reason ? 'd-block text-wrap' : undefined">{{ entry.reason || entry.targetLabel }}</span>
      </template>

      <template #append>
        <v-tooltip text="Edit favorite">
          <template #activator="{ props: tooltipProps }">
            <v-icon
              v-bind="tooltipProps"
              :aria-label="`Edit ${entry.favorite.name}`"
              class="mr-3"
              icon="mdi-pencil-outline"
              size="small"
              @click.stop="emit('edit', entry.favorite)"
              @keydown.enter.space.stop.prevent="emit('edit', entry.favorite)"
            />
          </template>
        </v-tooltip>

        <v-tooltip text="Delete favorite">
          <template #activator="{ props: tooltipProps }">
            <v-icon
              v-bind="tooltipProps"
              :aria-label="`Delete ${entry.favorite.name}`"
              icon="mdi-delete-outline"
              size="small"
              @click.stop="openDelete(entry.favorite)"
              @keydown.enter.space.stop.prevent="openDelete(entry.favorite)"
            />
          </template>
        </v-tooltip>
      </template>
    </v-list-item>

    <v-list-item
      v-if="canToggleShowAll"
      prepend-gap="4"
      :title="showAll ? 'Show fewer' : `Show all (${entries.length})`"
      @click.stop="showAll = !showAll"
    >
      <template #prepend>
        <v-icon :icon="showAll ? 'mdi-chevron-up' : 'mdi-chevron-down'" size="small" />
      </template>
    </v-list-item>
  </template>

  <v-dialog max-width="440px" :model-value="!!deleteFavorite" @update:model-value="updateDeleteDialog">
    <v-sheet border rounded="lg">
      <v-card-title class="bg-cardHeader">Delete query favorite</v-card-title>
      <v-divider />

      <v-card-text>
        Delete "{{ deleteFavorite?.name }}" ({{ deleteFavoriteTargetLabel }})?
        <v-alert
          v-if="deleteError"
          class="mt-3"
          density="compact"
          role="alert"
          type="error"
          variant="tonal"
        >
          {{ deleteError }}
        </v-alert>
      </v-card-text>

      <v-divider />

      <v-card-actions>
        <v-spacer />
        <v-btn rounded="lg" text="Cancel" @click="deleteFavorite = undefined" />

        <v-btn
          class="text-buttonText"
          color="error"
          rounded="lg"
          text="Delete"
          variant="flat"
          @click="remove"
        />
      </v-card-actions>
    </v-sheet>
  </v-dialog>
</template>

<script setup lang="ts">
  import type { InfrastructureTemplate } from '@/types/Infrastructure'
  import type { QueryFavorite, QueryTarget } from '@/types/QueryLanguage'
  import { formatFavoriteTargetLabel, useQueryFavoritesStore } from '@/store/QueryFavoritesStore'
  import { validateQueryForTarget } from '@/utils/QueryLanguageUtils'

  const DEFAULT_VISIBLE_FAVORITES = 3

  const props = defineProps<{
    availableTargets: QueryTarget[]
    infrastructureTemplate: InfrastructureTemplate
    running?: boolean
    collapsed?: boolean
    open?: boolean
  }>()
  const emit = defineEmits<{
    select: [favorite: QueryFavorite]
    edit: [favorite: QueryFavorite]
  }>()

  const favoritesStore = useQueryFavoritesStore()
  const deleteFavorite = ref<QueryFavorite>()
  const deleteError = ref('')
  const showAll = ref(false)
  const expanded = ref(false)

  const validatedFavorites = computed(() => favoritesStore.favorites.map(favorite => {
    const targetLabel = formatFavoriteTargetLabel(favorite.target)
    const validation = validateQueryForTarget(JSON.stringify(favorite.query), favorite.target, props.infrastructureTemplate)
    return { favorite, targetLabel, validationMessage: validation.message }
  }))
  const entries = computed(() => validatedFavorites.value.map(({ favorite, targetLabel, validationMessage }) => {
    const reason = props.availableTargets.includes(favorite.target)
      ? validationMessage
      : `${targetLabel} querying is unavailable for this infrastructure.`
    return { favorite, reason, targetLabel }
  }))
  const showCollapsedToggle = computed(() => !!props.collapsed && entries.value.length > 0)
  const canToggleShowAll = computed(() => (!props.collapsed || expanded.value) && entries.value.length > DEFAULT_VISIBLE_FAVORITES)
  const visibleEntries = computed(() => {
    if (props.collapsed && !expanded.value) return []
    if (showAll.value || entries.value.length <= DEFAULT_VISIBLE_FAVORITES) return entries.value
    return entries.value.slice(0, DEFAULT_VISIBLE_FAVORITES)
  })
  const deleteFavoriteTargetLabel = computed(() =>
    deleteFavorite.value ? formatFavoriteTargetLabel(deleteFavorite.value.target) : '',
  )

  watch(() => props.collapsed, collapsed => {
    if (collapsed) expanded.value = false
  })

  watch(() => props.open, open => {
    if (open === false) {
      showAll.value = false
      expanded.value = false
    }
  })

  function select (favorite: QueryFavorite, reason: string): void {
    if (!props.running && !reason) emit('select', favorite)
  }

  function openDelete (favorite: QueryFavorite): void {
    deleteError.value = ''
    deleteFavorite.value = favorite
  }

  function updateDeleteDialog (open: boolean): void {
    if (!open) deleteFavorite.value = undefined
  }

  function remove (): void {
    if (!deleteFavorite.value) return
    deleteError.value = ''
    try {
      favoritesStore.remove(deleteFavorite.value.id)
      deleteFavorite.value = undefined
    } catch (error_) {
      deleteError.value = error_ instanceof Error ? error_.message : 'The query favorite could not be deleted.'
    }
  }
</script>
