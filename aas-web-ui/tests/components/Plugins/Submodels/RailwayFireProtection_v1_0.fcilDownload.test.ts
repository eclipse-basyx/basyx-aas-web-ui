// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { RailwayFireProtectionData } from '@/components/Plugins/Submodels/RailwayFireProtection_v1_0/types'
import type * as templateStorage from '@/components/Plugins/Submodels/RailwayFireProtection_v1_0/utils/templateStorage'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createVuetify } from 'vuetify'
import RailwayFireProtectionFcilDownload from '@/components/Plugins/Submodels/RailwayFireProtection_v1_0/components/RailwayFireProtectionFcilDownload.vue'
import RailwayFireProtectionFcilTemplateDialog from '@/components/Plugins/Submodels/RailwayFireProtection_v1_0/components/RailwayFireProtectionFcilTemplateDialog.vue'
import { FcilRowLimitError } from '@/components/Plugins/Submodels/RailwayFireProtection_v1_0/utils/fcilExport'
import { useNavigationStore } from '@/store/NavigationStore'
import { downloadFile } from '@/utils/generalUtils'

const storage = vi.hoisted(() => ({ loadFcilTemplate: vi.fn(), saveFcilTemplate: vi.fn() }))
const fillFcilTemplate = vi.hoisted(() => vi.fn())

vi.mock('@/components/Plugins/Submodels/RailwayFireProtection_v1_0/utils/templateStorage', async importOriginal => ({
  ...await importOriginal<object>(),
  ...storage,
}))

// The real `FcilRowLimitError`, so that the component's check on its name is tested against the export module
vi.mock('@/components/Plugins/Submodels/RailwayFireProtection_v1_0/utils/fcilExport', async importOriginal => ({
  ...await importOriginal<object>(),
  fcilFileName: () => 'FCIL.xlsx',
  fillFcilTemplate,
}))

vi.mock('@/utils/generalUtils', async importOriginal => ({
  ...await importOriginal<object>(),
  downloadFile: vi.fn(),
}))

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', class {
    disconnect () {}
    observe () {}
    unobserve () {}
  })
  vi.stubGlobal('visualViewport', {
    addEventListener: vi.fn(),
    height: 768,
    offsetLeft: 0,
    offsetTop: 0,
    removeEventListener: vi.fn(),
    width: 1024,
  })
})

const template = new Uint8Array([1, 2, 3])
const filled = new Uint8Array([4, 5, 6])

const data: RailwayFireProtectionData = {
  manufacturer: null,
  material: null,
  requirementsSets: [{
    key: 'set-0',
    index: 0,
    idShort: 'RequirementsSet__00__',
    name: 'R22',
    requirement: 'R22',
    hazardLevel: { code: 'HL3', raw: 'Compliant: Hazard Level 3' },
    reportLinks: [],
  }],
  reports: [],
}

const mounted: VueWrapper[] = []

beforeEach(() => {
  setActivePinia(createPinia())
  vi.clearAllMocks()
  storage.loadFcilTemplate.mockResolvedValue(null)
  storage.saveFcilTemplate.mockResolvedValue(true)
  fillFcilTemplate.mockReturnValue(filled)
})

afterEach(() => {
  for (const wrapper of mounted.splice(0)) {
    wrapper.unmount()
  }
  document.body.innerHTML = ''
})

async function mountDownload () {
  const wrapper = mount(RailwayFireProtectionFcilDownload, {
    attachTo: document.body,
    props: { data },
    global: { plugins: [createVuetify()] },
  })
  mounted.push(wrapper)
  await flushPromises()
  return wrapper
}

async function clickDownload (wrapper: VueWrapper) {
  await wrapper.findAll('button').find(button => button.text() === 'Download FCIL')!.trigger('click')
  await flushPromises()
}

