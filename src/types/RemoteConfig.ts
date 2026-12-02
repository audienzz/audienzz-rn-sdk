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

/** One color for light mode and one for dark mode, as hex (`#RGB`, `#RRGGBB`, `#RRGGBBAA`). */
export interface AnchorBannerColor {
  light?: string;
  /** Missing: the light color is used in dark mode too. */
  dark?: string;
}

/** Colors of the anchor. Each one missing falls back to backend `anchorConfig.colors`, then the SDK default. */
export interface AnchorBannerColors {
  /** The bar behind the ad, down (up) to the screen edge. */
  background?: AnchorBannerColor;
  /** The line between the content and the bar. */
  hairline?: AnchorBannerColor;
  /** The collapse / close tab. */
  tab?: AnchorBannerColor;
  /** The chevron or × on the tab. */
  icon?: AnchorBannerColor;
}

export interface AnchorBannerProps extends AdEvents {
  /** Ad config id; use an `ANCHORED` config for the large anchored size. */
  adConfigId: string;
  /**
   * Edge the anchor docks to. Omitted: backend `anchorConfig.position`, else `bottom`. A value set
   * here always wins over the backend's (same for every prop below).
   */
  position?: 'bottom' | 'top';
  /**
   * The tab on the anchor: `collapse` (chevron; the ad hides, the tab stays), `close` (×; gone for
   * the rest of the app session) or `none`. Omitted: backend `anchorConfig.control`, else `collapse`.
   */
  controlStyle?: 'none' | 'collapse' | 'close';
  /**
   * Ask Google for a collapsible banner (Google demand only). Google then draws its own collapse
   * button, so the `collapse` tab is not shown. Omitted: backend `anchorConfig.collapsible`, else off.
   */
  collapsible?: boolean;
  colors?: AnchorBannerColors;
  /** The page this anchor belongs to; omitted, the page current when it mounted. */
  pageKey?: string;
  /** The ad was resized to another creative size. */
  onAdSizeChanged?(size: { width: number; height: number }): void;
  /** The reader collapsed (`true`) or expanded (`false`) the anchor. */
  onCollapseChanged?(collapsed: boolean): void;
  /** The reader closed the anchor (`controlStyle="close"`). */
  onClose?(): void;
}
