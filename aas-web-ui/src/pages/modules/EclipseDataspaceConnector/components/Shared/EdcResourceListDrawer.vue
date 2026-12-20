<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-navigation-drawer class="leftMenu" color="appNavigation" :width="336">
    <v-card color="rgba(0,0,0,0)" elevation="0">
      <v-card-title class="px-0 py-2 d-flex align-center">
        <v-tooltip location="bottom">
          <template #activator="{ props: tooltipProps }">
            <v-btn
              class="ma-0"
              :disabled="reloadDisabled"
              icon="mdi-reload"
              v-bind="tooltipProps"
              :loading="listLoading"
              variant="plain"
              @click="emit('reload')"
            />
          </template>

          <span>{{ reloadTooltip }}</span>
        </v-tooltip>

        <!-- Next to the reload button, e.g. the search field -->
        <slot name="title" />
      </v-card-title>

      <!-- Optional selection below the title, e.g. a filter by asset type; the list gets less height then -->
      <slot name="filter" />

      <v-divider />

      <v-card-text
        class="pt-0 pb-0 px-2 overflow-y-auto"
        :style="{ height: $slots.filter ? EDC_FILTERED_LIST_HEIGHT : EDC_LIST_HEIGHT }"
      >
        <div v-if="listLoading">
          <v-skeleton-loader type="list-item@6" />
        </div>

        <template v-else>
          <!-- A column of the list height, so the virtual scroll scrolls itself and renders only the visible items -->
          <v-list
            v-if="items.length > 0"
            class="pa-0 d-flex flex-column fill-height"
            density="compact"
            nav
          >
            <v-virtual-scroll
              ref="virtualScroll"
              class="bg-card mb-2"
              :item-height="EDC_LIST_ITEM_HEIGHT"
              :items="items"
            >
              <template #default="{ item }">
                <EdcResourceListItem
                  :key="edcResourceId(item)"
                  :editable="editable"
                  :icon="icon"
                  :label="label"
                  :resource="item"
                  :selected="isSelected(item)"
                  @delete="emit('delete', item)"
                  @edit="emit('edit', item)"
                  @select="emit('select', item)"
                >
                  <template #title>
                    <slot :item="item" name="item-title" />
                  </template>

                  <template #subtitle>
                    <slot :item="item" name="item-subtitle" />
                  </template>

                  <template #tooltip>
                    <slot :item="item" name="item-tooltip" />
                  </template>
                </EdcResourceListItem>
              </template>
            </v-virtual-scroll>

            <!-- Next page, loaded when scrolling near the end of the list -->
            <v-progress-linear v-if="pageLoading" color="primary" indeterminate />

            <div v-else-if="autoLoadPaused" class="d-flex align-center ga-2 px-2 pb-2">
              <span class="text-body-small">No further matches in the first {{ checkedText }} {{ labelPlural }}</span>

              <v-btn
                class="ml-auto"
                size="small"
                text="Load more"
                variant="tonal"
                @click="emit('load-more')"
              />
            </div>
          </v-list>

          <!-- Without items so far, e.g. of a filter evaluated in the browser, while the next page loads -->
          <v-progress-linear v-else-if="pageLoading" color="primary" indeterminate />

          <!-- A filter evaluated in the browser found no match in the first pages: the next ones load on request -->
          <div v-else-if="autoLoadPaused" class="pa-4 text-center">
            <div class="text-body-medium mb-3">No matches in the first {{ checkedText }} {{ labelPlural }}</div>
            <v-btn text="Load more" variant="tonal" @click="emit('load-more')" />
          </div>

          <!-- Without items, e.g. why the list could not be loaded -->
          <slot v-else name="empty" />
        </template>
      </v-card-text>
    </v-card>
  </v-navigation-drawer>
</template>

<script lang="ts" setup>
  import type { EdcVirtualScroll } from '@/pages/modules/EclipseDataspaceConnector/composables/EdcPagedList'
  import EdcResourceListItem from '@/pages/modules/EclipseDataspaceConnector/components/Shared/EdcResourceListItem.vue'
  import { EDC_LIST_ITEM_HEIGHT } from '@/pages/modules/EclipseDataspaceConnector/composables/EdcPagedList'
  import { edcResourceId } from '@/pages/modules/EclipseDataspaceConnector/composables/EdcResourceId'
  import { EDC_FILTERED_LIST_HEIGHT, EDC_LIST_HEIGHT } from '@/pages/modules/EclipseDataspaceConnector/data/heights'

  const props = defineProps<{
    items: any[]
    listLoading: boolean
    pageLoading: boolean
    isSelected: (item: any) => boolean
    label: string // e.g. `Asset`, used in the menu texts of the items
    labelPlural: string // e.g. `Assets`
    icon: string
    reloadTooltip: string
    reloadDisabled?: boolean
    editable?: boolean // Items offer Edit and Delete, only when the EDC BFF allows writes
    autoLoadPaused?: boolean // The list stopped loading by itself after a few pages without an item
    checkedCount?: number // Resources requested so far, also those a filter evaluated in the browser left out
  }>()

  const emit = defineEmits<{
    (event: 'reload' | 'load-more'): void
    (event: 'select' | 'edit' | 'delete', item: any): void
  }>()

  // Computed properties
  const checkedText = computed(() => (props.checkedCount ?? 0).toLocaleString('en-US'))

  // The `v-virtual-scroll` of the list, for `useEdcPagedList`
  defineExpose({ virtualScroll: useTemplateRef<EdcVirtualScroll>('virtualScroll') })
</script>
