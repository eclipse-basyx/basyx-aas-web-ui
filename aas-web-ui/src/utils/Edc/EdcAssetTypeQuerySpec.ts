// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { CatenaXEdcQuerySpec } from '@/composables/Client/CatenaXEdcClient'
import { CX_TAXO_NAMESPACE, DCT_NAMESPACE } from '@/utils/Edc/EdcNamespaces'

/**
 * Returns a query spec that only matches catalog datasets or assets of the given Catena-X taxonomy type (`dct:type`).
 */
export function assetTypeQuerySpec (taxonomyType: string): CatenaXEdcQuerySpec {
  return {
    filterExpression: [
      {
        '@type': 'Criterion', // An EDC term by the `@vocab` of the query
        'operandLeft': `'${DCT_NAMESPACE}type'.'@id'`,
        'operator': '=',
        'operandRight': `${CX_TAXO_NAMESPACE}${taxonomyType}`,
      },
    ],
  }
}
