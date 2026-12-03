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

/** Fallback prefetch distance used when `prefetchDistanceDp` is absent or null
 *  in the remote payload. Maps to `prefetchMarginDp` on Android and
 *  `prefetchMarginPoints` on iOS. Matches the default on Android, iOS, and Flutter. */
export const DEFAULT_PREFETCH_DISTANCE_DP = 200;

export interface AdConfig {
    adType: string;
    /** Eligible seconds between auto-refresh cycles; 0 disables periodic refresh.
     *  `undefined` when absent or null in the remote payload, which means no
     *  periodic refresh ({@link DEFAULT_REFRESH_TIME_SECONDS}). */
    refreshTimeSeconds?: number;
    /** Distance in logical pixels (dp/pt) before the view enters the viewport
     *  at which the Prebid demand fetch is started.
     *  `undefined` when absent or null in the remote payload.
     *  The native SDK applies {@link DEFAULT_PREFETCH_DISTANCE_DP} as a fallback.
     *
     *  Has no practical effect when the ad is inside a `FlatList` / `SectionList`
     *  cell that is created just before it scrolls into view — use `isLazyLoad: false`
     *  on `OriginalBanner` in those cases instead. */
    prefetchDistanceDp?: number;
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
