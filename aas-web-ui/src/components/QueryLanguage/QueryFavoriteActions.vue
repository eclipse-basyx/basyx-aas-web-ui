<!-- SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors -->
<!-- SPDX-License-Identifier: MIT -->

<template>
  <div>
    <div class="text-body-medium font-weight-medium mb-2">Saved query</div>

    <div class="d-flex flex-wrap align-start ga-2">
      <div class="flex-grow-1" style="min-width: 180px; max-width: 320px">
        <v-text-field
          ref="nameInputRef"
          aria-label="Favorite name"
          autofocus
          density="compact"
          :disabled="saving"
          :error-messages="nameError"
          :hide-details="!nameError"
          :model-value="favoriteName || null"
          :placeholder="favorite ? 'Enter a favorite name…' : 'Favorite name (optional)'"
          prepend-inner-icon="mdi-star-outline"
          variant="outlined"
          @keydown.enter.prevent="save(favoriteName, favorite?.id)"
          @update:model-value="emit('update:name', $event ?? '')"
        />
      </div>

      <div class="d-flex flex-wrap align-center ga-2 pt-0">
        <v-btn
          v-if="favorite"
          border
          color="surface-light"
          :disabled="!query || !favoriteName.trim() || !!liveNameConflict || saving"
          :loading="savingAction === 'update'"
          rounded="lg"
          text="Update favorite"
          variant="flat"
          @click="save(favoriteName, favorite.id)"
        />

        <v-btn
          border
          color="surface-light"
          :disabled="!query || !favoriteName.trim() || !!liveNameConflict || saving"
          :loading="savingAction === 'new'"
          rounded="lg"
          :text="favorite ? 'Save as new favorite' : 'Save as favorite'"
          variant="flat"
          @click="save(favoriteName)"
        />
      </div>
    </div>

    <v-alert
      v-if="error"
      class="mt-2"
      density="compact"
      role="alert"
      type="error"
      variant="tonal"
    >
      {{ error }}
    </v-alert>
  </div>
</template>

<script setup lang="ts">
  import type { QueryFavorite, QueryLanguageQuery } from '@/types/QueryLanguage'
  import { useNavigationStore } from '@/store/NavigationStore'
  import {
    DuplicateQueryFavoriteNameError,
    formatFavoriteTargetLabel,
    useQueryFavoritesStore,
  } from '@/store/QueryFavoritesStore'

  const props = defineProps<{
    query?: QueryLanguageQuery
    target: QueryFavorite['target']
    favoriteId?: string
    name?: string
    active?: boolean
  }>()
  const emit = defineEmits<{
    'saved': [id: string, name: string]
    'update:name': [name: string]
  }>()

  const favoritesStore = useQueryFavoritesStore()
  const navigationStore = useNavigationStore()
  const nameInputRef = ref<{ focus?: () => void } | null>(null)
  const savingAction = ref<'update' | 'new'>()
  const error = ref('')
  const submittedNameConflict = ref('')

  const saving = computed(() => savingAction.value !== undefined)
  const favorite = computed(() => favoritesStore.favorites.find(item =>
    item.id === props.favoriteId && item.target === props.target,
  ))
  const favoriteName = computed(() => props.name ?? favorite.value?.name ?? '')
  const liveNameConflict = computed(() => {
    const trimmed = favoriteName.value.trim()
    if (!trimmed) return ''
    if (!favoritesStore.hasDuplicateName(trimmed, props.target, favorite.value?.id)) return ''
    const suggestion = favoritesStore.suggestCopyName(trimmed, props.target)
    return `A favorite named "${trimmed}" already exists for ${formatFavoriteTargetLabel(props.target)}. Choose a different name, such as "${suggestion}".`
  })
  const nameError = computed(() => liveNameConflict.value || submittedNameConflict.value)

  watch([() => props.active, () => props.favoriteId, () => props.name, () => props.target], () => {
    error.value = ''
    submittedNameConflict.value = ''
  })

  async function save (name: string, id?: string): Promise<void> {
    if (!props.query || !name.trim() || saving.value) return
    const savedName = name.trim()
    error.value = ''
    submittedNameConflict.value = ''
    if (favoritesStore.hasDuplicateName(savedName, props.target, id)) {
      const suggestion = favoritesStore.suggestCopyName(savedName, props.target)
      submittedNameConflict.value = `A favorite named "${savedName}" already exists for ${formatFavoriteTargetLabel(props.target)}. Choose a different name, such as "${suggestion}".`
      nameInputRef.value?.focus?.()
      return
    }
    savingAction.value = id ? 'update' : 'new'
    try {
      const savedId = await favoritesStore.save(savedName, props.target, props.query, id)
      emit('saved', savedId, savedName)
      navigationStore.dispatchSnackbar({ status: true, color: 'success', text: `Query favorite "${savedName}" saved.` })
    } catch (error_) {
      if (error_ instanceof DuplicateQueryFavoriteNameError) {
        submittedNameConflict.value = error_.message
        nameInputRef.value?.focus?.()
      } else {
        error.value = error_ instanceof Error ? error_.message : 'The query favorite could not be saved.'
      }
    } finally {
      savingAction.value = undefined
    }
  }
</script>
