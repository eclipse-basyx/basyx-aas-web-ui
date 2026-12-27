// SPDX-FileCopyrightText: 2024 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

import type { SnackbarType } from '@/types/Application'
import type { BaSyxComponentKey } from '@/types/BaSyx'
import type { InfrastructureConfig } from '@/types/Infrastructure'
import { useAuth } from '@/composables/Auth/useAuth'
import { useEnvStore } from '@/store/EnvironmentStore'
import { useInfrastructureStore } from '@/store/InfrastructureStore'
import { useNavigationStore } from '@/store/NavigationStore'
import { isValidCustomHeader } from '@/utils/CustomHeaderUtils'
import { getComponentLabel } from '@/utils/InfrastructureUtils'
import { parseTrustedOrigin } from '@/utils/TrustedOriginUtils'
import { urlPathOf } from '@/utils/url'

class NetworkRequestError extends TypeError {}

class RequestConfigurationError extends Error {
  constructor (error: unknown) {
    super(error instanceof Error ? error.message : String(error), { cause: error })
    this.name = error instanceof Error ? error.name : 'Error'
  }
}

class UntrustedEndpointError extends Error {
  constructor (message = 'Untrusted endpoint blocked. Add its origin to the selected infrastructure to allow requests.') {
    super(message)
  }
}

class BlockedRedirectError extends UntrustedEndpointError {
  constructor () {
    super('Redirect blocked because its destination cannot be verified.')
  }
}

function isInteractiveOAuth2WithoutToken (statusCode: number | undefined, infra: InfrastructureConfig | null | undefined): boolean {
  return statusCode === 403
    && infra?.auth?.securityType === 'OAuth2'
    && infra.auth.oauth2?.authFlow !== 'client-credentials'
    && !infra.token?.accessToken
}

export interface RequestErrorHandlingOptions {
  /**
   * Builds the error details of a failed request from its payload, e.g. for the error format of a specific server.
   * `undefined` falls back to the default details, an empty string means no details.
   */
  formatErrorDetails?: (errorData: unknown) => string | undefined
  /**
   * Status codes which are an expected outcome for this request or handler instance.
   * Authentication and authorization failures are never suppressed.
   */
  suppressStatuses?: ReadonlyArray<number>
  /**
   * Cancels the request without showing an error message.
   */
  signal?: AbortSignal
  /**
   * Reports a redirect as `redirected: true` without an error message.
   * Its target stays hidden and is never requested.
   */
  acceptRedirect?: boolean
  /** Identifies a configured component probe independently of its display text. */
  connectionCheck?: BaSyxComponentKey
}

export interface RequestResult<T = unknown> {
  success: boolean
  data?: T
  status?: number
  details?: string // Error details of a failed request, the same as consumeLastRequestFailureDetails returns for it
  raw?: Response
  aborted?: true
  /** Why a request failed: no response, invalid local request setup, an HTTP error status, or an unusable response body. */
  failureKind?: 'network' | 'configuration' | 'http' | 'invalid-response'
}

function classifyRequestFailure (error: unknown, statusCode?: number): RequestResult['failureKind'] {
  if (error instanceof NetworkRequestError) {
    return 'network'
  }
  if (error instanceof RequestConfigurationError) {
    return 'configuration'
  }
  return statusCode === undefined ? 'invalid-response' : 'http'
}

export interface RequestSecurityContext {
  /**
   * Infrastructure whose configured endpoints and credentials authorize this request.
   */
  infrastructure: InfrastructureConfig
  /**
   * Prevents a request with draft credentials from changing the saved login state.
   */
  isolateAuthenticationFailures?: boolean
}

/**
 * Sets default error handling options for requests made through this instance.
 * Explicit per-request options replace these defaults; they are not merged.
 * Other instances keep their own defaults.
 */
