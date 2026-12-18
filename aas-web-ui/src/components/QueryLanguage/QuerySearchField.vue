<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <v-menu
    v-model="suggestionsOpen"
    :close-on-content-click="false"
    location="bottom start"
    :open-on-click="false"
  >
    <template #activator="{ props: menuProps }">
      <div ref="inputContainerRef">
        <v-text-field
          v-bind="menuProps"
          :aria-label="label"
          :clearable="draft.length > 0 || committedFilters.length > 0"
          density="compact"
          :dirty="draft.length > 0 || committedFilters.length > 0"
          hide-details
          :label="advancedActive || committedFilters.length > 0 ? undefined : label"
          :loading="loading"
          :min-width="minWidth"
          :model-value="draft"
          :persistent-clear="committedFilters.length > 0"
          :readonly="advancedActive"
          variant="outlined"
          @click:clear="clearSearch"
          @click:control="openSuggestions"
          @focus="openSuggestions"
          @keydown.enter.prevent="submitSearch"
          @keydown.esc="suggestionsOpen = false"
          @keydown.space="commitFilterOnSpace"
          @update:model-value="updateDraft"
        >
          <template v-if="advancedActive || committedFilters.length > 0" #default>
            <v-chip
              v-if="advancedActive"
              class="ml-n2"
              closable
              close-label="Clear advanced query"
              color="primary"
              label
              prepend-icon="mdi-code-json"
              size="small"
              variant="tonal"
              @click.stop="openAdvancedQuery"
              @click:close.stop="clearSearch"
            >
              Advanced query
            </v-chip>

            <v-chip
              v-if="!advancedActive && committedFilters.length > 0"
              :aria-label="`Show ${committedFilters.length} applied ${committedFilters.length === 1 ? 'filter' : 'filters'}`"
              class="ml-n2 mr-2"
              color="primary"
              label
              prepend-icon="mdi-filter-variant"
              size="small"
              variant="tonal"
              @click.stop="suggestionsOpen = true"
            >
              {{ committedFilters.length }} {{ committedFilters.length === 1 ? 'filter' : 'filters' }}
            </v-chip>
          </template>
        </v-text-field>
      </div>
    </template>

    <v-sheet
      v-if="serverSearch || $slots.favorites"
      border
      max-width="380"
      :min-width="$slots.favorites ? 380 : 280"
      rounded="lg"
    >
      <v-list
        class="py-0"
        density="compact"
        max-height="390"
        nav
        slim
      >
        <slot :close="closeSuggestions" :collapsed="buildingFilter" name="favorites" :open="suggestionsOpen" />
        <v-divider v-if="serverSearch && $slots.favorites && !buildingFilter" />

        <template v-if="serverSearch">
          <template v-if="!advancedActive && searchScopeOptions.length > 1">
            <div class="d-flex align-center ga-2 pl-2 pr-0 py-2">
              <small class="text-disabled flex-shrink-0">Search in</small>

              <v-btn-toggle
                class="h-auto ml-auto"
                color="primary"
                density="compact"
                divided
                mandatory
                :model-value="searchScope"
                variant="outlined"
                @update:model-value="updateSearchScope"
              >
                <v-btn
                  v-for="option in searchScopeOptions"
                  :key="option.value"
                  class="px-2"
                  height="24"
                  size="x-small"
                  slim
                  :value="option.value"
                >
                  <small>{{ option.title }}</small>
                </v-btn>
              </v-btn-toggle>
            </div>

            <v-divider class="my-0" />
          </template>

          <template v-if="!advancedActive && committedFilters.length > 0">
            <v-list-subheader>Applied filters</v-list-subheader>

            <v-list-item
              v-for="filter in committedFilters"
              :key="filter.id"
              prepend-gap="4"
              :title="formatQueryFilterExpression(filter)"
            >
              <template #prepend>
                <v-icon icon="mdi-filter-check-outline" size="small" />
              </template>

              <template #append>
                <v-btn
                  :aria-label="`Remove ${formatQueryFilterExpression(filter)}`"
                  icon="mdi-close"
                  size="x-small"
                  variant="text"
                  @click.stop="removeFilter(filter.id)"
                />
              </template>
            </v-list-item>

            <v-divider />
          </template>

          <v-list-subheader>{{ advancedActive ? 'Advanced query active' : suggestionTitle }}</v-list-subheader>

          <template v-if="!advancedActive && draftState.stage === 'value' && activeField?.valueOptions">
            <v-list-item
              v-for="option in valueSuggestions"
              :key="option.value"
              :subtitle="option.value"
              :title="option.title"
              @click="selectValue(option.value)"
            />
          </template>

          <v-list-item
            v-else-if="!advancedActive && draftState.stage === 'value' && canCommitDraftFilter()"
            prepend-gap="4"
            subtitle="Add this filter"
            :title="draftState.value.trim()"
            @click="commitDraftFilter()"
          >
            <template #prepend>
              <v-icon icon="mdi-plus" size="small" />
            </template>
          </v-list-item>

          <v-list-item
            v-else-if="!advancedActive && draftState.stage === 'value'"
            disabled
            subtitle="Press Space to add the filter"
            title="Type a value"
          />

          <template v-else-if="!advancedActive && draftState.stage === 'operator' && activeField">
            <v-list-item
              v-for="option in operatorSuggestions"
              :key="option.operator"
              :subtitle="QUERY_FILTER_OPERATOR_LABELS[option.operator]"
              :title="option.symbol"
              @click="selectOperator(option.operator)"
            />
          </template>

          <template v-else-if="!advancedActive">
            <v-list-item
              v-for="field in fieldSuggestions"
              :key="field.key"
              prepend-gap="4"
              :subtitle="field.key"
              :title="field.label"
              @click="selectField(field.key)"
            >
              <template #prepend>
                <v-icon icon="mdi-filter-outline" size="small" />
              </template>
            </v-list-item>
          </template>

          <v-divider v-if="!advancedActive && advancedEnabled" class="my-1" />

          <v-list-item
            v-if="advancedEnabled"
            class="my-1"
            prepend-gap="4"
            :title="advancedActive ? 'Edit advanced query' : 'Advanced Query Language'"
            @click="openAdvancedQuery"
          >
            <template #prepend>
              <v-icon icon="mdi-code-json" size="small" />
            </template>
          </v-list-item>
        </template>

      </v-list>
    </v-sheet>
  </v-menu>
