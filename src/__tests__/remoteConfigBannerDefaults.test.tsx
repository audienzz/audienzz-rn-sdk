import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { RemoteConfigBanner } from '../ads/original/RemoteConfigBanner';
import { DEFAULT_PREFETCH_DISTANCE_DP, NO_FITTING_SIZE_ERROR_CODE } from '../types';

jest.mock('react-native', () => ({
  Platform: { OS: 'ios', select: (options: any) => options.default },
  requireNativeComponent: () => 'MockRemoteConfigBanner',
  findNodeHandle: jest.fn(() => 42),
  StyleSheet: {
    create: (s: any) => s,
    flatten: (s: any) => (Array.isArray(s) ? Object.assign({}, ...s) : s ?? {}),
  },
  View: 'View',
  DeviceEventEmitter: { addListener: jest.fn(), emit: jest.fn() },
  NativeModules: {},
  NativeEventEmitter: class {
    addListener() {
      return { remove: () => {} };
    }
    removeAllListeners() {}
  },
  UIManager: {
    getViewManagerConfig: jest.fn(() => ({
      Commands: { stopAutoRefresh: 0, resumeAutoRefresh: 1, reload: 2 },
    })),
    dispatchViewManagerCommand: jest.fn(),
  },
}));

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

/** The props actually handed to the native component. */
function nativeProps(element: React.ReactElement): Record<string, unknown> {
  let tree: renderer.ReactTestRenderer;
  act(() => {
    tree = renderer.create(element, { createNodeMock: () => ({}) });
  });
  const native = tree!.root.findByType('MockRemoteConfigBanner' as any);
  return native.props as Record<string, unknown>;
}

describe('RemoteConfigBanner delivery settings', () => {
  it('sends no lazy-load or margin prop: both come from the ad config', () => {
    const props = nativeProps(<RemoteConfigBanner adConfigId="118" />);
    // Backend-driven only: the native SDK applies the ad config's `lazyLoad` and
    // `prefetchDistanceDp`, then its own defaults. Nothing on the JS side may pin them.
    expect(props).not.toHaveProperty('lazyLoad');
    expect(props).not.toHaveProperty('prefetchMargin');
  });

  it('sends no slot-clear or refresh-on-return prop: the ad config decides', () => {
    const props = nativeProps(<RemoteConfigBanner adConfigId="118" />);
    for (const key of ['clearDistanceDp', 'refreshOnReturnMinSeconds', 'refreshOnReturnDistanceDp']) {
      expect(props).not.toHaveProperty(key);
    }
  });

  it('documents the native default: no prefetch without prefetchDistanceDp', () => {
    expect(DEFAULT_PREFETCH_DISTANCE_DP).toBe(0);
  });
});

describe('RemoteConfigBanner loaded dimensions', () => {
  it('accepts a late iOS creative size without reporting a second load', () => {
    let tree!: renderer.ReactTestRenderer;
    const loaded = jest.fn();
    act(() => { tree = renderer.create(<RemoteConfigBanner adConfigId="48" style={{ width: '100%' }} onAdLoaded={loaded} />); });
    const native = () => tree.root.findByType('MockRemoteConfigBanner' as any);
    act(() => native().props.onAdLoaded({ nativeEvent: { width: 320, height: 0 } }));
    expect(native().props.style.minHeight).toBeGreaterThan(0);
    expect(typeof native().props.onAdSizeChanged).toBe('function');
    for (const height of [180, 280]) {
      act(() => native().props.onAdSizeChanged({ nativeEvent: { width: 320, height } }));
      const outer = tree.root.findByType('View' as any);
      expect(Object.assign({}, ...outer.props.style)).toMatchObject({ width: '100%', height });
      expect(native().props.style.height).toBe('100%');
    }
    expect(loaded).toHaveBeenCalledTimes(1);
    act(() => tree.unmount());
  });

  it.each([{ width: '100%' }, { width: 300, height: 250 }])(
    'fits the native view to successive creative sizes with style %j',
    (style) => {
      let tree!: renderer.ReactTestRenderer;
      act(() => { tree = renderer.create(<RemoteConfigBanner adConfigId="46" style={style as any} />); });
      for (const size of [{ width: 300, height: 250 }, { width: 320, height: 50 }, { width: 300, height: 600 }]) {
        act(() => {
          tree.root.findByType('MockRemoteConfigBanner' as any).props.onAdSizeChanged({ nativeEvent: size });
        });
        const outer = tree.root.findByType('View' as any);
        const resolvedStyle = Object.assign({}, ...outer.props.style);
        expect(resolvedStyle.height).toBe(size.height);
        expect(resolvedStyle.width).toBe(typeof style.width === 'number' ? size.width : '100%');
        const native = tree.root.findByType('MockRemoteConfigBanner' as any);
        expect(native.props.style.height).toBe('100%');
      }
      act(() => { tree.unmount(); });
    }
  );
});

