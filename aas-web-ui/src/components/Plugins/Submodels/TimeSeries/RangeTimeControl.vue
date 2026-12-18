<!-- SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors -->
<!-- SPDX-License-Identifier: MIT -->

<template>
  <v-autocomplete
    ref="autocomplete"
    v-model:menu="menuOpen"
    :aria-describedby="descriptionId"
    :aria-label="label"
    auto-select-first
    bg-color="surface"
    class="range-time-control"
    :custom-filter="filterOption"
    density="compact"
    :disabled="disabled"
    :error="!valid"
    hide-details
    :inputmode="numeric ? 'numeric' : 'text'"
    :items="filteredOptions"
    menu-icon="mdi-chevron-down"
    :model-value="exactOption ? modelValue : null"
    :search="search"
    variant="outlined"
    @focusin.capture="onFocusIn"
    @focusout.capture="onFocusOut"
    @keydown.enter.capture="onEnter"
    @keydown.esc="onEscape"
    @mouseup.capture="selectOnMouseup"
    @update:model-value="chooseOption"
    @update:search="onSearchInput"
  />
</template>

<script lang="ts" setup>
  const props = withDefaults(defineProps<{
    modelValue: string
    label: string
    descriptionId?: string
    min?: number
    max?: number
    digits?: number
    numeric?: boolean
    disabled?: boolean
  }>(), { min: 0, max: 59, digits: 2, numeric: true })

  const emit = defineEmits<{
    'update:model-value': [value: string]
    'advance': []
    'confirm': []
    'cancel': []
  }>()

  const autocomplete = ref<{ $el?: HTMLElement, focus?: () => void } | null>(null)
  const menuOpen = ref(false)
  const search = ref(props.modelValue)
  let justFocused = false

  const options = computed(() => props.numeric
    ? Array.from({ length: props.max - props.min + 1 }, (_, index) => String(index + props.min).padStart(props.digits, '0'))
    : ['AM', 'PM'])

  const canonical = computed(() => normalizeCandidate(props.modelValue))
  const exactOption = computed(() => options.value.includes(props.modelValue))
  const valid = computed(() => options.value.includes(canonical.value))

  // Order exact padded matches first (e.g. typing "5" prioritizes "05" before "15" / "25")
  // so Vuetify's auto-select-first commits the exact numeric value on Enter.
  const filteredOptions = computed(() => {
    const query = search.value.trim()
    if (!query || query === canonical.value) {
      return options.value
    }
    const exact = normalizeCandidate(query)
    if (!options.value.includes(exact)) {
      return options.value
    }
    return [exact, ...options.value.filter(item => item !== exact)]
  })

  watch(() => props.modelValue, value => {
    if (value !== search.value) {
      search.value = value
    }
  })

  watch(menuOpen, open => {
    if (!open && document.activeElement !== inputElement()) {
      normalizeOnBlur()
    }
  })

  defineExpose({ focus: focusInput })

  function normalizeCandidate (value: string): string {
    const trimmed = value.trim()
    if (props.numeric) {
      return /^\d+$/.test(trimmed) ? String(Number(trimmed)).padStart(props.digits, '0') : trimmed
    }
    return trimmed.toUpperCase()
  }

  function filterOption (itemTitle: string, queryText: string): boolean {
    const query = queryText.trim()
    if (!query || query === canonical.value) {
      return true
    }
    const normalized = normalizeCandidate(query)
    if (itemTitle === normalized) {
      return true
    }
    return itemTitle.toLowerCase().includes(query.toLowerCase())
  }

  function inputElement (): HTMLInputElement | null {
    return autocomplete.value?.$el?.querySelector<HTMLInputElement>('input:not([type="hidden"])') ?? null
  }

  function focusInput (): void {
    const input = inputElement()
    if (input) {
      input.focus({ preventScroll: true })
      input.select()
    } else {
      autocomplete.value?.focus?.()
    }
  }

  function extractInsertedChars (previous: string, next: string): string {
    if (previous.length >= props.digits && next.length === previous.length + 1) {
      let prefix = 0
      while (prefix < previous.length && previous[prefix] === next[prefix]) {
        prefix += 1
      }
      if (next.slice(prefix + 1) === previous.slice(prefix)) {
        return next[prefix]
      }
    }
    return next.slice(-props.digits)
  }

  function selectOnMouseup (event: MouseEvent): void {
    const input = inputElement()
    if (!input || event.target !== input) return
    const hasCollapsedFullValue = input.selectionStart === input.selectionEnd && input.value.length >= props.digits
    if (!justFocused && !hasCollapsedFullValue) return
    justFocused = false
    if (document.activeElement === input) {
      event.preventDefault()
      input.select()
    }
  }

  function onFocusIn (event: FocusEvent): void {
    const input = inputElement()
    if (!input || event.target !== input) return
    justFocused = true
    input.select()
    nextTick(() => {
      if (justFocused && document.activeElement === input) {
        input.select()
      }
    })
  }

  function onFocusOut (event: FocusEvent): void {
    const input = inputElement()
    if (!input || event.target !== input) return
    justFocused = false
    const nextTarget = event.relatedTarget
    if (nextTarget instanceof Element && nextTarget.closest('.v-overlay--active')) {
      return
    }
    if (menuOpen.value && nextTarget === null) {
      window.requestAnimationFrame(() => {
        if (!menuOpen.value && document.activeElement !== input) {
          normalizeOnBlur()
        }
      })
      return
    }
    normalizeOnBlur()
  }

  function onSearchInput (value = ''): void {
    let next = value || ''
    const input = inputElement()
    // Ignore Vuetify's blur-time search reset when the input no longer has focus.
    if (!next && input && document.activeElement !== input && props.modelValue) {
      return
    }
    // If the user typed into an already full-length value without replacing it (e.g. "00|" -> "005"),
    // start from the newly typed character instead of blocking input.
    if (next.length > props.digits) {
      next = extractInsertedChars(search.value, next)
      if (input) {
        if (input.value !== next) input.value = next
        input.setSelectionRange(next.length, next.length)
      }
    }
    if (next === search.value) return
    search.value = next
    justFocused = false
    if (next !== props.modelValue) {
      emit('update:model-value', next)
    }
    const candidate = normalizeCandidate(next)
    if (next.length === props.digits && options.value.includes(candidate)) {
      menuOpen.value = false
      emit('advance')
    }
  }

  function chooseOption (value: string | null): void {
    if (typeof value !== 'string' || !options.value.includes(value)) return
    search.value = value
    if (value !== props.modelValue) {
      emit('update:model-value', value)
    }
  }

  function normalizeOnBlur (): void {
    justFocused = false
    const raw = search.value.trim() || props.modelValue
    const normalized = normalizeCandidate(raw)
    if (options.value.includes(normalized)) {
      search.value = normalized
      if (normalized !== props.modelValue) {
        emit('update:model-value', normalized)
      }
    }
  }

  function onEnter (event: KeyboardEvent): void {
    if (!menuOpen.value) {
      event.preventDefault()
      event.stopPropagation()
      normalizeOnBlur()
      emit('confirm')
      return
    }
    const input = inputElement()
    if (input && document.activeElement === input && exactOption.value && search.value === canonical.value) {
      event.preventDefault()
      event.stopPropagation()
      menuOpen.value = false
    }
  }

  function onEscape (event: KeyboardEvent): void {
    if (menuOpen.value) {
      menuOpen.value = false
      event.stopPropagation()
      return
    }
    event.preventDefault()
    event.stopPropagation()
    emit('cancel')
  }
</script>

<style scoped>
.range-time-control {
  min-width: 0;
}

.range-time-control :deep(.v-field__input) {
  padding-inline: 6px 0;
  min-height: 36px;
}

.range-time-control :deep(input) {
  color: rgb(var(--v-theme-on-surface));
  font-variant-numeric: tabular-nums;
  text-align: center;
}

.range-time-control :deep(.v-field__append-inner) {
  padding-inline-start: 0;
}

@container (max-width: 380px) {
  .range-time-control :deep(.v-field--appended) {
    padding-inline-end: 2px;
  }
}
</style>
