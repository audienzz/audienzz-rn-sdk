import type { AdError } from './Types';
import type { AdEvents } from './AdEvents';
import type { StyleProp, ViewStyle } from 'react-native';

export interface RemoteConfigBannerProps extends AdEvents {
  adConfigId: string;
  style?: StyleProp<ViewStyle>;
  // Lazy loading and the prefetch margin are deliberately not props: they come from the ad
  // config's `lazyLoad` and `prefetchDistanceDp` alone, so a placement behaves the same in every
  // app and on every platform.
  /**
   * The page this banner belongs to, when the caller knows it better than the SDK does.
   *
   * Omitted, the banner captures whichever page was current when it was constructed. That is wrong
   * for a banner added to a retained-but-unfocused screen: the current page is the foreground one,
   * so the banner would be created as if it lived there. `AudienzzBanner` always supplies this from
   * its own `AudienzzPage`.
   */
  pageKey?: string;
  /**
   * Key-values for this ad only, e.g. `{ position: 'wideboard_3' }`, sent with every auction to GAM
   * and Prebid next to the global `Targeting` ones. Each value is a string or a list of strings.
   * Replaces the keys set by this prop before; the ad config's own `targeting` stays, and a key set
   * here wins over the same key from the ad config. Takes effect from the ad's next auction.
   */
  slotTargeting?: SlotTargeting;
}

export interface RemoteConfigInterstitialProps
  extends Omit<AdEvents, 'onAdLoaded' | 'onAdFailedToLoad'> {
  adConfigId: string;
  /** Opt in to explicit preload/show commands. Keep stable for this component's lifetime. */
  manualControl?: boolean;
  /**
   * Key-values for this ad only, e.g. `{ position: 'wideboard_3' }`, sent with every auction to GAM
   * and Prebid next to the global `Targeting` ones. Each value is a string or a list of strings.
   * Replaces the keys set by this prop before; the ad config's own `targeting` stays, and a key set
   * here wins over the same key from the ad config. Takes effect from the ad's next auction.
   */
  slotTargeting?: SlotTargeting;
  onAdLoaded?(): void;
  onAdFailedToLoad?(error: AdError & { domain?: string }): void;
  onAdFailedToShow?(error: AdError & { domain?: string }): void;
  /**
   * Native interstitial lifecycle, correlated by `loadId`.
   *
   * `event` is one of loadRequested, loaded, loadFailed, showAttempted, presented, showFailed,
   * impression, dismissed, opportunitySkipped, disposeDeferred, disposed, or
   * `discardedWithoutImpression`.
   *
   * `discardedWithoutImpression` fires at most once per load, when inventory that loaded
   * successfully is released before it records an impression. `reason` then distinguishes
   * `expired`, `disposed`, `replaced`, `presentationFailed` and `dismissedWithoutImpression`.
   * It never fires for a load that failed, or for inventory that was shown and counted.
   *
   * It is a diagnostic, not a billing record: it does not replace Ad Manager's responses-served or
   * AdX render-rate reporting, which are measured server-side across demand sources the SDK cannot
   * see. A process killed while inventory is held emits nothing, so these counts are a lower bound.
   */
  onLifecycleEvent?(event: {
    event: string;
    reason?: string | null;
    loadId?: string | null;
    configId?: string | null;
    timestampMillis?: number | null;
    loadAgeMillis?: number | null;
    responseId?: string | null;
    /**
     * Native's own readiness at the moment this event fired — the value behind
     * `RemoteConfigInterstitialHandle.isReady()`.
     */
    ready?: boolean;
  }): void;
}

/** Per-ad key-values: each key to one value or several. */
export type SlotTargeting = Record<string, string | string[]>;

/**
 * The shape the native views take: every value a list, blank keys and values dropped, and no prop
 * at all treated as "no keys" so removing the prop clears what it set.
 */
export function normalizeSlotTargeting(
  targeting: SlotTargeting | undefined | null
): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  if (!targeting) return result;
  for (const [key, value] of Object.entries(targeting)) {
    if (!key.trim()) continue;
    const values = (Array.isArray(value) ? value : [value])
      .filter((v): v is string => typeof v === 'string')
      .map((v) => v.trim())
      .filter((v) => v.length > 0);
    if (values.length > 0) result[key.trim()] = values;
  }
  return result;
}
