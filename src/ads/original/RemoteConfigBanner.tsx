/*
 Copyright 2025 Audienzz AG
 
 Licensed under the Apache License, Version 2.0 (the "License");
 you may not use this file except in compliance with the License.
 You may obtain a copy of the License at
 
 http://www.apache.org/licenses/LICENSE-2.0
 
 Unless required by applicable law or agreed to in writing, software
 distributed under the License is distributed on an "AS IS" BASIS,
 WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 See the License for the specific language governing permissions and
 limitations under the License.
 
 */

import React, { Component } from 'react';
import {
    requireNativeComponent,
    UIManager,
    findNodeHandle,
    View,
    Platform,
    StyleSheet,
    StyleSheet as RNStyleSheet,
} from 'react-native';
import type { ViewStyle } from 'react-native';
import type { RemoteConfigBannerProps } from '../../types';
import { normalizeSlotTargeting } from '../../types/RemoteConfig';
import { NO_FITTING_SIZE_ERROR_CODE } from '../../types/RemoteConfigTypes';
import { getCurrentPage, pageKeyOf } from '../../pageRegistry';
import {
    AudienzzPageContext,
    type AudienzzPageContextValue,
} from '../../managed/AudienzzPage';

const COMPONENT_NAME = 'RNRemoteConfigBanner';

type NativeRemoteConfigBannerProps = RemoteConfigBannerProps & {
    adWidth?: number;
    adHeight?: number;
    onAdSizeChanged?: (event: any) => void;
    /** Route key this ad belongs to; see `pageRegistry`. */
    pageKey?: string | null;
};

const RNRemoteConfigBannerView =
    requireNativeComponent<NativeRemoteConfigBannerProps>(COMPONENT_NAME);

/**
 * RemoteConfigBanner component for displaying banner ads configured via backend API.
 * 
 * Publishers only need to provide an adConfigId - all GAM and Prebid configuration
 * is automatically fetched from the server.
 * 
 * @example
 * ```tsx
 * <RemoteConfigBanner
 *   adConfigId="118"
 *   style={{ width: '100%', height: 250 }}
 *   onAdLoaded={() => console.log('Banner loaded')}
 *   onAdFailedToLoad={(error) => console.log('Failed:', error)}
 * />
 * ```
 */
export class RemoteConfigBanner extends Component<
    RemoteConfigBannerProps,
    { width?: number; height?: number }
