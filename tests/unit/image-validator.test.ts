// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  decodeAndValidateBase64Image,
  detectImageMimeType,
  extractImageDimensions,
  MAX_IMAGE_RESPONSE_BYTES,
  validateImageBytes,
} from "@/lib/ai/providers/image/image-validator";

function makeValidPngBytes(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(32);
  // PNG signature: 89 50 4E 47 0D 0A 1A 0A
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  // IHDR length = 13
  bytes.set([0x00, 0x00, 0x00, 0x0d], 8);
  // "IHDR"
  bytes.set([0x49, 0x48, 0x44, 0x52], 12);
  // Width BE at 16..19
  bytes[16] = (width >>> 24) & 0xff;
  bytes[17] = (width >>> 16) & 0xff;
  bytes[18] = (width >>> 8) & 0xff;
  bytes[19] = width & 0xff;
  // Height BE at 20..23
  bytes[20] = (height >>> 24) & 0xff;
  bytes[21] = (height >>> 16) & 0xff;
  bytes[22] = (height >>> 8) & 0xff;
  bytes[23] = height & 0xff;
  return bytes;
}

function makeValidJpegBytes(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(16);
  // SOI FF D8 + SOF0 FF C0
  bytes[0] = 0xff;
  bytes[1] = 0xd8;
  bytes[2] = 0xff;
  bytes[3] = 0xc0;
  bytes[4] = 0x00;
  bytes[5] = 0x0b;
  bytes[6] = 0x08;
  bytes[7] = (height >>> 8) & 0xff;
  bytes[8] = height & 0xff;
  bytes[9] = (width >>> 8) & 0xff;
  bytes[10] = width & 0xff;
  return bytes;
}

function makeValidWebpVp8xBytes(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(32);
  // "RIFF"
  bytes.set([0x52, 0x49, 0x46, 0x46], 0);
  // "WEBP"
  bytes.set([0x57, 0x45, 0x42, 0x50], 8);
  // "VP8X"
  bytes.set([0x56, 0x50, 0x38, 0x58], 12);
  const wMinus1 = width - 1;
  const hMinus1 = height - 1;
  bytes[24] = wMinus1 & 0xff;
  bytes[25] = (wMinus1 >>> 8) & 0xff;
  bytes[26] = (wMinus1 >>> 16) & 0xff;
  bytes[27] = hMinus1 & 0xff;
  bytes[28] = (hMinus1 >>> 8) & 0xff;
  bytes[29] = (hMinus1 >>> 16) & 0xff;
  return bytes;
}

describe("image-validator", () => {
  it("detects PNG, JPEG, and WebP signatures and extracts accurate dimensions", () => {
    const png = makeValidPngBytes(1024, 1024);
    expect(detectImageMimeType(png)).toBe("image/png");
    expect(extractImageDimensions(png, "image/png")).toEqual({
      width: 1024,
      height: 1024,
    });

    const jpeg = makeValidJpegBytes(1280, 720);
    expect(detectImageMimeType(jpeg)).toBe("image/jpeg");
    expect(extractImageDimensions(jpeg, "image/jpeg")).toEqual({
      width: 1280,
      height: 720,
    });

    const webp = makeValidWebpVp8xBytes(720, 1280);
    expect(detectImageMimeType(webp)).toBe("image/webp");
    expect(extractImageDimensions(webp, "image/webp")).toEqual({
      width: 720,
      height: 1280,
    });
  });

  it("decodes base64 and strips data URI prefixes cleanly", () => {
    const png = makeValidPngBytes(1024, 1024);
    const b64 = Buffer.from(png).toString("base64");
    const result = decodeAndValidateBase64Image({
      base64Input: `data:image/png;base64,${b64}`,
      fallbackWidth: 512,
      fallbackHeight: 512,
    });

    expect(result.mimeType).toBe("image/png");
    expect(result.width).toBe(1024);
    expect(result.height).toBe(1024);
    expect(result.base64Data).toBe(b64);
  });

  it("rejects empty, corrupt, non-image HTML/text, and oversized payloads", () => {
    expect(() =>
      decodeAndValidateBase64Image({
        base64Input: "   ",
        fallbackWidth: 512,
        fallbackHeight: 512,
      })
    ).toThrow(/empty image payload/i);

    const htmlFake = Buffer.from("<html>error page</html>", "utf8");
    expect(() =>
      validateImageBytes({
        bytes: new Uint8Array(htmlFake),
        fallbackWidth: 512,
        fallbackHeight: 512,
      })
    ).toThrow(/binary image signature validation/i);

    const oversized = new Uint8Array(MAX_IMAGE_RESPONSE_BYTES + 10);
    oversized.set(makeValidPngBytes(1024, 1024), 0);
    expect(() =>
      validateImageBytes({
        bytes: oversized,
        fallbackWidth: 1024,
        fallbackHeight: 1024,
      })
    ).toThrow(/15 MB/i);
  });
});
