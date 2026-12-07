import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Animated, View } from 'react-native';
import type { LayoutChangeEvent } from 'react-native';
import { useStickyConfig } from './useStickyConfig';

export interface AudienzzStickyAdWrapperProps {
  /** The ad component to wrap. */
  children: React.ReactNode;
  /**
   * Animated scroll Y value from the parent `ScrollView` or `FlatList`.
   *
   * ```tsx
   * const scrollY = useRef(new Animated.Value(0)).current;
   *
   * <ScrollView
   *   onScroll={Animated.event(
   *     [{ nativeEvent: { contentOffset: { y: scrollY } } }],
   *     { useNativeDriver: true }
   *   )}
   *   scrollEventThrottle={16}
   *   ...
   * />
   * ```
   */
  scrollY: Animated.Value;
  /**
   * Height reserved in the layout in points.
   *
   * Leave `undefined` to use the backend-configured value (requires `adConfigId`),
   * falling back to 600. A non-`undefined` value always wins over the backend setting.
   */
  maxHeight?: number;
  /**
   * Y offset (points) from the viewport top where the ad should stick.
   *
   * Leave `undefined` to use the backend-configured value (requires `adConfigId`),
   * falling back to 0. A non-`undefined` value always wins over the backend setting.
   */
  stickyTopOffset?: number;
  /** Whether sticky behaviour is enabled. Defaults to `true`. */
  enabled?: boolean;
  /**
   * Remote ad-unit config ID. When provided the SDK reads `stickyMaxHeight` and
   * `stickyTopOffset` from the cached remote config and uses them as fallback values.
   * Publisher-supplied `maxHeight` / `stickyTopOffset` always take precedence.
   */
  adConfigId?: string;
}

/**
 * Wraps an ad component and keeps it sticky within a reserved area as the user scrolls.
 *
 * Reserve `maxHeight` points in your layout. As the user scrolls past the wrapper,
 * the child ad slides within the reserved area, staying visible for as long as possible
 * before scrolling off screen.
 *
 * The sticky behaviour mirrors the iOS `AUStickyAdWrapperView` and Flutter
 * `AudienzzStickyAdWrapper` widget.
 *
 * Needs the wrapper's `onLayout` position to be its position in the scroll content, so place it
 * directly in a `ScrollView` / `FlatList` content. In a FlashList cell, or with a Reanimated scroll
 * value, use `AudienzzReanimatedStickyAdWrapper` from `audienzz/reanimated` instead.
 *
 * @example
 * ```tsx
 * const scrollY = useRef(new Animated.Value(0)).current;
 *
 * <ScrollView
 *   onScroll={Animated.event(
 *     [{ nativeEvent: { contentOffset: { y: scrollY } } }],
 *     { useNativeDriver: true }
 *   )}
 *   scrollEventThrottle={16}
 * >
 *   // With backend-controlled dimensions:
 *   <AudienzzStickyAdWrapper scrollY={scrollY} adConfigId="118">
 *     <RemoteConfigBanner adConfigId="118" ... />
 *   </AudienzzStickyAdWrapper>
 *
 *   // With explicit override (ignores backend value):
 *   <AudienzzStickyAdWrapper scrollY={scrollY} maxHeight={450}>
 *     <OriginalBanner adUnitID="..." auConfigID="..." sizes={[...]} />
 *   </AudienzzStickyAdWrapper>
 * </ScrollView>
 * ```
 */
export function AudienzzStickyAdWrapper({
  children,
  scrollY,
  maxHeight,
  stickyTopOffset,
  enabled = true,
  adConfigId,
}: AudienzzStickyAdWrapperProps): React.JSX.Element {
  const {
    maxHeight: effectiveMaxHeight,
    stickyTopOffset: effectiveStickyTopOffset,
  } = useStickyConfig(adConfigId, maxHeight, stickyTopOffset);

  // Animated.Value instead of state: setValue() updates the value without
  // triggering a re-render or recreating the interpolation chain, so there
  // are no bridge roundtrips during scroll when the wrapper re-lays out.
  const wrapperYAnim = useRef(new Animated.Value(0)).current;

  // Measured height of the child ad content
  const [childHeight, setChildHeight] = useState(0);

  const effectiveChildHeight = childHeight > 0 ? childHeight : effectiveMaxHeight;
  const maxTop = Math.max(0, effectiveMaxHeight - effectiveChildHeight);

  // top = clamp(scrollY - (wrapperY - stickyTopOffset), 0, maxTop)
  // Use stateless interpolation instead of diffClamp to avoid fling catch-up
  // artifacts after finger release.
  // wrapperYAnim is a stable ref — its value changes but the chain is never
  // recreated during scroll, only once when childHeight first resolves.
  const animatedTop = useMemo(() => {
    if (!enabled) {
      return new Animated.Value(0);
    }
    if (maxTop <= 0) {
      return new Animated.Value(0);
    }
    const shifted = Animated.add(
      Animated.subtract(scrollY, wrapperYAnim),
      effectiveStickyTopOffset,
    );
    return shifted.interpolate({
      inputRange: [0, maxTop],
      outputRange: [0, maxTop],
      extrapolate: 'clamp',
    });
  }, [enabled, maxTop, scrollY, effectiveStickyTopOffset, wrapperYAnim]);

  const onWrapperLayout = useCallback(
    (e: LayoutChangeEvent) => {
      wrapperYAnim.setValue(e.nativeEvent.layout.y);
    },
    [wrapperYAnim],
  );

  const onChildLayout = useCallback((e: LayoutChangeEvent) => {
    setChildHeight(e.nativeEvent.layout.height);
  }, []);

  return (
    <View
      style={{ height: effectiveMaxHeight, overflow: 'hidden' }}
      onLayout={onWrapperLayout}
    >
      <Animated.View
        style={{ transform: [{ translateY: animatedTop }] }}
        onLayout={onChildLayout}
      >
        {children}
      </Animated.View>
    </View>
  );
}
