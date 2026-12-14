// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { DefinitionKind } from '../../types/definitions'
import type { ViewType } from '../../types/view'
import type { BaSyxComponentKey } from '@/types/BaSyx'
import { useRoute, useRouter } from 'vue-router'
import { useNavigationStore } from '@/store/NavigationStore'
import { hasContent } from '@/utils/StringUtils'
import { VIEW } from '../../types/view'

// Module-level shared state so all composable consumers mutate the same ref.
const isListOpen = ref(true)

type NavigateOptions = {
  /** navigate with `router.replace` instead of `router.push`, so no history entry is added. */
  replace?: boolean
  /** select the target even when it is already selected instead of toggling it off. */
  force?: boolean
}

export function useAbacNavigation () {
  const route = useRoute()
  const router = useRouter()
  const navigationStore = useNavigationStore()

  const isMobile = computed(() => navigationStore.getIsMobile)

  const selectedService = computed<BaSyxComponentKey | undefined>(() => {
    const paramService = route.query.service as BaSyxComponentKey | undefined
    return paramService
  })

  function onSelectService (key: BaSyxComponentKey): void {
    const query = { ...route.query }

    delete query.policy
    delete query.rule
    delete query.definition
    delete query.kind
    delete query.view

    query.service = (key)

    router.replace({ query })
  }

  const selectedPolicyVersion = computed(() => {
    const paramId = route.query.policy as string | undefined
    return paramId
  })

  function onSelectPolicy (version: string | number, { replace = false, force = false }: NavigateOptions = {}): void {
    const isCurrentlySelected = !force && selectedPolicyVersion.value?.toString() === version?.toString()
    const query = { ...route.query }

    delete query.rule
    delete query.definition
    delete query.kind

    if (isCurrentlySelected) {
      delete query.policy
    } else {
      query.policy = (version.toString())
    }

    if (replace) {
      router.replace({ query })
      return
    }

    router.push({ query })

    if (isMobile.value && !isCurrentlySelected) {
      isListOpen.value = false
    }
  }

  const selectedRuleIndex = computed(() => {
    const paramIndex = route.query.rule as string | undefined
    return paramIndex
  })

  function onSelectRule (index: string | number, { replace = false, force = false }: NavigateOptions = {}): void {
    const isCurrentlySelected = !force && selectedRuleIndex.value?.toString() === index?.toString()
    const query = { ...route.query }

    if (isCurrentlySelected) {
      delete query.rule
    } else {
      query.rule = (index.toString())
    }

    if (replace) {
      router.replace({ query })
      return
    }

    router.push({ query })
  }

  const selectedDefinitionKind = computed<DefinitionKind | undefined>(() => {
    const paramKind = route.query.kind as DefinitionKind | undefined
    return paramKind
  })

  const selectedDefinitionName = computed(() => {
    const paramDefinition = route.query.definition as string | undefined
    return paramDefinition
  })

  function onSelectDefinitionKind (kind: DefinitionKind | 'all'): void {
    const isCurrentlySelected = selectedDefinitionKind.value?.toString() === kind.toString()

    const query = { ...route.query }

    if (kind === 'all') {
      // Remove kind if no definition is selected
      if (!hasContent(selectedDefinitionName.value)) {
        delete query.kind
      }
    } else {
      // Remove definition if selected kind changes
      if (!isCurrentlySelected) {
        delete query.definition
      }

      query.kind = (kind)
    }

    router.push({ query })
  }

  function onSelectDefinition (name: string, kind: DefinitionKind, { replace = false, force = false }: NavigateOptions = {}): void {
    // Note: we can have definitions of different kind using the same name
    const isCurrentlySelected = !force && selectedDefinitionName.value?.toString() === name?.toString() && selectedDefinitionKind.value?.toString() === kind.toString()
    const query = { ...route.query }

    if (isCurrentlySelected) {
      delete query.definition
      delete query.kind
    } else {
      query.definition = (name)
      query.kind = (kind)
    }

    if (replace) {
      router.replace({ query })
      return
    }

    router.push({ query })
  }

  const selectedView = computed<ViewType>(() => {
    const v = route.query.view as string | undefined
    return v && Object.values(VIEW).includes(v as ViewType) ? (v as ViewType) : VIEW.RULES
  })

  function onChangeView (value: string): void {
    if (route.query.view === value) {
      return
    }
    router.replace({ query: { ...route.query, view: value } })
  }

  watch(isMobile, val => {
    if (!val) {
      isListOpen.value = true
    }
  })

  return {
    selectedService,
    onSelectService,
    selectedPolicyVersion,
    onSelectPolicy,
    selectedRuleIndex,
    onSelectRule,
    selectedDefinitionKind,
    onSelectDefinitionKind,
    selectedDefinitionName,
    onSelectDefinition,
    selectedView,
    onChangeView,
    isListOpen,
    isMobile,
  }
}