export function useRequestHandling (defaultErrorOptions: RequestErrorHandlingOptions = {}) {
  let lastRequestFailureStatus: number | undefined
  let lastRequestFailureDetails: string | undefined

  function setLastRequestFailureStatus (status: number | undefined): void {
    lastRequestFailureStatus = status
  }

  function setLastRequestFailureDetails (details: string | undefined): void {
    lastRequestFailureDetails = details
  }

  function buildErrorDetailsFromPayload (errorData: any, errorHandlingOptions: RequestErrorHandlingOptions = {}): string {
    const formatErrorDetails = errorHandlingOptions.formatErrorDetails ?? defaultErrorOptions.formatErrorDetails
    const formattedDetails = formatErrorDetails?.(errorData)
    if (formattedDetails !== undefined) {
      return formattedDetails
    }

    if (Array.isArray(errorData)) {
      return buildArrayErrorDetails(errorData)
    }

    if (errorData && typeof errorData === 'object') {
      return buildObjectErrorDetails(errorData as Record<string, unknown>)
    }

    if (typeof errorData === 'string') {
      return errorData
    }

    return ''
  }

  function buildArrayErrorDetails (errorData: unknown[]): string {
    return errorData.map(entry => {
      if (!entry || typeof entry !== 'object') {
        return ''
      }
      const error = entry as Record<string, unknown>
      const lines: string[] = []

      appendErrorLine(lines, 'Status', error.code)
      appendErrorLine(lines, 'Message Type', error.messageType)
      appendErrorLine(lines, 'Correlation ID', error.correlationId)

      if (error.timestamp) {
        appendErrorLine(lines, 'Timestamp', new Date(String(error.timestamp)).toLocaleString())
      }

      appendErrorLine(lines, 'Text', error.text)

      return lines.join('\n')
    }).filter(Boolean).join('\n\n')
  }

  function buildObjectErrorDetails (errorData: Record<string, unknown>): string {
    const lines: string[] = []
    const message = errorData.error ?? errorData.message ?? errorData.text
    const route = [errorData.method, errorData.path]
      .map(value => typeof value === 'string' ? value.trim() : '')
      .filter(Boolean)
      .join(' ')

    appendErrorLine(lines, 'Status', errorData.status)
    appendErrorLine(lines, 'Code', errorData.code)
    appendErrorLine(lines, 'Message', message)
    appendErrorLine(lines, 'Details', errorData.details)
    appendErrorLine(lines, 'Route', route)
    appendErrorLine(lines, 'Correlation ID', errorData.correlationId)
    appendErrorLine(lines, 'Timestamp', errorData.timestamp)
    if (Array.isArray(errorData.messages)) {
      const messages = buildArrayErrorDetails(errorData.messages)
      if (messages !== '') {
        lines.push(messages)
      }
    }

    return lines.join('\n')
  }

  function appendErrorLine (lines: string[], label: string, value: unknown): void {
    let text = ''
    if (typeof value === 'string') {
      text = value.trim()
    } else if (value !== null && typeof value === 'object') {
      // String() would turn an object into [object Object]
      try {
        text = JSON.stringify(value)
      } catch {
        text = ''
      }
    } else if (value !== undefined && value !== null) {
      text = String(value)
    }

    if (['', '{}', '[]'].includes(text)) {
      return
    }

    lines.push(`${label}: ${text}`)
  }

  function consumeLastRequestFailureStatus (): number | undefined {
    const status = lastRequestFailureStatus
    lastRequestFailureStatus = undefined
    return status
  }

  function consumeLastRequestFailureDetails (): string | undefined {
    const details = lastRequestFailureDetails
    lastRequestFailureDetails = undefined
    return details
  }

  const navigationStore = useNavigationStore()
  const infrastructureStore = useInfrastructureStore()
  const environmentStore = useEnvStore()
  const { showLoginRequiredSnackbar } = useAuth()

  function getRequestOwnerId (): string | undefined {
    return infrastructureStore.getSelectedInfrastructure?.id
  }

  function isCurrentRequestOwner (requestOwnerId: string | undefined): boolean {
    return requestOwnerId === getRequestOwnerId()
  }

  function showRequestError (
    error: unknown,
    errorMessage: string,
    statusCode?: number,
    networkRequest?: SnackbarType['networkRequest'],
  ): void {
    const isNetworkError = error instanceof NetworkRequestError && statusCode === undefined
    const networkContext = isNetworkError
      ? { kind: 'network-error' as const, infrastructureId: getRequestOwnerId(), ...(networkRequest ? { networkRequest } : {}) }
      : {}

    if (isNetworkError && networkRequest?.operation === 'connection-check' && networkRequest.component) {
      const componentLabel = `${getComponentLabel(networkRequest.component)} URL`
      navigationStore.dispatchSnackbar({
        status: true,
        timeout: 60_000,
        color: 'error',
        btnColor: 'buttonText',
        baseError: 'Unable to connect to the configured BaSyx environment.',
        extendedError: `${componentLabel} could not be reached. Make sure the corresponding BaSyx component is running and verify its endpoint and CORS settings.\n\nTechnical details: ${errorMessage}`,
        ...networkContext,
      })
      return
    }

    navigationStore.dispatchSnackbar({
      status: true,
      timeout: 60_000,
      color: 'error',
      btnColor: 'buttonText',
      text: 'Error! Server responded with: ' + error,
      ...networkContext,
    })
  }

  /**
   * Centralized error handler for catch blocks
   * Handles authentication errors and general errors
   */
  function handleRequestError (
    error: unknown,
    disableMessage: boolean,
    errorHandlingOptions: RequestErrorHandlingOptions = {},
    requestOwnerId: string | undefined = getRequestOwnerId(),
    requestInfrastructure: InfrastructureConfig | null | undefined = infrastructureStore.getSelectedInfrastructure,
    isolateAuthenticationFailures = false,
    networkRequest?: SnackbarType['networkRequest'],
    responseDetails?: string, // Error details of the response body, e.g. which role is missing
  ): { success: false, status?: number, details?: string, aborted?: true, blocked?: true, redirected?: true, failureKind?: RequestResult['failureKind'] } {
    if (error instanceof BlockedRedirectError && errorHandlingOptions.acceptRedirect) {
      setLastRequestFailureStatus(undefined)
      setLastRequestFailureDetails(undefined)
      return { success: false, redirected: true }
    }

    if (error instanceof UntrustedEndpointError) {
      setLastRequestFailureStatus(undefined)
      setLastRequestFailureDetails(error.message)
      navigationStore.dispatchSnackbar({
        status: true,
        timeout: 8000,
        color: 'error',
        btnColor: 'buttonText',
        text: error.message,
      })
      return { success: false, blocked: true }
    }

    if (
      (error instanceof DOMException && error.name === 'AbortError')
      || (error instanceof Error && error.name === 'AbortError')
    ) {
      return { success: false, aborted: true }
    }

    const errorMessage = error instanceof Error ? error.message : String(error)
    const statusCode = extractStatusCode(errorMessage)
    const is401Error = statusCode === 401
    const is403Error = statusCode === 403
    setLastRequestFailureStatus(statusCode)
    setLastRequestFailureDetails(errorMessage)

    if (!isCurrentRequestOwner(requestOwnerId)) {
      return { success: false, status: statusCode, details: errorMessage }
    }

    const hasAuth = requestInfrastructure?.auth && requestInfrastructure.auth.securityType !== 'No Authentication'
    const isAuthenticationRequired
      = is401Error || isInteractiveOAuth2WithoutToken(statusCode, requestInfrastructure)

    // Handle authentication errors
    if (isAuthenticationRequired && hasAuth && !isolateAuthenticationFailures) {
      if (requestInfrastructure?.id) {
        infrastructureStore.setAuthenticationStatusForInfrastructure(requestInfrastructure.id, false)
      }
      showLoginRequiredSnackbar()

      return { success: false, status: statusCode, details: errorMessage }
    }

    if (is403Error && hasAuth && !isolateAuthenticationFailures) {
      // Only a client that knows the error format of its server shows the reason, e.g. the EDC client: other servers
      // answer a 403 with technical fields (status, route, timestamp) that don't tell the user anything
      const showsReason = (errorHandlingOptions.formatErrorDetails ?? defaultErrorOptions.formatErrorDetails) !== undefined
      showAccessDeniedSnackbar(requestInfrastructure?.id, showsReason ? responseDetails : undefined)
      return { success: false, status: statusCode, details: errorMessage }
    }

    // Handle other errors
    if (!disableMessage && !shouldSuppressStatus(statusCode, errorHandlingOptions)) {
      showRequestError(error, errorMessage, statusCode, networkRequest)
    }
    return { success: false, status: statusCode, details: errorMessage, failureKind: classifyRequestFailure(error, statusCode) }
  }

  /**
   * Shows that the infrastructure refused a request, once per infrastructure while the message is shown.
   * The reason of the response, e.g. the missing role, tells the user whom to ask; without one, a general text.
   * Only clients with `formatErrorDetails` pass a reason.
   */
  function showAccessDeniedSnackbar (infrastructureId: string | undefined, responseDetails: string | undefined): void {
    const currentSnackbar = navigationStore.getSnackbar
    if (
      currentSnackbar.status
      && currentSnackbar.kind === 'access-denied'
      && currentSnackbar.infrastructureId === infrastructureId
    ) {
      return
    }

    navigationStore.dispatchSnackbar({
      status: true,
      timeout: 8000,
      color: 'warning',
      btnColor: 'buttonText',
      baseError: 'Access denied!',
      extendedError: responseDetails || 'You are not allowed to perform this action.',
      infrastructureId,
      kind: 'access-denied',
    })
  }

  function shouldSuppressStatus (
    status: number | undefined,
    errorHandlingOptions: RequestErrorHandlingOptions,
  ): boolean {
    return status !== undefined && errorHandlingOptions.suppressStatuses?.includes(status) === true
  }

  function extractStatusCode (errorMessage: string): number | undefined {
    const explicitErrorStatusMatch = errorMessage.match(/Error status:\s*(\d{3})/i)
    if (explicitErrorStatusMatch) {
      const statusCode = Number(explicitErrorStatusMatch[1])
      return Number.isNaN(statusCode) ? undefined : statusCode
    }

    const explicitStatusMatch = errorMessage.match(/\bstatus(?:\s*code)?\s*[:=]\s*(\d{3})\b/i)
    if (!explicitStatusMatch) {
      return undefined
    }

    const statusCode = Number(explicitStatusMatch[1])
    if (Number.isNaN(statusCode)) {
      return undefined
    }

    return statusCode
  }

  function extractErrorStatusFromPayload (data: any): number | undefined {
    if (!data) {
      return undefined
    }

    if (Array.isArray(data) && data.length > 0) {
      const first = data[0] as { code?: unknown, status?: unknown }
      const fromCode = Number(first?.code)
      if (!Number.isNaN(fromCode) && fromCode >= 400) {
        return fromCode
      }
      const fromStatus = Number(first?.status)
      if (!Number.isNaN(fromStatus) && fromStatus >= 400) {
        return fromStatus
      }
      return undefined
    }

    if (typeof data === 'object') {
      const payload = data as { status?: unknown, code?: unknown }
      const fromStatus = Number(payload.status)
      if (!Number.isNaN(fromStatus) && fromStatus >= 400) {
        return fromStatus
      }
      const fromCode = Number(payload.code)
      if (!Number.isNaN(fromCode) && fromCode >= 400) {
        return fromCode
      }
    }

    return undefined
  }

  async function parseJsonIfPresent (response: Response): Promise<any> {
    const bodyText = await response.text()
    if (bodyText.trim() === '') {
      return undefined
    }
    return JSON.parse(bodyText)
  }

  function getResponseContentType (response: Response): string {
    return response.headers.get('Content-Type')?.split(';', 1)[0] ?? ''
  }

  function handlePayloadFailure (
    status: number,
    data: any,
    context: string,
    disableMessage: boolean,
    errorHandlingOptions: RequestErrorHandlingOptions = {},
    requestOwnerId: string | undefined = getRequestOwnerId(),
    requestInfrastructure: InfrastructureConfig | null | undefined = infrastructureStore.getSelectedInfrastructure,
    isolateAuthenticationFailures = false,
  ): { success: false, status: number, details?: string, data?: any } {
    const details = buildErrorDetailsFromPayload(data, errorHandlingOptions) || undefined
    setLastRequestFailureStatus(status)
    setLastRequestFailureDetails(details)

    if (!isCurrentRequestOwner(requestOwnerId)) {
      return { success: false, status, details }
    }

    if (status === 401 || status === 403) {
      handleRequestError(
        new Error('Error status: ' + status),
        disableMessage,
        errorHandlingOptions,
        requestOwnerId,
        requestInfrastructure,
        isolateAuthenticationFailures,
        undefined,
        details,
      )
      setLastRequestFailureStatus(status)
      setLastRequestFailureDetails(details)
      return { success: false, status, details }
    }

    const suppressStatus = shouldSuppressStatus(status, errorHandlingOptions)

    if (!disableMessage && !suppressStatus) {
      errorHandler(data, context)
    }

    return { success: false, status, details, data: suppressStatus ? data : undefined }
  }

  function getRequest (
    path: string,
    context: string,
    disableMessage: boolean,
    headers: Headers = new Headers(),
    errorHandlingOptions: RequestErrorHandlingOptions = defaultErrorOptions,
    responseType: 'auto' | 'blob' = 'auto',
    securityContext?: RequestSecurityContext,
  ): any {
    const requestInfrastructure = securityContext?.infrastructure ?? infrastructureStore.getSelectedInfrastructure
    const requestOwnerId = requestInfrastructure?.id
    return fetchWithAuthentication(
      path,
      { method: 'GET', headers, signal: errorHandlingOptions.signal },
      shouldAddAuthorizationHeader(path),
      requestInfrastructure,
    )
      .then(async response => {
        // File previews need the original bytes, including malformed JSON and its whitespace.
        // Error responses still follow the existing payload/error handling below.
        if (response.ok && responseType === 'blob') {
          return { response, data: await response.blob() }
        }
        const contentType = getResponseContentType(response)
        // Check if the Server responded with content.
        if (
          contentType === 'application/json'
          && response.headers.get('Content-Length') !== '0'
        ) {
          return { response, data: await parseJsonIfPresent(response) } // Return the response as JSON
        } else if (
          contentType === 'application/asset-administration-shell-package+xml'
          && response.headers.get('Content-Length') !== '0'
        ) {
          return { response, data: await response.blob() } // Return the response as Blob}
        } else if (
          contentType.includes('image')
          && response.headers.get('Content-Length') !== '0'
        ) {
          return { response, data: await response.blob() } // Return the response as Blob
        } else if (
          contentType === 'text/csv'
          && response.headers.get('Content-Length') !== '0'
        ) {
          return { response, data: await response.text() } // Return the response as text
        } else if (
          contentType === 'text/plain'
          && response.headers.get('Content-Length') !== '0'
        ) {
          return { response, data: await response.text() } // Return the response as text
        } else if (
          contentType === 'application/pdf'
          && response.headers.get('Content-Length') !== '0'
        ) {
          return { response, data: await response.blob() } // Return the response as Blob
        } else if (!response.ok) {
          return { response, data: undefined }
        } else if (response.ok && response.status >= 200 && response.status < 300) {
          return { response, data: await response.blob() } // Return the response as Blob
        } else {
          // Unexpected HTTP status
          throw new Error('Unexpected HTTP status: ' + response.status)
        }
      })
      .then(({ response, data }) => {
        // Check if the Server responded with an error
        const failureStatus = extractErrorStatusFromPayload(data) ?? (response.ok ? undefined : response.status)
        if (failureStatus !== undefined) {
          return {
            ...handlePayloadFailure(
              failureStatus,
              data,
              context,
              disableMessage,
              errorHandlingOptions,
              requestOwnerId,
              requestInfrastructure,
              securityContext?.isolateAuthenticationFailures,
            ),
            raw: response,
          }
        } else if (data !== undefined) {
          setLastRequestFailureStatus(undefined)
          setLastRequestFailureDetails(undefined)
          // Successful response from the server
          return { success: true, data, status: response.status, raw: response }
        } else if (response.ok && response.status >= 200 && response.status < 300) {
          setLastRequestFailureStatus(undefined)
          setLastRequestFailureDetails(undefined)
          // Empty successful response
          return { success: true, data: {}, status: response.status, raw: response }
        } else {
          // Unexpected response format
          throw new Error('Unexpected response format')
        }
      })
      .catch(error => handleRequestError(
        error,
        disableMessage,
        errorHandlingOptions,
        requestOwnerId,
        requestInfrastructure,
        securityContext?.isolateAuthenticationFailures,
        securityContext?.isolateAuthenticationFailures
          ? undefined
          : {
              url: path,
              operation: errorHandlingOptions.connectionCheck ? 'connection-check' : 'read',
              ...(errorHandlingOptions.connectionCheck ? { component: errorHandlingOptions.connectionCheck } : {}),
            },
      ))
  }

  function postRequest (
    path: string,
    body: any,
    headers: Headers,
    context: string,
    disableMessage: boolean,
    isTSRequest = false,
    errorHandlingOptions: RequestErrorHandlingOptions = defaultErrorOptions,
    securityContext?: RequestSecurityContext,
  ): any {
    const requestInfrastructure = securityContext?.infrastructure ?? infrastructureStore.getSelectedInfrastructure
    const requestOwnerId = requestInfrastructure?.id
    return fetchWithAuthentication(
      path,
      { method: 'POST', body, headers, signal: errorHandlingOptions.signal },
      !isTSRequest,
      requestInfrastructure,
    )
      .then(async response => {
        const contentType = getResponseContentType(response)
        // Check if the Server responded with content
        if (
          contentType === 'application/json'
          && response.headers.get('Content-Length') !== '0'
        ) {
          return { response, data: await parseJsonIfPresent(response) } // Return the response as JSON
        } else if (
          contentType === 'text/csv'
          && response.headers.get('Content-Length') !== '0'
        ) {
          return { response, data: await response.text() } // Return the response as text
        } else if (response.ok) {
          return { response, data: undefined } // Return without content
        } else {
          return { response, data: undefined }
        }
      })
      .then(({ response, data }) => {
        // Check if the Server responded with an error
        const payloadStatus = extractErrorStatusFromPayload(data)
        if (payloadStatus !== undefined) {
          return {
            ...handlePayloadFailure(
              payloadStatus,
              data,
              context,
              disableMessage,
              errorHandlingOptions,
              requestOwnerId,
              requestInfrastructure,
              securityContext?.isolateAuthenticationFailures,
            ),
            raw: response,
          }
        } else if (!response.ok) {
          const details = buildErrorDetailsFromPayload(data, errorHandlingOptions) || undefined
          setLastRequestFailureStatus(response.status)
          setLastRequestFailureDetails(details)
          if (
            isCurrentRequestOwner(requestOwnerId)
            && !disableMessage
            && !shouldSuppressStatus(response.status, errorHandlingOptions)
            && data
          ) {
            errorHandler(data, context)
          }
          return {
            success: false,
            status: response.status,
            details,
            data: shouldSuppressStatus(response.status, errorHandlingOptions) ? data : undefined,
            raw: response,
          }
        } else if (data) {
          setLastRequestFailureStatus(undefined)
          setLastRequestFailureDetails(undefined)
          // Successful response from the server
          return { success: true, data, status: response.status, raw: response }
        } else if (data === null || data === undefined) {
          setLastRequestFailureStatus(undefined)
          setLastRequestFailureDetails(undefined)
          // in this case no content is expected
          return { success: true, status: response.status, raw: response }
        } else {
          // Unexpected response format
          throw new Error('Unexpected response format')
        }
      })
      .catch(error => handleRequestError(
        error,
        disableMessage,
        errorHandlingOptions,
        requestOwnerId,
        requestInfrastructure,
        securityContext?.isolateAuthenticationFailures,
      ))
  }

  function putRequest (
    path: string,
    body: any,
    headers: Headers,
    context: string,
    disableMessage: boolean,
    errorHandlingOptions: RequestErrorHandlingOptions = defaultErrorOptions,
  ): any {
    const requestOwnerId = getRequestOwnerId()
    return fetchWithAuthentication(path, { method: 'PUT', body, headers, signal: errorHandlingOptions.signal })
      .then(async response => {
        const contentType = getResponseContentType(response)
        // Check if the Server responded with content
        if (
          contentType === 'application/json'
          && response.headers.get('Content-Length') !== '0'
        ) {
          return { response, data: await parseJsonIfPresent(response) } // Return the response as JSON
        } else if (response.ok) {
          return { response, data: undefined } // Return without content
        } else {
          return { response, data: undefined }
        }
      })
      .then(({ response, data }) => {
        // Check if the Server responded with an error
        const payloadStatus = extractErrorStatusFromPayload(data)
        if (payloadStatus !== undefined) {
          return {
            ...handlePayloadFailure(payloadStatus, data, context, disableMessage, errorHandlingOptions, requestOwnerId),
            raw: response,
          }
        } else if (!response.ok) {
          return {
            ...handlePayloadFailure(response.status, data, context, disableMessage, errorHandlingOptions, requestOwnerId),
            raw: response,
          }
        } else if (data) {
          setLastRequestFailureStatus(undefined)
          setLastRequestFailureDetails(undefined)
          // Successful response from the server
          return { success: true, data, status: response.status, raw: response }
        } else if (data === null || data === undefined) {
          setLastRequestFailureStatus(undefined)
          setLastRequestFailureDetails(undefined)
          // in this case no content is expected
          return { success: true, status: response.status, raw: response }
        } else {
          // Unexpected response format
          throw new Error('Unexpected response format')
        }
      })
      .catch(error => handleRequestError(error, disableMessage, errorHandlingOptions, requestOwnerId))
  }

  function patchRequest (
    path: string,
    body: any,
    headers: Headers,
    context: string,
    disableMessage: boolean,
    errorHandlingOptions: RequestErrorHandlingOptions = defaultErrorOptions,
  ): any {
    const requestOwnerId = getRequestOwnerId()
    return fetchWithAuthentication(path, { method: 'PATCH', body, headers, signal: errorHandlingOptions.signal })
      .then(async response => {
        const contentType = getResponseContentType(response)
        // Check if the Server responded with content
        if (
          contentType === 'application/json'
          && response.headers.get('Content-Length') !== '0'
        ) {
          return { response, data: await parseJsonIfPresent(response) } // Return the response as JSON
        } else if (response.ok) {
          return { response, data: undefined } // Return without content
        } else {
          return { response, data: undefined }
        }
      })
      .then(({ response, data }) => {
        // Check if the Server responded with an error
        const payloadStatus = extractErrorStatusFromPayload(data)
        if (payloadStatus !== undefined) {
          return {
            ...handlePayloadFailure(payloadStatus, data, context, disableMessage, errorHandlingOptions, requestOwnerId),
            raw: response,
          }
        } else if (!response.ok) {
          return {
            ...handlePayloadFailure(response.status, data, context, disableMessage, errorHandlingOptions, requestOwnerId),
            raw: response,
          }
        } else if (data) {
          setLastRequestFailureStatus(undefined)
          setLastRequestFailureDetails(undefined)
          // Successful response from the server
          return { success: true, data, status: response.status, raw: response }
        } else if (data === null || data === undefined) {
          setLastRequestFailureStatus(undefined)
          setLastRequestFailureDetails(undefined)
          // in this case no content is expected
          return { success: true, status: response.status, raw: response }
        } else {
          // Unexpected response format
          throw new Error('Unexpected response format')
        }
      })
      .catch(error => handleRequestError(error, disableMessage, errorHandlingOptions, requestOwnerId))
  }

  function deleteRequest (
    path: string,
    headers: Headers,
    context: string,
    disableMessage: boolean,
    errorHandlingOptions: RequestErrorHandlingOptions = defaultErrorOptions,
  ): any {
    const requestOwnerId = getRequestOwnerId()
    return fetchWithAuthentication(path, { method: 'DELETE', headers, signal: errorHandlingOptions.signal })
      .then(async response => {
        const contentType = getResponseContentType(response)
        // Check if the Server responded with content
        if (
          contentType === 'application/json'
          && response.headers.get('Content-Length') !== '0'
        ) {
          return { response, data: await parseJsonIfPresent(response) } // Return the response as JSON
        } else if (response.ok) {
          return { response, data: undefined } // Return without content
        } else {
          return { response, data: undefined }
        }
      })
      .then(({ response, data }) => {
        // Check if the Server responded with an error
        const payloadStatus = extractErrorStatusFromPayload(data)
        if (payloadStatus !== undefined) {
          return {
            ...handlePayloadFailure(payloadStatus, data, context, disableMessage, errorHandlingOptions, requestOwnerId),
            raw: response,
          }
        } else if (!response.ok) {
          return {
            ...handlePayloadFailure(response.status, data, context, disableMessage, errorHandlingOptions, requestOwnerId),
            raw: response,
          }
        } else if (data) {
          setLastRequestFailureStatus(undefined)
          setLastRequestFailureDetails(undefined)
          // Successful response from the server
          return { success: true, data, status: response.status, raw: response }
        } else {
          setLastRequestFailureStatus(undefined)
          setLastRequestFailureDetails(undefined)
          // in this case no content is expected
          return { success: true, status: response.status, raw: response }
        }
      })
      .catch(error => handleRequestError(error, disableMessage, errorHandlingOptions, requestOwnerId))
  }

  // Convert header construction failures to rejections handled by each request's catch block.
  function fetchWithAuthentication (
    path: string,
    options: RequestInit,
    includeAuth = true,
    requestInfrastructure: InfrastructureConfig | null | undefined = infrastructureStore.getSelectedInfrastructure,
  ): Promise<Response> {
    try {
      if (!isTrustedRequestTarget(path, requestInfrastructure)) {
        throw new UntrustedEndpointError()
      }
      const target = new URL(path, window.location.origin)
      if (target.username || target.password) {
        throw new Error('Credentials in endpoint URLs are not supported. Use the infrastructure authentication settings.')
      }
      const headers = includeAuth
        ? addAuthorizationHeader(options.headers, requestInfrastructure)
        : options.headers
      // Browsers cannot expose a redirect target in manual mode. Reject it before
      // a second request can carry infrastructure credentials to another origin.
      return fetch(path, { ...options, headers, redirect: 'manual' }).then(response => {
        if (response.type === 'opaqueredirect') {
          throw new BlockedRedirectError()
        }
        return response
      }, error => {
        if (error instanceof TypeError) {
          throw new NetworkRequestError(error.message, { cause: error })
        }
        throw error
      })
    } catch (error) {
      return Promise.reject(error instanceof UntrustedEndpointError ? error : new RequestConfigurationError(error))
    }
  }

  function isTrustedRequestTarget (
    path: string,
    requestInfrastructure: InfrastructureConfig | null | undefined,
  ): boolean {
    let target: URL
    try {
      target = new URL(path, window.location.origin)
    } catch {
      return false
    }
    if (target.protocol !== 'http:' && target.protocol !== 'https:') {
      return false
    }
    if (target.origin === window.location.origin) {
      return true
    }

    if (!requestInfrastructure) {
      return false
    }

    for (const component of Object.values(requestInfrastructure.components ?? {})) {
      try {
        const componentUrl = new URL(component.url, window.location.origin)
        if (['http:', 'https:'].includes(componentUrl.protocol) && componentUrl.origin === target.origin) {
          return true
        }
      } catch {
        // An invalid component URL cannot grant trust.
      }
    }

    return requestInfrastructure.trustedOrigins
      ?.some(origin => parseTrustedOrigin(origin) === target.origin) ?? false
  }

  function addAuthorizationHeader (
    headers: HeadersInit | undefined,
    requestInfrastructure: InfrastructureConfig | null | undefined,
  ): Headers {
    const requestHeaders = new Headers(headers)

    if (requestInfrastructure) {
      // Use infrastructure-level authentication if configured
      const auth = requestInfrastructure.auth
      const authorizationPrefix = environmentStore.getAuthorizationPrefix
      if (auth && auth.securityType !== 'No Authentication') {
        if (auth.securityType === 'Bearer Token' && auth.bearerToken?.token) {
          requestHeaders.set('Authorization', authorizationPrefix + ' ' + auth.bearerToken.token)
          return requestHeaders
        } else if (auth.securityType === 'Basic Authentication' && auth.basicAuth) {
          requestHeaders.set(
            'Authorization',
            'Basic ' + btoa(auth.basicAuth.username + ':' + auth.basicAuth.password),
          )
          return requestHeaders
        } else if (auth.securityType === 'OAuth2' && requestInfrastructure.token?.accessToken) {
          requestHeaders.set('Authorization', authorizationPrefix + ' ' + requestInfrastructure.token.accessToken)
          return requestHeaders
        } else if (auth.securityType === 'Custom Header') {
          if (!isValidCustomHeader(auth.customHeader)) {
            throw new Error('Invalid custom header configuration. Check the header name and value in infrastructure settings.')
          }
          requestHeaders.set(auth.customHeader.name.trim(), auth.customHeader.value)
          return requestHeaders
        }
      }
    }

    return requestHeaders
  }

  function errorHandler (errorData: any, context: string): void {
    // console.log('Error: ', errorData, 'Context: ', context)
    const initialErrorMessage = 'Error ' + context + '!'
    const errorMessage = buildErrorDetailsFromPayload(errorData)
    setLastRequestFailureDetails(errorMessage)

    navigationStore.dispatchSnackbar({
      status: true,
      timeout: 60_000,
      color: 'error',
      btnColor: 'buttonText',
      baseError: initialErrorMessage,
      extendedError: errorMessage,
    })
  }

  function shouldAddAuthorizationHeader (path: string): boolean {
    const exemptionEnabled = environmentStore.getAuthorizationDescriptionEndpointExemption
    const urlPath = urlPathOf(path)
    if (
      exemptionEnabled
      && urlPath.endsWith('/description')
      && !urlPath.includes('/submodels/')
      && !urlPath.includes('/submodel-elements/')
    ) {
      return false
    }
    return true
  }

  return {
    getRequest,
    postRequest,
    putRequest,
    patchRequest,
    deleteRequest,
    consumeLastRequestFailureStatus,
    consumeLastRequestFailureDetails,
    errorHandler,
  }
}
