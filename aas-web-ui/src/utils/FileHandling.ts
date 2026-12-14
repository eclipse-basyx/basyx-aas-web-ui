// SPDX-FileCopyrightText: 2026 the Eclipse BaSyx Authors
//
// SPDX-License-Identifier: MIT

function mediaTypeEssence (contentType: string): string {
  return contentType.split(';', 1)[0].trim().toLowerCase()
}

export function isPdfContentType (contentType: unknown): boolean {
  return typeof contentType === 'string' && mediaTypeEssence(contentType) === 'application/pdf'
}

export function isSvgContentType (contentType: unknown): boolean {
  return typeof contentType === 'string' && mediaTypeEssence(contentType) === 'image/svg+xml'
}

/** Returns the media type of a PNG, JPEG, GIF or WebP image from its first 12 bytes, or undefined for anything else. */
export function rasterImageType (bytes: Uint8Array): string | undefined {
  const ascii = (start: number, end: number) => String.fromCodePoint(...bytes.subarray(start, end))
  if (bytes[0] === 0x89 && ascii(1, 8) === 'PNG\r\n\u001A\n') {
    return 'image/png'
  }
  if (bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF) {
    return 'image/jpeg'
  }
  if (ascii(0, 6) === 'GIF87a' || ascii(0, 6) === 'GIF89a') {
    return 'image/gif'
  }
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') {
    return 'image/webp'
  }
}

/** Returns the media type of a Blob that holds a PNG, JPEG, GIF or WebP image, or undefined for anything else. */
export async function rasterImageBlobType (blob: Blob): Promise<string | undefined> {
  return rasterImageType(new Uint8Array(await blob.slice(0, 12).arrayBuffer()))
}

/**
 * Returns the SVG bytes as a data URL. Unlike an object URL, a data URL has an opaque origin,
 * so script in the SVG cannot reach the Web UI even if the image is opened as a document.
 */
export function svgDataUrl (bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x80_00) {
    binary += String.fromCodePoint(...bytes.subarray(i, i + 0x80_00))
  }
  return `data:image/svg+xml;base64,${btoa(binary)}`
}

/** Returns the essence of a single, well-formed video media type, or undefined for anything else (lists, parameters only, other types). */
export function videoContentType (contentType: string): string | undefined {
  const essence = mediaTypeEssence(contentType)
  return /^video\/[\w.+-]+$/.test(essence) ? essence : undefined
}

export function mimeToExtension (mimeType: string): string {
  const mimeTypeToExtension: { [key: string]: string } = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/gif': 'gif',
    'image/bmp': 'bmp',
    'image/webp': 'webp',
    'video/mp4': 'mp4',
    'video/webm': 'webm',
    'video/ogg': 'ogv',
    'video/quicktime': 'mov',
    'application/pdf': 'pdf',
    'application/msword': 'doc',
    'text/plain': 'txt',
    'text/csv': 'csv',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  }

  return mimeTypeToExtension[mimeType] || 'bin' // Default to 'bin' if MIME type is not found
}

export function checkContentType (contentType: string): string {
  return contentType.split('/', 1)[0]
}

export function convertFileNameToIdentifier (fileName: string): string {
  const id = fileName.split('.').slice(0, -1).join('.')
  return id
    .normalize('NFD')
    .replace(/[\u0300-\u036F]/g, '')
    .replace(/[^a-z0-9]/gi, '_')
}

export function createThumbnail (blob: Blob, maxDimension: number, callback: (thumbnailUrl: string) => void): void {
  const img = new Image()
  img.addEventListener('load', () => {
    const canvas = document.createElement('canvas')
    let width = img.width
    let height = img.height

    if (width > height) {
      if (width > maxDimension) {
        height *= maxDimension / width
        width = maxDimension
      }
    } else {
      if (height > maxDimension) {
        width *= maxDimension / height
        height = maxDimension
      }
    }

    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (ctx) {
      ctx.drawImage(img, 0, 0, width, height)

      canvas.toBlob(thumbnailBlob => {
        if (thumbnailBlob) {
          const thumbnailUrl = URL.createObjectURL(thumbnailBlob)
          callback(thumbnailUrl)
        }
      }, blob.type)
    }
  })
  img.src = URL.createObjectURL(blob)
}
