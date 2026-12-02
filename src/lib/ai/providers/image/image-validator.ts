import { ProviderError } from "@/lib/ai/errors";

/**
 * Strict binary signature and image dimension validator for generated assets.
 * Rejects invalid, empty, oversized, or non-image payloads.
 */

export const MAX_IMAGE_RESPONSE_BYTES = 15 * 1024 * 1024; // 15 MB

export type SupportedImageMimeType = "image/png" | "image/jpeg" | "image/webp";

export interface ValidatedImagePayload {
  mimeType: SupportedImageMimeType;
  bytes: Uint8Array;
  base64Data: string;
  width: number;
  height: number;
}

export function detectImageMimeType(
  bytes: Uint8Array
): SupportedImageMimeType | null {
  if (bytes.length < 12) {
    return null;
  }

  // PNG magic: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  // JPEG magic: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }

  // WEBP magic: "RIFF" .... "WEBP"
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }

  return null;
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] ?? 0) << 24) |
    ((bytes[offset + 1] ?? 0) << 16) |
    ((bytes[offset + 2] ?? 0) << 8) |
    (bytes[offset + 3] ?? 0)
  ) >>> 0;
}

function readUint16BE(bytes: Uint8Array, offset: number): number {
  return (((bytes[offset] ?? 0) << 8) | (bytes[offset + 1] ?? 0)) >>> 0;
}

function readUint24LE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] ?? 0) |
      ((bytes[offset + 1] ?? 0) << 8) |
      ((bytes[offset + 2] ?? 0) << 16)) >>>
    0
  );
}

function parsePngDimensions(
  bytes: Uint8Array
): { width: number; height: number } | null {
  if (bytes.length < 24) {
    return null;
  }
  const width = readUint32BE(bytes, 16);
  const height = readUint32BE(bytes, 20);
  return width > 0 && height > 0 ? { width, height } : null;
}

function parseJpegDimensions(
  bytes: Uint8Array
): { width: number; height: number } | null {
  let offset = 2;
  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = bytes[offset + 1] ?? 0;
    // Skip padding FF bytes or standalone markers (RST, SOI, EOI)
    if (marker === 0xff || marker === 0x00 || (marker >= 0xd0 && marker <= 0xd9)) {
      offset += 2;
      continue;
    }

    // SOF0 (0xC0), SOF1 (0xC1), SOF2 (0xC2) hold frame height/width
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      const height = readUint16BE(bytes, offset + 5);
      const width = readUint16BE(bytes, offset + 7);
      return width > 0 && height > 0 ? { width, height } : null;
    }

    const segmentLen = readUint16BE(bytes, offset + 2);
    if (segmentLen < 2) {
      break;
    }
    offset += 2 + segmentLen;
  }
  return null;
}

function parseWebpDimensions(
  bytes: Uint8Array
): { width: number; height: number } | null {
  if (bytes.length < 30) {
    return null;
  }
  const chunkTag = String.fromCharCode(
    bytes[12] ?? 0,
    bytes[13] ?? 0,
    bytes[14] ?? 0,
    bytes[15] ?? 0
  );

  if (chunkTag === "VP8X") {
    const width = readUint24LE(bytes, 24) + 1;
    const height = readUint24LE(bytes, 27) + 1;
    return width > 0 && height > 0 ? { width, height } : null;
  }

  if (chunkTag === "VP8 " && bytes.length >= 30) {
    const width = (((bytes[26] ?? 0) | ((bytes[27] ?? 0) << 8)) & 0x3fff) >>> 0;
    const height = (((bytes[28] ?? 0) | ((bytes[29] ?? 0) << 8)) & 0x3fff) >>> 0;
    return width > 0 && height > 0 ? { width, height } : null;
  }

  return null;
}

export function extractImageDimensions(
  bytes: Uint8Array,
  mimeType: SupportedImageMimeType
): { width: number; height: number } | null {
  switch (mimeType) {
    case "image/png":
      return parsePngDimensions(bytes);
    case "image/jpeg":
      return parseJpegDimensions(bytes);
    case "image/webp":
      return parseWebpDimensions(bytes);
  }
}

export function decodeAndValidateBase64Image(options: {
  base64Input: string;
  fallbackWidth: number;
  fallbackHeight: number;
  providerId?: string;
}): ValidatedImagePayload {
  const cleaned = options.base64Input
    .replace(/^data:image\/[a-zA-Z+]+;base64,/, "")
    .trim();

  if (!cleaned) {
    throw new ProviderError({
      code: "PROVIDER_UNAVAILABLE",
      providerId: options.providerId,
      message: "The image provider returned an empty image payload.",
      retryable: true,
    });
  }

  const buffer = Buffer.from(cleaned, "base64");
  const bytes = new Uint8Array(buffer);

  return validateImageBytes({
    bytes,
    fallbackWidth: options.fallbackWidth,
    fallbackHeight: options.fallbackHeight,
    providerId: options.providerId,
  });
}

export function validateImageBytes(options: {
  bytes: Uint8Array;
  fallbackWidth: number;
  fallbackHeight: number;
  providerId?: string;
}): ValidatedImagePayload {
  if (options.bytes.length === 0) {
    throw new ProviderError({
      code: "PROVIDER_UNAVAILABLE",
      providerId: options.providerId,
      message: "The image provider returned zero image bytes.",
      retryable: true,
    });
  }

  if (options.bytes.length > MAX_IMAGE_RESPONSE_BYTES) {
    throw new ProviderError({
      code: "PROVIDER_UNAVAILABLE",
      providerId: options.providerId,
      message: "The returned image exceeded AISTA's 15 MB safety size limit.",
      retryable: false,
    });
  }

  const mimeType = detectImageMimeType(options.bytes);
  if (!mimeType) {
    throw new ProviderError({
      code: "PROVIDER_UNAVAILABLE",
      providerId: options.providerId,
      message:
        "The provider response failed binary image signature validation.",
      retryable: true,
    });
  }

  const parsedDims = extractImageDimensions(options.bytes, mimeType);
  const width = parsedDims?.width ?? options.fallbackWidth;
  const height = parsedDims?.height ?? options.fallbackHeight;

  return {
    mimeType,
    bytes: options.bytes,
    base64Data: Buffer.from(options.bytes).toString("base64"),
    width,
    height,
  };
}