describe('RemoteConfigBanner sized to the Prebid creative', () => {
  const Platform = require('react-native').Platform;
  afterEach(() => { Platform.OS = 'ios'; });

  function mount() {
    let tree!: renderer.ReactTestRenderer;
    act(() => { tree = renderer.create(<RemoteConfigBanner adConfigId="48" style={{ width: '100%', height: 250 }} />); });
    const native = () => tree.root.findByType('MockRemoteConfigBanner' as any);
    const height = () => Object.assign({}, ...tree.root.findByType('View' as any).props.style).height;
    return { tree, native, height };
  }

  it('iOS: takes the size native shows, not GAM size at load', () => {
    const { tree, native, height } = mount();
    // A 320x50 Prebid bid served through a 300x250 GAM creative: native holds GAM's size and
    // reports only the Prebid creative's.
    act(() => native().props.onAdLoaded({ nativeEvent: { width: 300, height: 250 } }));
    act(() => native().props.onAdSizeChanged({ nativeEvent: { width: 320, height: 50 } }));
    expect(height()).toBe(50);
    act(() => native().props.onAdLoaded({ nativeEvent: { width: 300, height: 600 } }));
    expect(height()).toBe(50);
    act(() => tree.unmount());
  });

  it('Android: a resize after onAdLoaded reaches the host', () => {
    Platform.OS = 'android';
    const { tree, native, height } = mount();
    act(() => native().props.onAdLoaded({ nativeEvent: { width: 300, height: 250 } }));
    expect(height()).toBe(250);
    act(() => native().props.onAdSizeChanged({ nativeEvent: { width: 320, height: 50 } }));
    expect(height()).toBe(50);
    act(() => tree.unmount());
  });
});

describe('RemoteConfigBanner when no size fits', () => {
  it('drops the shown ad size on code 1001 and still reports the failure', () => {
    let tree!: renderer.ReactTestRenderer;
    const failed = jest.fn();
    act(() => { tree = renderer.create(<RemoteConfigBanner adConfigId="48" style={{ width: '100%' }} onAdFailedToLoad={failed} />); });
    const native = () => tree.root.findByType('MockRemoteConfigBanner' as any);
    const outerStyle = () => Object.assign({}, ...tree.root.findByType('View' as any).props.style);
    act(() => native().props.onAdSizeChanged({ nativeEvent: { width: 970, height: 250 } }));
    expect(outerStyle().height).toBe(250);

    const event = { nativeEvent: { code: NO_FITTING_SIZE_ERROR_CODE, message: 'No configured ad size fits the slot' } };
    act(() => native().props.onAdFailedToLoad(event));
    expect(outerStyle().height).toBeUndefined();
    expect(failed).toHaveBeenCalledWith(event);

    // Any other failure (a no-fill on refresh) keeps the ad's size.
    act(() => native().props.onAdSizeChanged({ nativeEvent: { width: 320, height: 50 } }));
    act(() => native().props.onAdFailedToLoad({ nativeEvent: { code: 3, message: 'No fill' } }));
    expect(outerStyle().height).toBe(50);
    act(() => tree.unmount());
  });
});
