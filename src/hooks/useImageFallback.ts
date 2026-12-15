import { useState } from "react";

/**
 * Whether an image URL failed to load, so the caller can show its fallback
 * instead of a broken-image icon. Resets when the URL changes.
 */
export function useImageFallback(src: string | null | undefined) {
  const [failed, setFailed] = useState<string | null>(null);
  return {
    hasImage: Boolean(src) && failed !== src,
    onError: () => setFailed(src ?? null),
  };
}