</template>

<script setup lang="ts">
  import type { InfrastructureTemplate } from '@/types/Infrastructure'
  import type {
    QueryFilter,
    QueryFilterFieldDefinition,
    QueryFilterFieldKey,
    QueryFilterOperator,
    QueryTarget,
  } from '@/types/QueryLanguage'
  import {
    formatQueryFilterExpression,
    getQueryFilterFields,
    parseQuerySearchExpression,
    QUERY_FILTER_OPERATOR_LABELS,
  } from '@/utils/QueryLanguageUtils'

  interface FilterDraftState {
    field?: QueryFilterFieldKey
    fieldFragment: string
    operator?: QueryFilterOperator
    operatorFragment: string
    stage: 'field' | 'operator' | 'value'
    start: number
    value: string
  }

  interface SearchScopeOption {
    title: string
    value: string
  }

  const FILTER_OPERATOR_SYMBOLS: Partial<Record<QueryFilterOperator, string>> = {
    'contains': ':',
    'equals': '=',
    'not-equals': '!=',
  }

  const props = withDefaults(defineProps<{
    advancedActive?: boolean
    advancedDialogOpen?: boolean
    advancedEnabled?: boolean
    label: string
    loading: boolean
    infrastructureTemplate?: InfrastructureTemplate
    minWidth?: number | string
    searchScope?: string
    searchScopeOptions?: SearchScopeOption[]
    serverSearch: boolean
    target: QueryTarget
  }>(), {
    advancedEnabled: true,
    searchScopeOptions: () => [],
  })

  const emit = defineEmits<{
    'advanced': []
    'clear': []
    'submit': []
    'update:search-scope': [scope: string]
  }>()

  const searchExpression = defineModel<string>({ required: true })
  const slots = useSlots()
  const suggestionsOpen = ref(false)
  const inputContainerRef = ref<HTMLDivElement | null>(null)
  const committedFilters = ref<QueryFilter[]>([])
  const draft = ref('')
  let nextFilterId = 0
  let lastEmittedExpression: string | undefined

  const fields = computed(() => getQueryFilterFields(props.target, props.infrastructureTemplate))
  const buildingFilter = computed(() =>
    props.serverSearch && !props.advancedActive && (draft.value.trim() !== '' || committedFilters.value.length > 0),
  )
  const draftState = computed<FilterDraftState>(() => parseFilterDraft(draft.value, fields.value))
  const activeField = computed<QueryFilterFieldDefinition | undefined>(() =>
    fields.value.find(field => field.key === draftState.value.field),
  )
  const fieldSuggestions = computed(() => {
    const fragment = draftState.value.fieldFragment.toLowerCase()
    if (!fragment) return fields.value
    const matches = fields.value.filter(field =>
      field.key.toLowerCase().startsWith(fragment)
      || field.label.toLowerCase().includes(fragment),
    )
    return matches.length > 0 ? matches : fields.value
  })
  const operatorSuggestions = computed(() => {
    const fragment = draftState.value.operatorFragment.toLowerCase()
    const options = (activeField.value?.operators ?? []).flatMap(operator => {
      const symbol = FILTER_OPERATOR_SYMBOLS[operator]
      return symbol ? [{ operator, symbol }] : []
    })
    if (!fragment) return options
    const matches = options.filter(option =>
      option.symbol.startsWith(fragment)
      || QUERY_FILTER_OPERATOR_LABELS[option.operator].toLowerCase().includes(fragment),
    )
    return matches.length > 0 ? matches : options
  })
  const valueSuggestions = computed(() => {
    const fragment = draftState.value.value.trim().toLowerCase()
    const options = activeField.value?.valueOptions ?? []
    if (!fragment) return options
    const matches = options.filter(option =>
      option.value.toLowerCase().startsWith(fragment)
      || option.title.toLowerCase().includes(fragment),
    )
    return matches.length > 0 ? matches : options
  })
  const suggestionTitle = computed(() => {
    if (draftState.value.stage === 'operator') return `How should ${activeField.value?.label ?? 'the field'} match?`
    if (draftState.value.stage === 'value') return `Enter ${activeField.value?.label ?? 'filter'} value`
    return 'Filter by field'
  })

  watch(searchExpression, expression => {
    if (expression === lastEmittedExpression) {
      lastEmittedExpression = undefined
      return
    }
    syncFromExpression(expression)
  }, { immediate: true })

  watch(() => props.target, () => {
    syncFromExpression(searchExpression.value)
  })

  watch([() => props.serverSearch, () => props.infrastructureTemplate], () => {
    suggestionsOpen.value = false
    syncFromExpression(searchExpression.value)
  })

  watch(() => props.advancedDialogOpen, open => {
    if (open) suggestionsOpen.value = false
  })

  function openSuggestions (): void {
    if (
      (props.serverSearch || slots.favorites)
      && !props.advancedDialogOpen
      && (!props.advancedActive || props.advancedEnabled)
    ) suggestionsOpen.value = true
  }

  function clearSearch (): void {
    suggestionsOpen.value = false
    committedFilters.value = []
    draft.value = ''
    updateExpression()
    emit('clear')
  }

  function closeSuggestions (): void {
    // Restore focus before closing to keep the focus handler from reopening the menu.
    inputContainerRef.value?.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true })
    suggestionsOpen.value = false
  }

  async function submitSearch (): Promise<void> {
    if (props.advancedActive) {
      if (props.advancedEnabled) openAdvancedQuery()
      return
    }

    if (props.serverSearch) {
      if (canCommitDraftFilter()) {
        commitDraftFilter(false)
      } else if (
        draftState.value.stage !== 'field'
        && !(draftState.value.stage === 'operator' && draftState.value.operatorFragment === '' && !/\s$/.test(draft.value))
      ) {
        suggestionsOpen.value = true
        return
      }
    }

    suggestionsOpen.value = false
    await nextTick()
    emit('submit')
  }

  function updateDraft (value: string | null): void {
    if (props.advancedActive) return
    draft.value = value ?? ''
    updateExpression()
  }

  function commitFilterOnSpace (event: KeyboardEvent): void {
    if (!props.serverSearch || !canCommitDraftFilter()) return
    event.preventDefault()
    commitDraftFilter()
  }

  function selectField (field: QueryFilterFieldKey): void {
    const state = draftState.value
    const replaceFragment = state.stage === 'field'
      && state.fieldFragment !== ''
      && fields.value.some(candidate => candidate.key.toLowerCase().startsWith(state.fieldFragment.toLowerCase()))
    const prefix = replaceFragment
      ? draft.value.slice(0, state.start)
      : `${draft.value.trimEnd()}${draft.value.trimEnd() ? ' ' : ''}`

    draft.value = `${prefix}${field} `
    updateExpression()
    focusInput()
  }

  function selectOperator (operator: QueryFilterOperator): void {
    const state = draftState.value
    const symbol = FILTER_OPERATOR_SYMBOLS[operator]
    if (!state.field || !symbol) return

    draft.value = `${draft.value.slice(0, state.start)}${state.field}${symbol}`
    updateExpression()
    focusInput()
  }

  function selectValue (value: string): void {
    const state = draftState.value
    const symbol = state.operator ? FILTER_OPERATOR_SYMBOLS[state.operator] : undefined
    if (!state.field || !state.operator || !symbol) return

    draft.value = `${draft.value.slice(0, state.start)}${state.field}${symbol}${value}`
    commitDraftFilter()
  }

  function commitDraftFilter (submit = true): void {
    const state = draftState.value
    if (!canCommitDraftFilter() || !state.field || !state.operator) return

    committedFilters.value.push({
      id: `search-filter-draft-${nextFilterId++}`,
      field: state.field,
      operator: state.operator,
      value: unquoteValue(state.value.trim()),
    })
    draft.value = draft.value.slice(0, state.start).trimEnd()
    updateExpression()
    suggestionsOpen.value = true
    focusInput()
    if (submit) submitUpdatedSearch()
  }

  function removeFilter (id: string): void {
    committedFilters.value = committedFilters.value.filter(filter => filter.id !== id)
    updateExpression()
    focusInput()
    submitUpdatedSearch()
  }

  function submitUpdatedSearch (): void {
    void nextTick(() => emit('submit'))
  }

  function openAdvancedQuery (): void {
    if (!props.advancedEnabled) return
    suggestionsOpen.value = false
    emit('advanced')
  }

  function updateSearchScope (scope: string | null): void {
    if (scope && scope !== props.searchScope) emit('update:search-scope', scope)
  }

  function canCommitDraftFilter (): boolean {
    const state = draftState.value
    const value = state.value.trim()
    if (!state.field || !state.operator || value === '') return false
    if (!value.startsWith('"')) return true
    return /^"(?:\\.|[^"])*"$/.test(value)
  }

  function updateExpression (): void {
    const expression = [
      ...committedFilters.value.map(filter => formatQueryFilterExpression(filter)),
      draft.value.trim(),
    ].filter(Boolean).join(' ')
    lastEmittedExpression = expression
    searchExpression.value = expression
  }

  function syncFromExpression (expression: string): void {
    if (!props.serverSearch) {
      committedFilters.value = []
      draft.value = expression
      return
    }

    const parsed = parseQuerySearchExpression(props.target, expression, props.infrastructureTemplate)
    committedFilters.value = parsed.filters.map(filter => ({
      ...filter,
      id: `search-filter-initial-${nextFilterId++}`,
    }))
    draft.value = parsed.text
  }

  function focusInput (): void {
    void nextTick(() => {
      window.setTimeout(() => inputContainerRef.value?.querySelector<HTMLInputElement>('input')?.focus())
    })
  }

  function parseFilterDraft (
    value: string,
    definitions: QueryFilterFieldDefinition[],
  ): FilterDraftState {
    const exactCandidate = findExactFieldCandidate(value, definitions)
    if (exactCandidate) return exactCandidate

    const fragmentMatch = value.match(/(\S*)$/)
    return {
      fieldFragment: fragmentMatch?.[1] ?? '',
      operatorFragment: '',
      stage: 'field',
      start: fragmentMatch?.index ?? value.length,
      value: '',
    }
  }

  function findExactFieldCandidate (
    value: string,
    definitions: QueryFilterFieldDefinition[],
  ): FilterDraftState | undefined {
    let result: FilterDraftState | undefined
    for (const field of definitions) {
      const pattern = new RegExp(String.raw`(?:^|\s)${escapeRegExp(field.key)}(?=\s|:|=|!|$)`, 'gi')
      let match: RegExpExecArray | null
      while ((match = pattern.exec(value)) !== null) {
        const start = match.index + match[0].length - field.key.length
        const remainder = value.slice(start + field.key.length).trimStart()
        const candidate = parseOperatorDraft(field, remainder, start)
        if (candidate && (!result || candidate.start > result.start)) result = candidate
      }
    }
    return result
  }

  function parseOperatorDraft (
    field: QueryFilterFieldDefinition,
    remainder: string,
    start: number,
  ): FilterDraftState | undefined {
    if (remainder === '') {
      return { field: field.key, fieldFragment: '', operatorFragment: '', stage: 'operator', start, value: '' }
    }

    const operators = field.operators.flatMap(operator => {
      const symbol = FILTER_OPERATOR_SYMBOLS[operator]
      return symbol ? [{ operator, symbol }] : []
    }).toSorted((left, right) => right.symbol.length - left.symbol.length)
    const option = operators.find(candidate => remainder.startsWith(candidate.symbol))
    if (option) {
      const value = remainder.slice(option.symbol.length).trimStart()
      return {
        field: field.key,
        fieldFragment: '',
        operator: option.operator,
        operatorFragment: '',
        stage: 'value',
        start,
        value,
      }
    }

    if (operators.some(operator => operator.symbol.startsWith(remainder))) {
      return { field: field.key, fieldFragment: '', operatorFragment: remainder, stage: 'operator', start, value: '' }
    }
    return undefined
  }

  function escapeRegExp (value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`)
  }

  function unquoteValue (value: string): string {
    if (!(value.startsWith('"') && value.endsWith('"'))) return value
    return value.slice(1, -1).replace(/\\([\\"])/g, '$1')
  }
</script>
