// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

export default {
  children: [
    {
      path: 'pcf',
      name: 'PCF',
      component: () => import('@/pages/modules/DPPDemo/Pcf.vue'),
      meta: {
        title: 'DPP Product Carbon Footprint',
      },
    },
  ],
}
