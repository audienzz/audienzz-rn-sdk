import { useEffect, useState } from 'react';
import { Audienzz } from '../RNAudienzz';

export const DEFAULT_STICKY_MAX_HEIGHT = 600;
export const DEFAULT_STICKY_TOP_OFFSET = 0;

/**
 * Reserved height and sticky offset for a sticky wrapper: publisher prop → remote config
 * (`stickyMaxHeight` / `stickyTopOffset` of `adConfigId`) → SDK default. Shared by every sticky
 * wrapper so they read the backend the same way.
 */
export function useStickyConfig(
  adConfigId: string | undefined,
  maxHeight: number | undefined,
  stickyTopOffset: number | undefined
): { maxHeight: number; stickyTopOffset: number } {
  const [effectiveMaxHeight, setEffectiveMaxHeight] = useState(
    maxHeight ?? DEFAULT_STICKY_MAX_HEIGHT
  );
  const [effectiveStickyTopOffset, setEffectiveStickyTopOffset] = useState(
    stickyTopOffset ?? DEFAULT_STICKY_TOP_OFFSET
  );

  // Publisher props always win: remote values only fill props the publisher left undefined.
  useEffect(() => {
    if (!adConfigId) return;
    Audienzz.getStickyConfig(adConfigId)
      .then((config) => {
        if (maxHeight === undefined) {
          setEffectiveMaxHeight(config.maxHeight);
        }
        if (stickyTopOffset === undefined) {
          setEffectiveStickyTopOffset(config.stickyTopOffset);
        }
      })
      .catch(() => {
        // Remote config unavailable — keep current effective values (defaults or publisher overrides).
      });
    // adConfigId is intentionally the only dependency: we only re-fetch when it changes.
    // maxHeight / stickyTopOffset are read from the closure at the time the effect runs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adConfigId]);

  // Sync publisher prop changes into effective values immediately (publisher wins).
  useEffect(() => {
    if (maxHeight !== undefined) setEffectiveMaxHeight(maxHeight);
  }, [maxHeight]);

  useEffect(() => {
    if (stickyTopOffset !== undefined) setEffectiveStickyTopOffset(stickyTopOffset);
  }, [stickyTopOffset]);

  return { maxHeight: effectiveMaxHeight, stickyTopOffset: effectiveStickyTopOffset };
}
