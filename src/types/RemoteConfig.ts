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
   * Replaces the keys set by this prop before; the ad config's own `targeting` stays and adds up
   * with it: a key set in both sends the values of both. Takes effect from the ad's next auction.
   */
  slotTargeting?: SlotTargeting;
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
  /**
   * Key-values for this ad only, e.g. `{ position: 'wideboard_3' }`, sent with every auction to GAM
   * and Prebid next to the global `Targeting` ones. Each value is a string or a list of strings.
   * Replaces the keys set by this prop before; the ad config's own `targeting` stays and adds up
   * with it: a key set in both sends the values of both. Takes effect from the ad's next auction.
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
  /**
   * Frequency cap for `collapsible`: at most this many expanded collapsible ads per ad config and
   * app session; after that the anchor loads as a normal anchor (with the `collapse` tab, if set).
   * `0` = no cap. Omitted: backend `anchorConfig.collapsibleMaxPerSession`, else no cap.
   * Counted in memory only; the count starts over with the next app launch.
   */
  collapsibleMaxPerSession?: number;
  /**
   * Minimum seconds between two expanded collapsible ads of this ad config; until then the anchor
   * loads as a normal anchor. `0` = no minimum. Omitted: backend
   * `anchorConfig.collapsibleMinIntervalSeconds`, else none.
   */
  collapsibleMinIntervalSeconds?: number;
  /**
   * How long a close (`controlStyle` `close`) keeps the anchor away: `session` (rest of the app
   * session), `page` (until the next page / re-mount) or a time like `30m`, `24h`, `7d` (kept across
   * app restarts). Omitted: backend `anchorConfig.closeDuration`, else `session`.
   */
  closeDuration?: 'session' | 'page' | string;
  /**
   * Show the anchor only after the user scrolled this many points/dp. Omitted: backend
   * `anchorConfig.showAfterScrollPoints`, else at once.
   */
  showAfterScrollPoints?: number;
  /** Show the anchor only after this many seconds. Omitted: backend `anchorConfig.showAfterSeconds`, else at once. */
  showAfterSeconds?: number;
  colors?: AnchorBannerColors;
  /**
   * Inline mode: the anchor is a normal view at the place you render it (e.g. above a custom tab
   * bar) and takes space in your layout instead of docking to the screen edge. Full width; its
   * height is 0 until the first ad and then the ad's plus the tab's. Default `false` (docked).
   */
  inline?: boolean;
  /** The page this anchor belongs to; omitted, the page current when it mounted. */
  pageKey?: string;
  /**
   * Key-values for this anchor only, e.g. `{ position: 'anchor_bottom' }`, as on
   * `RemoteConfigBanner`. The ad config's own `targeting` stays and adds up with it: a key set in
   * both sends the values of both.
   * A change applies from the anchor's next auction; the anchor is not docked again.
   */
  slotTargeting?: SlotTargeting;
  /** The ad was resized to another creative size. */
  onAdSizeChanged?(size: { width: number; height: number }): void;
  /** The reader collapsed (`true`) or expanded (`false`) the anchor. */
  onCollapseChanged?(collapsed: boolean): void;
  /** The reader closed the anchor (`controlStyle="close"`). */
  onClose?(): void;
  /** Inline mode: the anchor's height in points/dp whenever it changes (0 while empty). */
  onInlineHeightChanged?(height: number): void;
}
