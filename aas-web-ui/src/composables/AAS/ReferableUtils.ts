// SPDX-FileCopyrightText: 2025 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import { useIDUtils } from '@/composables/IDUtils'

function getLangStringText (langStrings: any, language: string): string {
  if (!Array.isArray(langStrings) || langStrings.length === 0) {
    return ''
  }

  const langString = langStrings.find((item: any) => {
    return item?.language === language && item?.text
  })

  return langString?.text && langString.text.trim() !== '' ? langString.text : ''
}

// Uses only Concept Descriptions already attached to the Referable, so no request is sent.
function getCdPreferredNameText (referable: any, language: string): string {
  if (!Array.isArray(referable?.conceptDescriptions)) {
    return ''
  }

  for (const conceptDescription of referable.conceptDescriptions) {
    for (const embeddedDataSpecification of conceptDescription?.embeddedDataSpecifications ?? []) {
      const preferredNameText = getLangStringText(embeddedDataSpecification?.dataSpecificationContent?.preferredName, language)
      if (preferredNameText !== '') {
        return preferredNameText
      }
    }
  }

  return ''
}

function shouldHideIdDisplay (referable: any, uuidV4Regex: RegExp): boolean {
  const isSubmodelElementListChild = !!(
    referable?.parent
    && Object.keys(referable.parent).length > 0
    && referable.parent?.modelType === 'SubmodelElementList'
  )

  return isSubmodelElementListChild || uuidV4Regex.test(referable.id)
}

