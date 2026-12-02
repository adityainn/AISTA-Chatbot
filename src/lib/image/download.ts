import type { ImagePart } from "@/types/ai";

export function extensionFromMimeType(
  mimeType?: ImagePart["mimeType"]
): "png" | "jpg" | "webp" {
  switch (mimeType) {
    case "image/jpeg":
      return "jpg";
    case "image/webp":
      return "webp";
    case "image/png":
    default:
      return "png";
  }
}

export function buildSanitizedImageFilename(
  prompt: string,
  mimeType?: ImagePart["mimeType"],
  id?: string
): string {
  const slug = prompt
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);

  const suffix = id
    ? id.replace(/[^a-zA-Z0-9]/g, "").slice(-6).toLowerCase()
    : "";
  const base = slug || "aista-image";
  const ext = extensionFromMimeType(mimeType);
  return suffix ? `aista-${base}-${suffix}.${ext}` : `aista-${base}.${ext}`;
}

export function triggerImageDownload(url: string, filename: string): void {
  if (typeof document === "undefined") {
    return;
  }

  const clickAnchor = (href: string) => {
    const anchor = document.createElement("a");
    anchor.href = href;
    anchor.download = filename;
    anchor.rel = "noopener noreferrer";
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  };

  // Cross-origin Supabase signed URLs ignore HTML5 download attribute unless fetched as Blob.
  if (
    url.startsWith("http") &&
    typeof window !== "undefined" &&
    !url.startsWith(window.location.origin)
  ) {
    void fetch(url)
      .then((res) => (res.ok ? res.blob() : Promise.reject(new Error("fetch"))))
      .then((blob) => {
        const objectUrl = URL.createObjectURL(blob);
        clickAnchor(objectUrl);
        window.setTimeout(() => URL.revokeObjectURL(objectUrl), 5_000);
      })
      .catch(() => {
        clickAnchor(url);
      });
    return;
  }

  clickAnchor(url);
}
