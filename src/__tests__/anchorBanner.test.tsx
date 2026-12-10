import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { DeviceEventEmitter, UIManager } from 'react-native';
import { AnchorBanner } from '../ads/original/AnchorBanner';
import * as registry from '../pageRegistry';
import { createPage, setCurrentPage } from '../pageRegistry';
import { AudienzzPage } from '../managed/AudienzzPage';
import { Audienzz } from '../RNAudienzz';

jest.mock('react-native', () => ({
  Platform: { OS: 'ios', select: (options: any) => options.default },
  requireNativeComponent: () => 'MockAnchorBanner',
  findNodeHandle: jest.fn(() => 42),
  StyleSheet: { create: (s: any) => s, flatten: (s: any) => s ?? {} },
  View: 'View',
  DeviceEventEmitter: { addListener: jest.fn(), emit: jest.fn() },
  NativeModules: {},
  UIManager: {
    getViewManagerConfig: jest.fn(() => ({ Commands: { setCollapsed: 0 } })),
    dispatchViewManagerCommand: jest.fn(),
  },
}));

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

/** The mocked StyleSheet does not flatten arrays. */
const flat = (style: any): any =>
  Array.isArray(style) ? Object.assign({}, ...style) : style;

/** Native's page-impression broadcast, as pageRegistry receives it. */
function nativePageImpression(page: string) {
  const listener = (
    DeviceEventEmitter.addListener as jest.Mock
  ).mock.calls.find(([event]) => event === 'AudienzzPageImpression')![1];
  act(() => listener(page));
}

function mount(element: React.ReactElement) {
  let tree!: renderer.ReactTestRenderer;
  act(() => {
    tree = renderer.create(element, { createNodeMock: () => ({}) });
  });
  return tree;
}

const native = (tree: renderer.ReactTestRenderer): any =>
  tree.root.findAllByType('MockAnchorBanner' as any)[0];

describe('AnchorBanner', () => {
  beforeEach(() => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    (UIManager.dispatchViewManagerCommand as jest.Mock).mockClear();
  });

  it('passes only the props the app set, so the backend anchorConfig fills the rest', () => {
    setCurrentPage(createPage('home'));
    const props = native(mount(<AnchorBanner adConfigId="9001" />)).props;
    expect(props.adConfigId).toBe('9001');
    expect(props.pageKey).toBe('home');
    expect(props.position).toBeUndefined();
    expect(props.controlStyle).toBeUndefined();
    expect(props.collapsible).toBeUndefined();
    expect(props.collapsibleMaxPerSession).toBeUndefined();
    expect(props.collapsibleMinIntervalSeconds).toBeUndefined();
    expect(props.closeDuration).toBeUndefined();
    expect(props.showAfterScrollPoints).toBeUndefined();
    expect(props.showAfterSeconds).toBeUndefined();
    expect(props.colors).toBeUndefined();
    // Always sent, so removing the prop clears the keys it set.
    expect(props.slotTargeting).toEqual({});
    // Takes no space in the app's layout; the anchor itself lives in the window.
    expect(props.style).toMatchObject({
      position: 'absolute',
      width: 0,
      height: 0,
    });
  });

  it('forwards settings and colors', () => {
    setCurrentPage(createPage('home'));
    const colors = {
      background: { light: '#FFFFFF', dark: '#000000' },
      icon: { light: '#E30613' },
    };
    const props = native(
      mount(
        <AnchorBanner
          adConfigId="9001"
          position="top"
          controlStyle="close"
          collapsible={false}
          collapsibleMaxPerSession={2}
          collapsibleMinIntervalSeconds={300}
          closeDuration="24h"
          showAfterScrollPoints={300}
          showAfterSeconds={2.5}
          colors={colors}
          pageKey="article-1"
          slotTargeting={{ position: ' anchor_top ', zone: ['home', ''] }}
        />
      )
    ).props;
    expect(props).toMatchObject({
      position: 'top',
      controlStyle: 'close',
      collapsible: false,
      collapsibleMaxPerSession: 2,
      collapsibleMinIntervalSeconds: 300,
      closeDuration: '24h',
      showAfterScrollPoints: 300,
      showAfterSeconds: 2.5,
      colors,
      pageKey: 'article-1',
      slotTargeting: { position: ['anchor_top'], zone: ['home'] },
    });
  });

  it('undocks while another page is current and docks again when its page returns', () => {
    setCurrentPage(createPage('home'));
    const tree = mount(<AnchorBanner adConfigId="9001" />);
    expect(native(tree)).toBeDefined();

    nativePageImpression('article');
    expect(native(tree)).toBeUndefined();

    nativePageImpression('home');
    expect(native(tree)).toBeDefined();
    act(() => tree.unmount());
  });

  it('stays docked on a repeat impression of its own page (native refreshes the ad in place)', () => {
    setCurrentPage(createPage('home'));
    const tree = mount(<AnchorBanner adConfigId="9001" />);
    const before = native(tree);
    nativePageImpression('home');
    expect(native(tree)).toBe(before);
    act(() => tree.unmount());
  });

  it('is a 0-size placeholder by default and takes no touches', () => {
    setCurrentPage(createPage('home'));
    const props = native(mount(<AnchorBanner adConfigId="9001" />)).props;
    expect(props.inline).toBe(false);
    expect(props.pointerEvents).toBe('none');
    expect(flat(props.style)).toMatchObject({ width: 0, height: 0 });
  });

  it('inline takes the height native reports, full width', () => {
    setCurrentPage(createPage('home'));
    const onInlineHeightChanged = jest.fn();
    const tree = mount(
      <AnchorBanner adConfigId="9001" inline onInlineHeightChanged={onInlineHeightChanged} />
    );
    let props = native(tree).props;
    expect(props.inline).toBe(true);
    expect(props.pointerEvents).toBe('auto');
    expect(flat(props.style)).toMatchObject({ width: '100%', height: 0 });
    act(() => {
      props.onInlineHeightChanged({ nativeEvent: { height: 84 } });
    });
    props = native(tree).props;
    expect(flat(props.style)).toMatchObject({ height: 84 });
    expect(onInlineHeightChanged).toHaveBeenCalledWith(84);
  });

  it('maps native events to the callbacks', () => {
    setCurrentPage(createPage('home'));
    const onAdLoaded = jest.fn();
    const onAdFailedToLoad = jest.fn();
    const onAdSizeChanged = jest.fn();
    const onCollapseChanged = jest.fn();
    const onClose = jest.fn();
    const onAdClicked = jest.fn();
    const props = native(
      mount(
        <AnchorBanner
          adConfigId="9001"
          onAdLoaded={onAdLoaded}
          onAdFailedToLoad={onAdFailedToLoad}
          onAdSizeChanged={onAdSizeChanged}
          onCollapseChanged={onCollapseChanged}
          onClose={onClose}
          onAdClicked={onAdClicked}
        />
      )
    ).props;
    act(() => {
      props.onAdLoaded({ nativeEvent: { width: 402, height: 126 } });
      props.onAdFailedToLoad({ nativeEvent: { code: 3, message: 'No fill' } });
      props.onAdSizeChanged({ nativeEvent: { width: 320, height: 50 } });
      props.onCollapseChanged({ nativeEvent: { collapsed: true } });
      props.onClose({ nativeEvent: {} });
      props.onAdClicked({ nativeEvent: {} });
    });
    expect(onAdLoaded).toHaveBeenCalledWith({ width: 402, height: 126 });
    expect(onAdFailedToLoad).toHaveBeenCalledWith({
      code: 3,
      message: 'No fill',
    });
    expect(onAdSizeChanged).toHaveBeenCalledWith({ width: 320, height: 50 });
    expect(onCollapseChanged).toHaveBeenCalledWith(true);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onAdClicked).toHaveBeenCalledTimes(1);
  });

  it('setCollapsed sends the native command', () => {
    setCurrentPage(createPage('home'));
    const ref = React.createRef<AnchorBanner>();
    mount(<AnchorBanner ref={ref} adConfigId="9001" />);
    ref.current!.setCollapsed(true);
    expect(UIManager.dispatchViewManagerCommand).toHaveBeenCalledWith(42, 0, [
      true,
    ]);
  });
});