export function useReferableUtils () {
  const { uuidV4Regex } = useIDUtils()

  /**
   * Extracts the display name from a Referable object based on the specified language.
   *
   * The function follows these steps to determine the display name:
   * 1. If a `displayName` entry with the specified language is found, it returns its text.
   * 2. If a `preferredName` entry with the specified language is found in the Concept Descriptions already attached to the Referable (`conceptDescriptions`), it returns its text.
   * 3. If `defaultNameToDisplay` is provided and not an empty string, it returns this value.
   * 4. If `idShort` is available and not an empty string, it returns `idShort`.
   * 5. If `id` is available and not an empty string, it returns `id`.
   * 6. If none of the above conditions are met, it returns an empty string.
   *
   * @param {Object} referable - The Referable object to extract the display name from.
   * @param {string} [language='en'] - The language code for the desired display name text. Defaults to 'en'.
   * @param {string} [defaultNameToDisplay=''] - The default name to return if no display name is found. Defaults to an empty string.
   * @returns {string} The determined display name or an appropriate fallback value.
   */
  function nameToDisplay (referable: any, language = 'en', defaultNameToDisplay = ''): string {
    const fallbackName = defaultNameToDisplay.trim() || ''

    if (!referable || Object.keys(referable).length === 0) {
      return fallbackName
    }

    const displayNameText = getLangStringText(referable.displayName, language)
    if (displayNameText !== '') {
      return displayNameText
    }

    const preferredNameText = getCdPreferredNameText(referable, language)
    if (preferredNameText !== '') {
      return preferredNameText
    }

    if (defaultNameToDisplay.trim() !== '') {
      return defaultNameToDisplay
    }

    if (referable?.idShort && referable.idShort.trim() !== '') {
      return referable.idShort
    }

    if (referable?.id && referable.id.trim() !== '') {
      // Note: Constraint AASd-120: idShort of submodel elements being a direct child of a SubmodelElementList shall not be specified.
      // This condition avoids the output of an UUID v4.
      if (shouldHideIdDisplay(referable, uuidV4Regex)) {
        return fallbackName
      }

      return referable.id
    }

    return fallbackName
  }

  /**
   * Returns the display name of a Referable that is unique among its siblings.
   *
   * An element without `idShort`, e.g. the child of a SubmodelElementList, gets its index in front,
   * as in the tree, e.g. `[0] Temperature`, or `[0] SubmodelElementCollection` without a name.
   * Other siblings may get the same name, e.g. from the `preferredName` of a shared Concept Description.
   * Then the `idShort` is appended in parentheses, e.g. `Temperature (InletTemperature)`,
   * unless the name already equals the `idShort`. A unique name is returned unchanged.
   *
   * @param {Object} referable - The Referable object to extract the display name from.
   * @param {Array} siblings - The Referables shown in the same group, the Referable included.
   * @param {string} [language='en'] - The language code for the desired display name text. Defaults to 'en'.
   * @returns {string} The display name, with the index in front if there is no `idShort`, or extended by the `idShort` if another sibling has the same name.
   */
  function uniqueNameToDisplay (referable: any, siblings: Array<any>, language = 'en'): string {
    const name = nameToDisplay(referable, language)
    const index = siblings.indexOf(referable)

    if (!referable?.idShort && index !== -1) {
      return `[${index}] ${name || referable?.modelType || ''}`.trim()
    }

    const isDuplicate = siblings.some(sibling => sibling !== referable && nameToDisplay(sibling, language) === name)

    if (isDuplicate && referable?.idShort && referable.idShort !== name) {
      return `${name} (${referable.idShort})`
    }

    return name
  }

  /**
   * Extracts the description from a Referable object based on the specified language.
   * If no suitable description is found, it returns a default description.
   *
   * The function checks if the Referable object has a non-empty `description` array,
   * and then it attempts to find a description in the specified language (default is English).
   *
   * @param {any} referable - The Referable object containing descriptions.
   * @param {string} [language='en'] - The language code indicating the desired description language.
   * @param {string} [defaultDescriptionToDisplay=''] - The default description to return if no matching description is found.
   * @returns {string} The text of the found description in the specified language or the default description if not found.
   */
  function descriptionToDisplay (referable: any, language = 'en', defaultDescriptionToDisplay = '') {
    if (
      referable
      && Object.keys(referable).length > 0
      && Array.isArray(referable?.description)
      && referable?.description.length > 0
    ) {
      const descriptionEn = referable.description.find(
        (description: any) => description && description.language === language && description.text !== '',
      )
      if (descriptionEn && descriptionEn.text) {
        return descriptionEn.text
      }
    }
    return defaultDescriptionToDisplay
  }

  /**
   * Checks if the ID, idShort, display name or description of a Referable object contains the search text, ignoring case,
   * e.g. to filter a list by the search field above it. An empty search matches every Referable object.
   *
   * @param {any} referable - The Referable object to check.
   * @param {string} search - The search text; leading and trailing whitespace is ignored.
   * @returns {boolean} Returns true if the search text is empty or found in one of the fields, false otherwise.
   */
  function referableMatchesSearch (referable: any, search: string): boolean {
    const searchLower = search.trim().toLowerCase()
    return searchLower === ''
      || [referable?.id, referable?.idShort, nameToDisplay(referable), descriptionToDisplay(referable)]
        .some(text => typeof text === 'string' && text.toLowerCase().includes(searchLower))
  }

  /**
   * Checks if the `idShort` of a Referable object matches the given `idShort`.
   * The comparison can be performed in two modes:
   * - **startsWith**: checks if the `idShort` of the Referable object starts with the given `idShort`.
   * - **strict**: indicates whether the comparison should consider case sensitivity.
   *
   * @param {any} referable - The Referable object containing the `idShort` to check.
   * @param {string} idShort - The `idShort` string to compare against the Referable's `idShort`.
   * @param {boolean} [startsWith=false] - If true, checks if the Referable's `idShort` starts with the given `idShort`.
   * @param {boolean} [strict=false] - If true, the check will be case-sensitive.
   * @returns {boolean} Returns true if a matching `idShort` is found, false otherwise.
   */
  function checkIdShort (
    referable: any,
    idShort: string,
    startsWith = false,
    strict = false,
  ): boolean {
    if (idShort.trim() === '') {
      return false
    }

    if (
      !referable
      || Object.keys(referable).length === 0
      || !referable?.idShort
      || referable?.idShort.trim() === ''
    ) {
      return false
    }

    if (startsWith) {
      // For matching e.g. ProductImage{00} with idShort ProductImage
      // For matching e.g. Markings__00__
      return strict
        ? (
            referable.idShort === idShort
            || referable.idShort.startsWith(idShort + '{')
            || referable.idShort.startsWith(idShort + '__')
          )
        : (
            referable.idShort.toLowerCase() === idShort.toLowerCase()
            || referable.idShort.toLowerCase().startsWith(idShort.toLowerCase() + '{')
            || referable.idShort.toLowerCase().startsWith(idShort.toLowerCase() + '__')
          )
    } else {
      return strict ? referable.idShort === idShort : referable.idShort.toLowerCase() === idShort.toLowerCase()
    }
  }

  /**
   * Retrieves a SubmodelElement (SME) by its `idShort` from a given Submodel (SM) or SubmodelElement (SME).
   * If the `idShort` is not found or if the input is invalid, an empty object is returned.
   *
   * The function supports the following types of elements:
   * - **Submodel (SM)**: Searches through `submodelElements`.
   * - **SubmodelElementCollection (SMC)** and **SubmodelElementList (SML)**: Searches through their `value` arrays.
   *
   * @param {string} idShort - The `idShort` of the SME to search for.
   * @param {any} submodelElement - The parent SM/SME to search within.
   * @returns {any} The found SME or an empty object if not found or input is invalid.
   */
  function getSubmodelElementByIdShort (idShort: string, submodelElement: any): any {
    const failResponse = {} as any

    if (idShort.trim() == '') {
      return failResponse
    }

    if (!submodelElement?.modelType || submodelElement?.modelType.trim() === '') {
      return failResponse
    }

    switch (submodelElement.modelType) {
      case 'Submodel': {
        if (
          submodelElement?.submodelElements
          && Array.isArray(submodelElement.submodelElements)
          && submodelElement.submodelElements.length > 0
        ) {
          return submodelElement.submodelElements.find((sme: any) => {
            return checkIdShort(sme, idShort)
          })
        }
        break
      }
      case 'SubmodelElementCollection':
      case 'SubmodelElementList': {
        if (
          submodelElement?.value
          && Array.isArray(submodelElement.value)
          && submodelElement.value.length > 0
        ) {
          return submodelElement.value.find((sme: any) => {
            return checkIdShort(sme, idShort)
          })
        }
        break
      }
    }

    return failResponse
  }
  /**
   * Retrieves an array of SubmodelElements (SMEs) by their `idShort` from a given Submodel (SM) or SubmodelElement (SME).
   * If the `idShort` is not found or if the input is invalid, an empty array is returned.
   *
   * The function supports the following types of elements:
   * - **Submodel (SM)**: Filters through `submodelElements`.
   * - **SubmodelElementCollection (SMC)** and **SubmodelElementList (SML)**: Filters through their `value` arrays.
   *
   * @param {string} idShort - The `idShort` of the SMEs to search for.
   * @param {any} submodelElement - The parent SM/SME to search within.
   * @returns {any[]} An array of found SMEs matching the `idShort`, or an empty array if not found or input is invalid.
   */
  function getSubmodelElementsByIdShort (idShort: string, submodelElement: any): any[] {
    const failResponse = [] as any[]

    if (idShort.trim() == '') {
      return failResponse
    }

    if (!submodelElement?.modelType || submodelElement?.modelType.trim() === '') {
      return failResponse
    }

    switch (submodelElement.modelType) {
      case 'Submodel': {
        if (
          submodelElement?.submodelElements
          && Array.isArray(submodelElement.submodelElements)
          && submodelElement.submodelElements.length > 0
        ) {
          return submodelElement.submodelElements.filter((sme: any) => {
            return checkIdShort(sme, idShort)
          })
        }
        break
      }
      case 'SubmodelElementCollection':
      case 'SubmodelElementList': {
        if (
          submodelElement?.value
          && Array.isArray(submodelElement.value)
          && submodelElement.value.length > 0
        ) {
          return submodelElement.value.filter((sme: any) => {
            return checkIdShort(sme, idShort)
          })
        }
        break
      }
    }

    return failResponse
  }

  return {
    nameToDisplay,
    uniqueNameToDisplay,
    descriptionToDisplay,
    referableMatchesSearch,
    checkIdShort,
    getSubmodelElementByIdShort,
    getSubmodelElementsByIdShort,
  }
}
