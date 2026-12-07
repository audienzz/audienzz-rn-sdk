import React, { useCallback, useEffect } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import Animated, {
  measure,
  useAnimatedRef,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import type { AnimatedRef, SharedValue } from 'react-native-reanimated';
import { useStickyConfig } from '../components/useStickyConfig';

export interface AudienzzReanimatedStickyAdWrapperProps {
  /** The ad component to wrap. */
  children: React.ReactNode;
  /**
   * Vertical scroll offset of the list, as a Reanimated shared value: from
   * `useAnimatedScrollHandler`, `useScrollViewOffset`, or the value your header animation already
   * uses. The wrapper only uses it to know when to re-check its position; it does not need the
   * offset to be relative to anything.
   */
  scrollY: SharedValue<number>;
  /**
   * A view whose top edge is the top of the scroll viewport: the list's own animated ref, or an
   * `Animated.View` wrapping the list. `stickyTopOffset` counts from that edge.
   *
   * Without it, `stickyTopOffset` counts from the top of the window, so it has to include the
   * status bar and any header above the list.
   */
  viewportRef?: AnimatedRef<any>;
  /**
   * Height reserved in the layout in points.
   *
   * Leave `undefined` to use the backend-configured value (requires `adConfigId`),
   * falling back to 600. A non-`undefined` value always wins over the backend setting.
   */
  maxHeight?: number;
  /**
   * Distance (points) below the viewport top where the ad sticks.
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
 * How far the ad moves down inside its reserved area: enough to keep its top at the sticky line,
 * never above the area's top and never past its bottom.
 *
 * @param stickyLineY  window y of the sticky line (viewport top + stickyTopOffset)
 * @param wrapperY     window y of the reserved area's top edge
 * @param reservedHeight  height of the reserved area
 * @param adHeight     measured height of the ad (0 while unknown: the ad then fills the area)
 */
export function stickyTranslateY(
  stickyLineY: number,
  wrapperY: number,
  reservedHeight: number,
  adHeight: number
): number {
  'worklet';
  const height = adHeight > 0 ? adHeight : reservedHeight;
  const maxTop = Math.max(0, reservedHeight - height);
  return Math.min(Math.max(stickyLineY - wrapperY, 0), maxTop);
}

/**
 * `AudienzzStickyAdWrapper` for lists driven by Reanimated, including FlashList.
 *
 * Reserve `maxHeight` points; while the reader scrolls past, the ad slides inside that area so it
 * stays at the sticky line as long as the area is on screen.
 *
 * Unlike `AudienzzStickyAdWrapper`, it does not compute its position from `onLayout`, which in a
 * FlashList cell is relative to the cell rather than the list. On every scroll frame it measures,
 * on the UI thread, where the reserved area actually is on screen, so it works at any nesting depth
 * and with recycled cells.
 *
 * Requires `react-native-reanimated` (≥ 3) in the app. Import it from `audienzz/reanimated`.
 *
 * @example
 * ```tsx
 * import Animated, { useAnimatedRef, useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
 * import { AudienzzReanimatedStickyAdWrapper } from 'audienzz/reanimated';
 *
 * const ReanimatedFlashList = Animated.createAnimatedComponent(FlashList);
 * const scrollY = useSharedValue(0);
 * const viewportRef = useAnimatedRef<Animated.View>();
 * const onScroll = useAnimatedScrollHandler((e) => { scrollY.value = e.contentOffset.y; });
 *
 * <Animated.View ref={viewportRef} style={{ flex: 1 }}>
 *   <ReanimatedFlashList onScroll={onScroll} scrollEventThrottle={16} renderItem={({ item }) =>
 *     item.type === 'ad' ? (
 *       <AudienzzReanimatedStickyAdWrapper scrollY={scrollY} viewportRef={viewportRef} adConfigId="520">
 *         <RemoteConfigBanner key={item.slotKey} slotKey={item.slotKey} adConfigId="520" ... />
 *       </AudienzzReanimatedStickyAdWrapper>
 *     ) : <Article item={item} />
 *   } ... />
 * </Animated.View>
 * ```
 */
export function AudienzzReanimatedStickyAdWrapper({
  children,
  scrollY,
  viewportRef,
  maxHeight,
  stickyTopOffset,
  enabled = true,
  adConfigId,
}: AudienzzReanimatedStickyAdWrapperProps): React.JSX.Element {
  const config = useStickyConfig(adConfigId, maxHeight, stickyTopOffset);

  const wrapperRef = useAnimatedRef<Animated.View>();
  // UI-thread copies, so a change re-runs the position worklet without a re-render.
  const reservedHeight = useSharedValue(config.maxHeight);
  const topOffset = useSharedValue(config.stickyTopOffset);
  const active = useSharedValue(enabled);
  const adHeight = useSharedValue(0);

  useEffect(() => {
    reservedHeight.value = config.maxHeight;
    topOffset.value = config.stickyTopOffset;
    active.value = enabled;
  }, [config.maxHeight, config.stickyTopOffset, enabled, reservedHeight, topOffset, active]);

  const animatedStyle = useAnimatedStyle(() => {
    // Read first: a new scroll offset is what re-runs this worklet.
    scrollY.value;
    // The first run happens on the JS thread, where views cannot be measured.
    if (!(globalThis as { _WORKLET?: boolean })._WORKLET || !active.value) {
      return { transform: [{ translateY: 0 }] };
    }
    const wrapper = measure(wrapperRef);
    if (wrapper == null) {
      return { transform: [{ translateY: 0 }] };
    }
    const viewport = viewportRef ? measure(viewportRef) : null;
    const viewportTop = viewport?.pageY ?? 0;
    return {
      transform: [
        {
          translateY: stickyTranslateY(
            viewportTop + topOffset.value,
            wrapper.pageY,
            reservedHeight.value,
            adHeight.value
          ),
        },
      ],
    };
  });

  const onAdLayout = useCallback(
    (e: LayoutChangeEvent) => {
      adHeight.value = e.nativeEvent.layout.height;
    },
    [adHeight]
  );

  return (
    <Animated.View
      ref={wrapperRef}
      collapsable={false}
      style={{ height: config.maxHeight, overflow: 'hidden' }}
    >
      <Animated.View style={animatedStyle} onLayout={onAdLayout}>
        {children}
      </Animated.View>
    </Animated.View>
  );
}
