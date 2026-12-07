import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { RemoteConfigBanner } from '../ads/original/RemoteConfigBanner';
import { normalizeSlotTargeting } from '../types/RemoteConfig';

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

describe('normalizeSlotTargeting', () => {
  it('turns every value into a list and drops blanks', () => {
    expect(
      normalizeSlotTargeting({
        position: 'wideboard_3',
        zone: ['home', ' ', 'top '],
        ' ': 'x',
        empty: [],
        bad: [1 as any, 'ok'],
      })
    ).toEqual({ position: ['wideboard_3'], zone: ['home', 'top'], bad: ['ok'] });
  });

  it('treats a missing prop as no keys, so removing it clears them natively', () => {
    expect(normalizeSlotTargeting(undefined)).toEqual({});
    expect(normalizeSlotTargeting(null)).toEqual({});
  });
});

describe('RemoteConfigBanner slotTargeting', () => {
  function native(tree: renderer.ReactTestRenderer) {
    return tree.root.findByType('MockRemoteConfigBanner' as any).props;
  }

  it('hands the normalised key-values to the native view and updates them in place', () => {
    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(
        <RemoteConfigBanner adConfigId="118" slotTargeting={{ position: 'wideboard_3' }} />
      );
    });
    expect(native(tree).slotTargeting).toEqual({ position: ['wideboard_3'] });
    expect(native(tree).adConfigId).toBe('118');

    act(() => {
      tree.update(<RemoteConfigBanner adConfigId="118" />);
    });
    expect(native(tree).slotTargeting).toEqual({});
  });
});
