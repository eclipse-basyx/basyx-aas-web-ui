// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { BaSyxComponentKey } from '@/types/BaSyx'

export interface AbacService {
  name: string
  url: string
  componentKey: BaSyxComponentKey
  available: boolean
}
