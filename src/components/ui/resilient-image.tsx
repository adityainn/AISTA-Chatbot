"use client";

import * as React from "react";
import { supabaseCreationStorage } from "@/lib/storage/supabase-creations";

interface ResilientImageProps
  extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, "src"> {
  src: string;
  alt: string;
  creationId?: string;
}

/**
 * Renders generated artwork and automatically renews expired short-lived
 * Supabase Storage signed URLs once on image load failure.
 */
export function ResilientImage({
  src,
  alt,
  creationId,
  onError,
  ...props
}: ResilientImageProps) {
  const [override, setOverride] = React.useState<{
    original: string;
    fresh: string;
  } | null>(null);
  const retriedOriginalRef = React.useRef<string | null>(null);

  const activeSrc =
    override && override.original === src ? override.fresh : src;

  const handleError = (event: React.SyntheticEvent<HTMLImageElement, Event>) => {
    if (
      creationId &&
      retriedOriginalRef.current !== src &&
      activeSrc.startsWith("http")
    ) {
      retriedOriginalRef.current = src;
      void supabaseCreationStorage.renewSignedUrl(creationId).then((fresh) => {
        if (fresh) {
          setOverride({ original: src, fresh });
        }
      });
    }
    onError?.(event);
  };

  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img src={activeSrc} alt={alt} onError={handleError} {...props} />
  );
}