> {
    private nativeRef: any;

    static contextType = AudienzzPageContext;

    state = {
        width: undefined,
        height: undefined,
    };

    constructor(props: RemoteConfigBannerProps, context?: AudienzzPageContextValue | null) {
        super(props, context);
        // Inside an <AudienzzPage>, that page owns this slot. The module "current page" is the
        // wrong source there: the page reports itself in an effect, after its children were
        // constructed, so at this point it is still the PREVIOUS page, and native swept this
        // banner as soon as its own page was reported. Outside a page wrapper, the page the app
        // last reported, as before.
        this.page = context?.page ?? getCurrentPage();
    }

    /**
     * The page this banner belongs to. Travels to native as the `pageKey` prop so
     * the page coordinator can match this ad to its screen by value — host
     * identity can't, since every RN ad shares one host.
     */
    private readonly page: ReturnType<typeof getCurrentPage>;

    /**
     * Set once the enclosing page has been active. Before that the native view is not created:
     * a pre-mounted tab the reader has not opened must not buy an ad, and an ad created before
     * its page is reported is auctioned twice (once on creation, once when the report reloads
     * the page's banners). After that, native owns release and reload on page changes, so the
     * view stays mounted.
     */
    private wasPageActive = false;

    private get pageContext(): AudienzzPageContextValue | null {
        return (this.context as AudienzzPageContextValue | null | undefined) ?? null;
    }

    /** True when the enclosing AudienzzPage decides when this banner is created. */
    private get followsPageContext(): boolean {
        return this.props.pageKey == null && this.pageContext?.page != null;
    }

    /**
     * Reload this banner (fresh auction). Broadcast target for
     * Audienzz.pageImpression; the native command self-filters by visibility.
     */
    reload = () => {
        UIManager.dispatchViewManagerCommand(
            findNodeHandle(this.nativeRef),
            // @ts-ignore
            UIManager.getViewManagerConfig(COMPONENT_NAME).Commands.reload,
            []
        );
    };

    /**
     * Stops auto-refresh for this banner ad
     */
    stopAutoRefresh = () => {
        UIManager.dispatchViewManagerCommand(
            findNodeHandle(this.nativeRef),
            // @ts-ignore
            UIManager.getViewManagerConfig(COMPONENT_NAME).Commands.stopAutoRefresh,
            []
        );
    };

    /**
     * Resumes auto-refresh for this banner ad
     */
    /**
     * Report a cover the SDK cannot infer — a pointer-transparent veil, a painted overlay.
     * Current state, not an event: call it with `false` when the cover goes away. Independent of
     * `stopAutoRefresh`: clearing one does not clear the other.
     */
    setCovered = (covered: boolean) => {
        UIManager.dispatchViewManagerCommand(
            findNodeHandle(this.nativeRef),
            // @ts-ignore
            UIManager.getViewManagerConfig(COMPONENT_NAME).Commands.setCovered,
            [covered]
        );
    };

    resumeAutoRefresh = () => {
        UIManager.dispatchViewManagerCommand(
            findNodeHandle(this.nativeRef),
            // @ts-ignore
            UIManager.getViewManagerConfig(COMPONENT_NAME).Commands.resumeAutoRefresh,
            []
        );
    };

    _onAdSizeChanged = (event: any) => {
        const { width, height } = event.nativeEvent;
        if (width > 0 && height > 0 &&
            (width !== this.state.width || height !== this.state.height)) {
            this.setState({ width, height });
        }
    };

    _onAdFailedToLoad = (event: any) => {
        // The ad config's size mapping or fit filter left no size for this slot: native removed the
        // ad it showed and requests nothing, so drop its size and let the slot fall back to its style.
        const code = event?.nativeEvent?.code ?? event?.code;
        if (code === NO_FITTING_SIZE_ERROR_CODE &&
            (this.state.width !== undefined || this.state.height !== undefined)) {
            this.setState({ width: undefined, height: undefined });
        }
        if (this.props.onAdFailedToLoad) {
            this.props.onAdFailedToLoad(event);
        }
    };

    _onAdLoaded = (event: any) => {
        // iOS reports every size through onAdSizeChanged, the shown one: GAM's size at load can be
        // the one native holds back while it finds the Prebid creative's, and sizing to it here
        // made the slot bounce (250 -> 600 -> 250). Android reports only a later resize there.
        if (Platform.OS === 'android') {
            this._onAdSizeChanged(event);
        }
        if (this.props.onAdLoaded) {
            this.props.onAdLoaded(event.nativeEvent);
        }
    };

    render() {
        const { style, onAdLoaded, onAdFailedToLoad, ...otherProps } = this.props;
        const flattenedStyle = RNStyleSheet.flatten(style) as ViewStyle | undefined;
        const adWidth = typeof flattenedStyle?.width === 'number' ? flattenedStyle.width : undefined;
        const adHeight = typeof flattenedStyle?.height === 'number' ? flattenedStyle.height : undefined;
        // Numeric dimensions reserve the first load; subsequent creative sizes can differ.
        // Keep percentage/full-width hosts intact so native can center a narrower creative.
        const dynamicStyle = this.state.height
            ? { height: this.state.height, ...(adWidth && this.state.width ? { width: this.state.width } : {}) }
            : {};
        const nativeStyle = adHeight || this.state.height
            ? styles.fixedNativeComponent
            : styles.adaptiveNativeComponent;

        if (this.followsPageContext && !this.wasPageActive) {
            if (!this.pageContext!.isActive) {
                // Keep the slot's box so the layout doesn't jump when the page activates.
                return (
                    <View style={[style, dynamicStyle]}>
                        <View style={nativeStyle} />
                    </View>
                );
            }
            this.wasPageActive = true;
        }

        return (
            <View style={[style, dynamicStyle]}>
                <RNRemoteConfigBannerView
                    pageKey={this.props.pageKey ?? pageKeyOf(this.page) ?? undefined}
                    {...otherProps}
                    slotTargeting={normalizeSlotTargeting(this.props.slotTargeting)}
                    adWidth={adWidth}
                    adHeight={adHeight}
                    style={nativeStyle}
                    onAdLoaded={this._onAdLoaded}
                    onAdSizeChanged={this._onAdSizeChanged}
                    onAdFailedToLoad={this._onAdFailedToLoad}
                    ref={(ref) => {
                        this.nativeRef = ref;
                    }}
                />
            </View>
        );
    }
}

const styles = StyleSheet.create({
    fixedNativeComponent: {
        width: '100%',
        height: '100%',
    },
    adaptiveNativeComponent: {
        width: '100%',
        minHeight: 50,
    },
});
