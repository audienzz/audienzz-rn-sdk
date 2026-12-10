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
    findNodeHandle,
    requireNativeComponent,
    StyleSheet,
    UIManager,
} from 'react-native';
import type { AnchorBannerProps } from '../../types';
import { normalizeSlotTargeting } from '../../types/RemoteConfig';
import {
    getCurrentPage,
    pageKeyOf,
    subscribe as subscribeToPage,
    unsubscribe as unsubscribeFromPage,
} from '../../pageRegistry';
import {
    AudienzzPageContext,
    type AudienzzPageContextValue,
} from '../../managed/AudienzzPage';

const COMPONENT_NAME = 'RNAnchorBanner';

const RNAnchorBannerView = requireNativeComponent<any>(COMPONENT_NAME);

interface AnchorBannerState {
    isPageActive: boolean;
    /** Inline mode: the height native reports (0 until the first ad). */
    inlineHeight: number;
}

/**
 * An ad docked to the bottom (or top) of the screen, above the app's content, like a tab bar.
 *
 * Docked (default), render it on the screen that should show the anchor; it takes no space in your
 * layout. With `inline`, it is a normal full-width view where you render it, e.g. right above a
 * custom tab bar, 0 high until the first ad. While it
 * is mounted and its page is the current one, native docks the anchor to the window and makes room
 * for it:
 *
 * - **iOS**: the safe area grows by the anchor's height, so content laid out with the safe area
 *   (`SafeAreaView`, `useSafeAreaInsets`, a navigator's tab bar) moves above it.
 * - **Android**: the app's root view shrinks by the anchor's height.
 *
 * It follows the page it belongs to like every other banner: when another page is reported it is
 * removed, and when its page comes back it docks again with a fresh ad. Unmounting removes it.
 *
 * Nothing shows while the ad config is not known yet, or when the first request comes back empty.
 *
 * @example
 * ```tsx
 * <AnchorBanner
 *   adConfigId="123"
 *   controlStyle="collapse"
 *   colors={{ background: { light: '#F2F2F7', dark: '#1C1C1E' } }}
 * />
 * ```
 */
export class AnchorBanner extends Component<AnchorBannerProps, AnchorBannerState> {
    private nativeRef: any;

    static contextType = AudienzzPageContext;

    state: AnchorBannerState = { isPageActive: true, inlineHeight: 0 };

    /**
     * The page this anchor belongs to: the `pageKey` prop, else the enclosing `AudienzzPage`, else
     * the page current at mount. `null` when the app never reports pages; such an anchor stays
     * docked while mounted.
     *
     * Inside an `AudienzzPage` the context is the only reliable source: the page reports itself in
     * an effect, after this child was constructed, so the "current page" at construction is still
     * the previous one. Reading it bound the anchor to that page, and it never docked.
     */
    private readonly pageKey: string | null;

    constructor(props: AnchorBannerProps, context?: AudienzzPageContextValue | null) {
        super(props, context);
        this.pageKey =
            props.pageKey ??
            (context?.page ? pageKeyOf(context.page) : pageKeyOf(getCurrentPage()));
    }

    /** Inside an `AudienzzPage` that page's focus decides, as for the managed banners. */
    private get pageContext(): AudienzzPageContextValue | null {
        return (this.context as AudienzzPageContextValue | null | undefined) ?? null;
    }

    private get followsPageContext(): boolean {
        return this.props.pageKey == null && this.pageContext?.page != null;
    }

    private onPageImpression = (page: string) => {
        if (this.pageKey == null || this.followsPageContext) {
            return;
        }
        const isPageActive = page === this.pageKey;
        if (isPageActive !== this.state.isPageActive) {
            this.setState({ isPageActive });
        }
    };

    componentDidMount() {
        subscribeToPage(this.onPageImpression);
    }

    componentWillUnmount() {
        unsubscribeFromPage(this.onPageImpression);
    }

