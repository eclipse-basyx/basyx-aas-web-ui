<!--
SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors

SPDX-License-Identifier: MIT
-->

<template>
  <ActionMenu v-model="isMenuOpen" :aria-label="t('definitions.menu', { name: definition.name })">
    <ActionMenuItem
      :icon="ICONS.UPDATE"
      :label="t('definitions.update')"
      @click="doAction('update')"
    />

    <v-divider />

    <ActionMenuItem
      color="error"
      :disabled="deleteDisabled"
      :icon="ICONS.DELETE"
      :label="t('definitions.delete')"
      @click="doAction('delete')"
    />
  </ActionMenu>

  <ConfirmDialog
    v-model="deleteDialog"
    :cancel-label="t('definitions.deleteDialog.cancel')"
    confirm-color="error"
    :confirm-label="t('definitions.deleteDialog.delete')"
    :loading="isDeleting"
    :message="t('definitions.deleteDialog.message', { name: definition.name })"
    :title="t('definitions.deleteDialog.title')"
    @confirm="doAction('delete')"
  />
</template>

<script setup lang="ts">
  import type { Definition, DefinitionKind } from '../../../types/definitions'
  import { useNavigationStore } from '@/store/NavigationStore'
  import { hasContent } from '@/utils/StringUtils'
  import { useDeleteDefinition } from '../../../api/definition/useDeleteDefinition'
  import { DEFINITION_DIALOG_KEY } from '../../../constants/inject'
  import { useAbacNavigation } from '../../../hooks/navigation/useAbacNavigation'
  import { useAbacI18n } from '../../../i18n/useAbacI18n'
  import ConfirmDialog from '../../shared/dialog/ConfirmDialog.vue'
  import ActionMenu from '../../shared/menu/ActionMenu.vue'
  import ActionMenuItem from '../../shared/menu/ActionMenuItem.vue'

  type DefinitionAction = 'update' | 'delete'

  const ICONS = {
    UPDATE: 'mdi-pencil',
    DELETE: 'mdi-delete',
  } as const

  const { definition, kind, deleteDisabled } = defineProps<{ definition: Definition, kind: DefinitionKind, deleteDisabled?: boolean }>()

  const openDialog = inject(DEFINITION_DIALOG_KEY)

  const { t } = useAbacI18n()
  const navigationStore = useNavigationStore()

  const { selectedPolicyVersion, selectedDefinitionName, selectedDefinitionKind, onSelectDefinition } = useAbacNavigation()

  const { mutateAsync: deleteDefinition, isPending: isDeleting } = useDeleteDefinition()

  const isMenuOpen = ref(false)
  const deleteDialog = ref(false)

  async function doAction (action: DefinitionAction): Promise<void> {
    isMenuOpen.value = false

    const name = definition.name
    const versionId = selectedPolicyVersion.value
    if (!hasContent(name) || !hasContent(kind) || !hasContent(versionId)) return

    try {
      switch (action) {
        case 'update': {
          onSelectDefinition(name, kind, { force: true })
          openDialog?.({ mode: action, definition, kind })
          return
        }
        case 'delete': {
          if (deleteDisabled) return
          if (!deleteDialog.value) {
            deleteDialog.value = true
            return
          }
          await deleteDefinition({ versionId, kind, name }, { onSettled: () => deleteDialog.value = false })
          // Remove selected definition only if it was selected already
          // e.g. user can select DEF-A but open the menu on DEF-B
          if (selectedDefinitionName.value === name && selectedDefinitionKind.value === kind) onSelectDefinition(name, kind, { replace: true })

          break
        }
      }

      navigationStore.dispatchSnackbar({
        status: true,
        timeout: 3000,
        color: 'success',
        btnColor: 'buttonText',
        text: t(`definitions.success.${action}`),
      })
    } catch {
      navigationStore.dispatchSnackbar({
        status: true,
        timeout: 8000,
        color: 'error',
        btnColor: 'buttonText',
        text: t(`definitions.error.${action}`),
      })
    }
  }
</script>
