import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { RemoteConfigBanner } from '../ads/original/RemoteConfigBanner';
import { RenderingBanner } from '../ads/rendering/RenderingBanner';
import * as registry from '../pageRegistry';
import { createPage, setCurrentPage } from '../pageRegistry';
import { AudienzzPage } from '../managed/AudienzzPage';
import { Audienzz } from '../RNAudienzz';

jest.mock('react-native', () => ({
  Platform: { OS: 'ios', select: (options: any) => options.default },
  requireNativeComponent: (name: string) => `Mock_${name}`,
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
      Commands: { stopAutoRefresh: 0, resumeAutoRefresh: 1, reload: 2, setCovered: 3 },
    })),
    dispatchViewManagerCommand: jest.fn(),
  },
}));

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const REMOTE = 'Mock_RNRemoteConfigBanner';
const RENDERING = 'Mock_RCTRenderingBannerView';

function mount(element: React.ReactElement) {
  let tree!: renderer.ReactTestRenderer;
  act(() => {
    tree = renderer.create(element, { createNodeMock: () => ({}) });
  });
  return tree;
}

const find = (tree: renderer.ReactTestRenderer, type: string): any =>
  tree.root.findAllByType(type as any)[0];

/** Native's page-impression broadcast, as pageRegistry receives it. */
function nativePageImpression(page: string) {
  const { DeviceEventEmitter } = require('react-native');
  const listener = (DeviceEventEmitter.addListener as jest.Mock).mock.calls.find(
    ([event]: [string]) => event === 'AudienzzPageImpression'
  )![1];
  act(() => listener(page));
}

/**
 * An AudienzzPage reports itself in an effect, after its children were constructed, so the module
 * "current page" a child reads at construction is still the previous one. Bound to it, a
 * RemoteConfigBanner was swept by native as soon as its own page was reported, and a
 * RenderingBanner unmounted itself and never came back.
 */
describe('low-level banners inside an AudienzzPage', () => {
  beforeEach(() => {
    registry.resetManagedPagesForTesting();
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(Audienzz, 'activatePage').mockImplementation((p) => {
      registry.setCurrentPage(p);
    });
  });
  afterEach(() => jest.restoreAllMocks());

  describe('RemoteConfigBanner', () => {
    it('carries its own page key, not the page that was current before', () => {
      setCurrentPage(createPage('home'));
      const tree = mount(
        <AudienzzPage name="article">
          <RemoteConfigBanner adConfigId="118" style={{ height: 250 }} />
        </AudienzzPage>
      );
      const banner = find(tree, REMOTE);
      expect(banner).toBeDefined();
      expect(banner.props.pageKey).toBe(registry.pageKeyOf(registry.getCurrentPage()));
      expect(banner.props.pageKey).not.toBe('home');
      act(() => tree.unmount());
    });

    it('creates nothing until its page is active, keeping the slot box', () => {
      const page = (active: boolean) => (
        <AudienzzPage name="article" id="article-1" active={active}>
          <RemoteConfigBanner adConfigId="118" style={{ height: 250 }} />
        </AudienzzPage>
      );
      const tree = mount(page(false));
      expect(find(tree, REMOTE)).toBeUndefined();
      expect(tree.root.findAllByType('View' as any)[0]!.props.style).toEqual(
        expect.arrayContaining([{ height: 250 }])
      );
      act(() => tree.update(page(true)));
      expect(find(tree, REMOTE).props.pageKey).toBe('article-1');
      act(() => tree.unmount());
    });

    it('stays mounted when its page stands down: native releases and reloads it', () => {
      const page = (active: boolean) => (
        <AudienzzPage name="article" id="article-1" active={active}>
          <RemoteConfigBanner adConfigId="118" style={{ height: 250 }} />
        </AudienzzPage>
      );
      const tree = mount(page(true));
      const first = find(tree, REMOTE);
      act(() => tree.update(page(false)));
      expect(find(tree, REMOTE)).toBe(first);
      act(() => tree.unmount());
    });

    it('an explicit pageKey still wins and is created right away', () => {
      const tree = mount(
        <AudienzzPage name="article" active={false}>
          <RemoteConfigBanner adConfigId="118" pageKey="custom" />
        </AudienzzPage>
      );
      expect(find(tree, REMOTE).props.pageKey).toBe('custom');
      act(() => tree.unmount());
    });

    it('outside a page it still uses the page current at mount', () => {
      setCurrentPage(createPage('home'));
      const tree = mount(<RemoteConfigBanner adConfigId="118" />);
      expect(find(tree, REMOTE).props.pageKey).toBe('home');
      act(() => tree.unmount());
    });
  });

  describe('RenderingBanner', () => {
    const rendering = (
      <RenderingBanner
        adUnitId="unit"
        auConfigId="cfg"
        width={300}
        height={250}
        adFormat="banner"
      />
    );

    it('shows on its own page, even when another page was current', () => {
      setCurrentPage(createPage('home'));
      const tree = mount(<AudienzzPage name="article">{rendering}</AudienzzPage>);
      // Native echoes the page report back to every banner.
      nativePageImpression(registry.pageKeyOf(registry.getCurrentPage())!);
      expect(find(tree, RENDERING)).toBeDefined();
      act(() => tree.unmount());
    });

    it('follows its page: gone while stood down, back when active', () => {
      const page = (active: boolean) => (
        <AudienzzPage name="article" id="article-1" active={active}>
          {rendering}
        </AudienzzPage>
      );
      const tree = mount(page(true));
      expect(find(tree, RENDERING)).toBeDefined();
      act(() => tree.update(page(false)));
      expect(find(tree, RENDERING)).toBeUndefined();
      act(() => tree.update(page(true)));
      expect(find(tree, RENDERING)).toBeDefined();
      act(() => tree.unmount());
    });

    it('outside a page it still follows page impressions', () => {
      setCurrentPage(createPage('home'));
      const tree = mount(rendering);
      expect(find(tree, RENDERING)).toBeDefined();
      nativePageImpression('elsewhere');
      expect(find(tree, RENDERING)).toBeUndefined();
      nativePageImpression('home');
      expect(find(tree, RENDERING)).toBeDefined();
      act(() => tree.unmount());
    });
  });
});
