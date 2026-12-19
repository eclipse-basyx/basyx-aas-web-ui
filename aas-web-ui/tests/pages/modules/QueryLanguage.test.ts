// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { expect, it } from 'vitest'
import { START_LOCATION } from 'vue-router'
import { querySuggestionsShortcut } from '@/components/QueryLanguage/queryLanguageShortcuts'
import { shortcuts } from '@/pages/modules/QueryLanguage.vue'

it('registers query suggestions in the Query Language command palette', () => {
  const route = { ...START_LOCATION, name: 'QueryLanguage' }
  expect(shortcuts({ route })).toContain(querySuggestionsShortcut)
})
