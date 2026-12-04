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
   * Stable name for this slot within its page, e.g. `"in-content-3"`. Must be unique on the page.
   *
   * With it, a banner that is unmounted and mounted again on the same page (a list that recycles or
   * drops off-screen rows, conditional rendering) stays the same slot: same `au_slot`, and
   * `hb_refresh_count` goes on counting instead of restarting at 0. Without it, every mount is a new
   * slot. `AudienzzBanner` passes its own `slotKey` here.
   *
   * Keep it fixed for the life of the view and use it as the React `key` as well: a list that recycles
   * cells (FlashList) would otherwise hand this native view to another slot.
   */
  slotKey?: string;
}

export interface RemoteConfigInterstitialProps
  extends Omit<AdEvents, 'onAdLoaded' | 'onAdFailedToLoad'> {
  adConfigId: string;
  /** Opt in to explicit preload/show commands. Keep stable for this component's lifetime. */
  manualControl?: boolean;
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