    /** Collapse (`true`) or expand (`false`) the anchor, as the collapse tab does. */
    setCollapsed = (collapsed: boolean) => {
        const handle = findNodeHandle(this.nativeRef);
        if (handle == null) {
            return;
        }
        UIManager.dispatchViewManagerCommand(
            handle,
            // @ts-ignore
            UIManager.getViewManagerConfig(COMPONENT_NAME).Commands.setCollapsed,
            [collapsed]
        );
    };

    private onAdLoaded = (event: any) => this.props.onAdLoaded?.(event.nativeEvent);
    private onAdFailedToLoad = (event: any) =>
        this.props.onAdFailedToLoad?.(event.nativeEvent);
    private onAdSizeChanged = (event: any) => {
        const { width, height } = event.nativeEvent;
        this.props.onAdSizeChanged?.({ width, height });
    };
    private onAdClicked = () => this.props.onAdClicked?.();
    private onAdOpened = () => this.props.onAdOpened?.();
    private onAdClosed = () => this.props.onAdClosed?.();
    private onCollapseChanged = (event: any) =>
        this.props.onCollapseChanged?.(event.nativeEvent.collapsed === true);
    private onClose = () => this.props.onClose?.();
    private onInlineHeightChanged = (event: any) => {
        const height = Number(event.nativeEvent.height) || 0;
        if (height !== this.state.inlineHeight) {
            this.setState({ inlineHeight: height });
        }
        this.props.onInlineHeightChanged?.(height);
    };

    render() {
        // Unmounting the native view while another page is active IS the release: native removes
        // the anchor and gives the content its space back. Remounting docks it again.
        // Inside an AudienzzPage, nothing docks before that page is reported: the anchor's first
        // auction must belong to it, the same rule the managed banners follow.
        const isPageActive = this.followsPageContext
            ? this.pageContext!.isActive
            : this.state.isPageActive;
        if (!isPageActive) {
            return null;
        }
        const {
            adConfigId,
            position,
            controlStyle,
            collapsible,
            collapsibleMaxPerSession,
            collapsibleMinIntervalSeconds,
            closeDuration,
            showAfterScrollPoints,
            showAfterSeconds,
            colors,
            slotTargeting,
            inline,
        } = this.props;
        const isInline = inline === true;
        return (
            <RNAnchorBannerView
                ref={(ref: any) => {
                    this.nativeRef = ref;
                }}
                style={
                    isInline
                        ? [styles.inline, { height: this.state.inlineHeight }]
                        : styles.placeholder
                }
                pointerEvents={isInline ? 'auto' : 'none'}
                inline={isInline}
                adConfigId={adConfigId}
                pageKey={this.pageKey ?? undefined}
                position={position}
                controlStyle={controlStyle}
                collapsible={collapsible}
                collapsibleMaxPerSession={collapsibleMaxPerSession}
                collapsibleMinIntervalSeconds={collapsibleMinIntervalSeconds}
                closeDuration={closeDuration}
                showAfterScrollPoints={showAfterScrollPoints}
                showAfterSeconds={showAfterSeconds}
                colors={colors}
                slotTargeting={normalizeSlotTargeting(slotTargeting)}
                onAdLoaded={this.onAdLoaded}
                onAdFailedToLoad={this.onAdFailedToLoad}
                onAdSizeChanged={this.onAdSizeChanged}
                onAdClicked={this.onAdClicked}
                onAdOpened={this.onAdOpened}
                onAdClosed={this.onAdClosed}
                onCollapseChanged={this.onCollapseChanged}
                onClose={this.onClose}
                onInlineHeightChanged={this.onInlineHeightChanged}
            />
        );
    }
}

const styles = StyleSheet.create({
    // The anchor itself lives in the window; this view only ties it to the React tree.
    placeholder: {
        position: 'absolute',
        width: 0,
        height: 0,
    },
    // Inline the anchor lives in this view; native reports its height.
    inline: {
        width: '100%',
        overflow: 'hidden',
    },
});