/**
 * An AudienzzPage reports itself in an effect, after its children were constructed, so the module
 * "current page" a child reads at construction is still the previous one. Bound to it, the anchor
 * undocked the moment its own page was reported and never docked again.
 */
describe('AnchorBanner inside an AudienzzPage', () => {
  let activated: string[];

  beforeEach(() => {
    registry.resetManagedPagesForTesting();
    activated = [];
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(Audienzz, 'activatePage').mockImplementation((p) => {
      activated.push(p.name);
      registry.setCurrentPage(p);
    });
  });
  afterEach(() => jest.restoreAllMocks());

  it('docks on its own page, after that page was reported, even when another page was current', () => {
    setCurrentPage(createPage('home'));
    const tree = mount(
      <AudienzzPage name="article">
        <AnchorBanner adConfigId="9001" />
      </AudienzzPage>
    );
    expect(activated).toEqual(['article']);
    const anchor = native(tree);
    expect(anchor).toBeDefined();
    expect(anchor.props.pageKey).toBe(registry.pageKeyOf(registry.getCurrentPage()));
    expect(anchor.props.pageKey).not.toBe('home');
    act(() => tree.unmount());
  });

  it('undocks while its page is stood down and docks again when it is active', () => {
    const page = (active: boolean) => (
      <AudienzzPage name="article" id="article-1" active={active}>
        <AnchorBanner adConfigId="9001" />
      </AudienzzPage>
    );
    const tree = mount(page(true));
    expect(native(tree)).toBeDefined();
    act(() => tree.update(page(false)));
    expect(native(tree)).toBeUndefined();
    act(() => tree.update(page(true)));
    expect(native(tree)).toBeDefined();
    act(() => tree.unmount());
  });

  it('an explicit pageKey still wins over the enclosing page', () => {
    const tree = mount(
      <AudienzzPage name="article">
        <AnchorBanner adConfigId="9001" pageKey="custom" />
      </AudienzzPage>
    );
    expect(native(tree).props.pageKey).toBe('custom');
    act(() => tree.unmount());
  });
});
