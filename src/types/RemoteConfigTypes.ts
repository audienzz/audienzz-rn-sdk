export enum WidthStrategy {
    FULL_WIDTH = 'FULL_WIDTH',
    CUSTOM = 'CUSTOM',
}

export interface AdaptiveBannerConfig {
    enabled: boolean;
    type?: string;
    widthStrategy?: WidthStrategy;
    customWidth?: number;
    maxHeight?: number;
    orientationHandling?: string;
    includeReservationSizes?: boolean;
}

export interface GamConfig {
    adUnitPath: string;
    adSizes: string[];
    adaptiveBannerConfig?: AdaptiveBannerConfig;
}

export interface PrebidConfig {
    placementId: string;
    adSizes: string[];
}


/** Refresh interval used when `refreshTimeSeconds` is absent or null in the
 *  remote payload: `0`, i.e. no periodic refresh. Matches Android, iOS, and Flutter. */
export const DEFAULT_REFRESH_TIME_SECONDS = 0;

/** Prefetch distance used when `prefetchDistanceDp` is absent or null in the
 *  remote payload: `0`, i.e. no prefetch — the auction starts when the slot
 *  reaches the viewport. Matches Android and iOS (earlier releases used a
 *  hidden 200). Flutter still falls back to 200. */
export const DEFAULT_PREFETCH_DISTANCE_DP = 0;

export interface AdConfig {
    adType: string;
    /** Eligible seconds between auto-refresh cycles; 0 disables periodic refresh.
     *  `undefined` when absent or null in the remote payload, which means no
     *  periodic refresh ({@link DEFAULT_REFRESH_TIME_SECONDS}). */
    refreshTimeSeconds?: number;
    /** Distance in logical pixels (dp/pt) before the view enters the viewport
     *  at which the Prebid demand fetch is started.
     *  `undefined` when absent or null in the remote payload, which means no
     *  prefetch ({@link DEFAULT_PREFETCH_DISTANCE_DP}).
     *
     *  Has no practical effect when the ad is inside a `FlatList` / `SectionList`
     *  cell that is created just before it scrolls into view — use `isLazyLoad: false`
     *  on `OriginalBanner` in those cases instead. */
    prefetchDistanceDp?: number;
    /** Distance in logical pixels (dp/pt) from the visible area beyond which the
     *  SDK clears a slot: it releases the slot's ad and builds an unloaded one in
     *  the same place, keeping the slot's height. The next auction (when the slot
     *  comes back within the prefetch distance) counts as a refresh of the same
     *  slot — same `au_slot`, `hb_refresh_count` + 1. Measured on both axes.
     *  `undefined` when absent or null: slots are never cleared. Larger than
     *  `prefetchDistanceDp`. */
    clearDistanceDp?: number;
    /** Minimum age in seconds of a slot's ad for it to be refreshed when the slot
     *  comes back within {@link refreshOnReturnDistanceDp}. The first approach
     *  after an ad loads is not a return. `undefined` when absent or null: no
     *  refresh on return. */
    refreshOnReturnMinSeconds?: number;
    /** Distance in logical pixels (dp/pt) from the visible area that counts as
     *  "back" for {@link refreshOnReturnMinSeconds}. `0` means back in view: the
     *  slot must stay refresh-eligible for 1 s first, so a slot scrolled past
     *  costs no request. */
    refreshOnReturnDistanceDp?: number;
    /** Reserved height (pt/dp) for `AudienzzStickyAdWrapper`.
     *  `undefined` falls back to the SDK default (600). */
    stickyMaxHeight?: number;
    /** Y offset (pt/dp) from the scroll viewport top where the sticky ad pins.
     *  `undefined` falls back to 0 (or the scroll view's safe-area inset on iOS). */
    stickyTopOffset?: number;
}

export interface RemoteAdConfiguration {
    id: string;
    config: AdConfig;
    gamConfig: GamConfig;
    prebidConfig: PrebidConfig;
    /** Key-values for this placement, sent with every auction (proposed backend field). */
    targeting?: Record<string, string | string[]>;
}

export interface PrebidServer {
    url: string;
    accountId: string;
    statusUrl: string;
}

export interface Schain {
    sellerId: string;
    advertisingSystemDomain: string;
}

export interface OrtbConfig {
    schain?: Schain;
    publisherName?: string;
    domain?: string;
}

export interface AppOrtbConfig {
    bundleId?: string;
    sourceApp?: string;
    storeUrl?: string;
}

export interface IosConfig {
    ortb?: AppOrtbConfig;
}

export interface RemotePublisherConfiguration {
    id: number;
    prebidServer: PrebidServer;
    ortb?: OrtbConfig;
    ios?: IosConfig;
}

/**
 * `onAdFailedToLoad` code of a remote-config banner whose ad config's size mapping or fit filter
 * leaves no GAM size for the slot: nothing is requested, and `RemoteConfigBanner` drops the size of
 * an ad it showed before. Collapse the slot. Same code in the native SDKs and Flutter.
 */
export const NO_FITTING_SIZE_ERROR_CODE = 1001;