/** Sets a file in the dialog's file input, as choosing one in the browser does */
async function setTemplateFile (file: File) {
  const input = document.body.querySelector<HTMLInputElement>('.v-dialog input[type="file"]')!
  Object.defineProperty(input, 'files', { configurable: true, value: [file] })
  input.dispatchEvent(new Event('change'))
  await flushPromises()
}

/** Selects a template file in the dialog and clicks its Download FCIL button */
async function selectTemplate (file = new File([template], 'FCIL template.xlsx')) {
  await setTemplateFile(file)
  dialogButton('Download FCIL').click()
  await flushPromises()
}

function dialog (wrapper: VueWrapper) {
  return wrapper.findComponent(RailwayFireProtectionFcilTemplateDialog)
}

/** A button of the dialog, which the dialog renders into the document body */
function dialogButton (text: string) {
  return [...document.body.querySelectorAll<HTMLButtonElement>('.v-dialog button')]
    .find(button => button.textContent?.trim() === text)!
}

function snackbar () {
  return useNavigationStore().getSnackbar
}

describe('RailwayFireProtectionFcilDownload', () => {
  it('asks for the template if none is remembered', async () => {
    const wrapper = await mountDownload()
    expect(wrapper.find('[aria-label="Choose another FCIL template"]').exists()).toBe(false)

    await clickDownload(wrapper)

    expect(dialog(wrapper).props('modelValue')).toBe(true)
    expect(dialog(wrapper).props('error')).toBe('')
    expect(fillFcilTemplate).not.toHaveBeenCalled()
  })

  it('exports with the remembered template without asking for one', async () => {
    storage.loadFcilTemplate.mockResolvedValue(template)
    const wrapper = await mountDownload()
    expect(wrapper.find('[aria-label="Choose another FCIL template"]').exists()).toBe(true)

    await clickDownload(wrapper)

    expect(fillFcilTemplate).toHaveBeenCalledWith(template, data)
    expect(downloadFile).toHaveBeenCalledWith('FCIL.xlsx', expect.any(Blob))
    expect(dialog(wrapper).props('modelValue')).toBe(false)
  })

  it('asks for another template if the remembered one cannot be used', async () => {
    storage.loadFcilTemplate.mockResolvedValue(template)
    fillFcilTemplate.mockImplementation(() => {
      throw new Error('The file is no FCIL template.')
    })
    const wrapper = await mountDownload()

    await clickDownload(wrapper)

    expect(dialog(wrapper).props('modelValue')).toBe(true)
    expect(dialog(wrapper).props('error')).toBe('The FCIL could not be created: The file is no FCIL template.')
    expect(document.body.querySelector('.v-alert')?.textContent).toContain('The file is no FCIL template.')
    expect(downloadFile).not.toHaveBeenCalled()
  })

  it('enables Download FCIL in the dialog once a file is selected, and exports with that file', async () => {
    const wrapper = await mountDownload()
    await clickDownload(wrapper)
    expect(dialogButton('Download FCIL').disabled).toBe(true)

    const file = new File([template], 'FCIL template.xlsx')
    await setTemplateFile(file)
    expect(dialogButton('Download FCIL').disabled).toBe(false)

    dialogButton('Download FCIL').click()
    await flushPromises()

    expect(dialog(wrapper).emitted('select')).toEqual([[file]])
    expect(fillFcilTemplate).toHaveBeenCalledWith(template, data)
    expect(downloadFile).toHaveBeenCalledWith('FCIL.xlsx', expect.any(Blob))
  })

  it('forgets the selected file when the dialog is cancelled', async () => {
    const wrapper = await mountDownload()
    await clickDownload(wrapper)
    await setTemplateFile(new File([template], 'FCIL template.xlsx'))
    expect(dialogButton('Download FCIL').disabled).toBe(false)

    dialogButton('Cancel').click()
    await flushPromises()
    expect(dialog(wrapper).props('modelValue')).toBe(false)

    await clickDownload(wrapper)
    expect(dialog(wrapper).props('modelValue')).toBe(true)
    expect(dialogButton('Download FCIL').disabled).toBe(true)
    expect(dialog(wrapper).emitted('select')).toBeUndefined()
  })

  it('keeps the dialog open with the error and remembers nothing if the selected template cannot be used', async () => {
    fillFcilTemplate.mockImplementation(() => {
      throw new Error('The file is no FCIL template.')
    })
    const wrapper = await mountDownload()
    await clickDownload(wrapper)

    await selectTemplate()

    expect(dialog(wrapper).props('modelValue')).toBe(true)
    expect(dialog(wrapper).props('error')).toBe('The FCIL could not be created: The file is no FCIL template.')
    expect(storage.saveFcilTemplate).not.toHaveBeenCalled()
  })

  it('rejects a selected file larger than 10 MB without reading it', async () => {
    const wrapper = await mountDownload()
    await clickDownload(wrapper)
    const file = new File([template], 'large.xlsx')
    Object.defineProperty(file, 'size', { value: 10 * 1024 * 1024 + 1 })
    const arrayBuffer = vi.spyOn(file, 'arrayBuffer')

    await selectTemplate(file)

    expect(dialog(wrapper).props('error'))
      .toBe('The FCIL could not be created: The file is larger than 10 MB; the FCIL template has about 0.6 MB.')
    expect(arrayBuffer).not.toHaveBeenCalled()
    expect(fillFcilTemplate).not.toHaveBeenCalled()
    expect(storage.saveFcilTemplate).not.toHaveBeenCalled()
  })

  it('shows a row limit error in the snackbar instead of asking for another template', async () => {
    storage.loadFcilTemplate.mockResolvedValue(template)
    fillFcilTemplate.mockImplementation(() => {
      throw new FcilRowLimitError(472)
    })
    const wrapper = await mountDownload()

    await clickDownload(wrapper)

    expect(dialog(wrapper).props('modelValue')).toBe(false)
    expect(snackbar()).toMatchObject({ status: true, color: 'error' })
    expect(snackbar().text).toContain('These requirement sets need 472 rows')
  })

  it('remembers a selected template that only failed on the row limit, and shows the row limit error', async () => {
    fillFcilTemplate.mockImplementation(() => {
      throw new FcilRowLimitError(472)
    })
    const wrapper = await mountDownload()
    await clickDownload(wrapper)

    await selectTemplate()

    expect(dialog(wrapper).props('modelValue')).toBe(false)
    expect(storage.saveFcilTemplate).toHaveBeenCalledWith(template)
    expect(snackbar()).toMatchObject({ status: true, color: 'error' })
    expect(snackbar().text).toContain('These requirement sets need 472 rows')
  })

  it('exports with the selected template and warns if the storage cannot remember it', async () => {
    storage.saveFcilTemplate.mockResolvedValue(false)
    const wrapper = await mountDownload()
    await clickDownload(wrapper)

    await selectTemplate()

    expect(dialog(wrapper).props('modelValue')).toBe(false)
    expect(downloadFile).toHaveBeenCalledWith('FCIL.xlsx', expect.any(Blob))
    expect(snackbar()).toMatchObject({ status: true, color: 'warning' })
    expect(snackbar().text).toContain('could not be remembered in this browser')
    expect(wrapper.find('[aria-label="Choose another FCIL template"]').exists()).toBe(false)
  })
})

describe('templateStorage without IndexedDB', () => {
  it('remembers no template and reports that it could not', async () => {
    const actual = await vi.importActual<typeof templateStorage>(
      '@/components/Plugins/Submodels/RailwayFireProtection_v1_0/utils/templateStorage',
    )
    // jsdom has no IndexedDB, like a browser that does not allow storage
    expect(globalThis.indexedDB).toBeUndefined()

    expect(await actual.saveFcilTemplate(template)).toBe(false)
    expect(await actual.loadFcilTemplate()).toBeNull()
  })
})
