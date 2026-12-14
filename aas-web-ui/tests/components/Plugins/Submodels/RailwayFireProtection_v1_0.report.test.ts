// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { FireReport } from '@/components/Plugins/Submodels/RailwayFireProtection_v1_0/types'
import { mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { describe, expect, it, vi } from 'vitest'
import { createVuetify } from 'vuetify'
import RailwayFireProtectionReport from '@/components/Plugins/Submodels/RailwayFireProtection_v1_0/components/RailwayFireProtectionReport.vue'

vi.mock('@/composables/AAS/SubmodelElements/File', () => ({
  useSMEFile: () => ({ downloadFile: vi.fn() }),
}))

function report (file: { value: string, contentType: string }): FireReport {
  return {
    key: 'report-0',
    index: 0,
    idShort: 'Report',
    reportNumbers: [],
    file: { idShort: 'ReportFile', modelType: 'File', ...file },
    comment: '',
    tests: [],
    lab: null,
  }
}

async function openPreview (file: { value: string, contentType: string }) {
  const wrapper = mount(RailwayFireProtectionReport, {
    props: { report: report(file) },
    global: {
      plugins: [createVuetify(), createPinia()],
      stubs: {
        PDFPreview: { template: '<div data-test="pdf-preview" />' },
        ImagePreview: { template: '<div data-test="image-preview" />' },
      },
    },
  })
  const previewButton = wrapper.findAll('button').find(button => button.text() === 'Preview')
  await previewButton?.trigger('click')
  return { wrapper, previewButton }
}

describe('RailwayFireProtectionReport', () => {
  it('previews a PDF by its content type', async () => {
    const { wrapper } = await openPreview({ value: '/files/report', contentType: 'application/pdf' })

    expect(wrapper.find('[data-test="pdf-preview"]').exists()).toBe(true)
  })

  it('previews a PDF whose content type has parameters', async () => {
    const { wrapper } = await openPreview({ value: '/files/report', contentType: 'application/pdf; charset=binary' })

    expect(wrapper.find('[data-test="pdf-preview"]').exists()).toBe(true)
  })

  it('treats only application/pdf as PDF, as PDFPreview does', async () => {
    const { wrapper, previewButton } = await openPreview({ value: '/files/report.pdf', contentType: 'application/x-pdf' })

    expect(wrapper.find('.mdi-file-pdf-box').exists()).toBe(false)
    expect(previewButton).toBeUndefined()
  })

  it('ignores a .pdf file name when the content type says image', async () => {
    const { wrapper } = await openPreview({ value: '/files/scan.pdf', contentType: 'image/png' })

    expect(wrapper.find('[data-test="pdf-preview"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="image-preview"]').exists()).toBe(true)
  })

  it('offers no preview for a .pdf file name with another content type', async () => {
    const { previewButton } = await openPreview({ value: '/files/report.pdf', contentType: 'text/plain' })

    expect(previewButton).toBeUndefined()
  })
})
