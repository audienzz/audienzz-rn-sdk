import fs from 'fs';
import path from 'path';
import React from 'react';
import renderer, { act } from 'react-test-renderer';

// Minimal stand-in: the position worklet only runs on the UI thread, which jest does not have.
jest.mock('react-native-reanimated', () => {
  const ReactActual = jest.requireActual('react');
  const View = ReactActual.forwardRef((props: any, ref: any) =>
    ReactActual.createElement('AnimatedView', { ...props, ref })
  );
  return {
    __esModule: true,
    default: { View },
    measure: () => null,
    useAnimatedRef: () => ReactActual.useRef(null),
    useAnimatedStyle: () => ({}),
    useSharedValue: (value: unknown) => ReactActual.useRef({ value }).current,
  };
});
jest.mock('../RNAudienzz', () => ({
  Audienzz: {
    getStickyConfig: jest.fn(() => Promise.resolve({ maxHeight: 450, stickyTopOffset: 56 })),
  },
}));

import {
  AudienzzReanimatedStickyAdWrapper,
  stickyTranslateY,
} from '../reanimated';
import { Audienzz } from '../RNAudienzz';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

describe('stickyTranslateY', () => {
  // Reserved 600, ad 250: the ad can move down by at most 350.
  it('keeps the ad at the top while the reserved area is below the sticky line', () => {
    expect(stickyTranslateY(100, 400, 600, 250)).toBe(0);
    expect(stickyTranslateY(100, 100, 600, 250)).toBe(0);
  });

  it('follows the sticky line once the area scrolls above it', () => {
    expect(stickyTranslateY(100, -50, 600, 250)).toBe(150);
  });

  it('stops at the bottom of the reserved area', () => {
    expect(stickyTranslateY(100, -1000, 600, 250)).toBe(350);
  });

  it('does not move an ad that fills the area, or one whose height is not known yet', () => {
    expect(stickyTranslateY(100, -300, 600, 600)).toBe(0);
    expect(stickyTranslateY(100, -300, 600, 0)).toBe(0);
    expect(stickyTranslateY(100, -300, 250, 600)).toBe(0);
  });
});

describe('AudienzzReanimatedStickyAdWrapper', () => {
  const scrollY = { value: 0 } as any;

  function render(element: React.ReactElement) {
    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(element);
    });
    return tree;
  }

  const reservedHeight = (tree: renderer.ReactTestRenderer) =>
    tree.root.find((node) => node.props.style?.overflow === 'hidden').props.style.height;

  it('reserves the publisher height and renders the ad', () => {
    const tree = render(
      <AudienzzReanimatedStickyAdWrapper scrollY={scrollY} maxHeight={500}>
        {React.createElement('Ad')}
      </AudienzzReanimatedStickyAdWrapper>
    );
    expect(reservedHeight(tree)).toBe(500);
    expect(tree.root.findAllByType('Ad' as any)).toHaveLength(1);
  });

  it('takes the reserved height from the ad config when the publisher sets none', async () => {
    const tree = render(
      <AudienzzReanimatedStickyAdWrapper scrollY={scrollY} adConfigId="520">
        {React.createElement('Ad')}
      </AudienzzReanimatedStickyAdWrapper>
    );
    expect(reservedHeight(tree)).toBe(600);
    await act(async () => {});
    expect(Audienzz.getStickyConfig).toHaveBeenCalledWith('520');
    expect(reservedHeight(tree)).toBe(450);
  });

  it('lets a publisher height win over the ad config', async () => {
    const tree = render(
      <AudienzzReanimatedStickyAdWrapper scrollY={scrollY} adConfigId="520" maxHeight={300}>
        {React.createElement('Ad')}
      </AudienzzReanimatedStickyAdWrapper>
    );
    await act(async () => {});
    expect(reservedHeight(tree)).toBe(300);
  });
});

describe('optional Reanimated dependency', () => {
  // Apps without Reanimated import `audienzz`; only `audienzz/reanimated` may load it.
  it('is imported only under src/reanimated', () => {
    const src = path.join(__dirname, '..');
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (!['__tests__', 'reanimated'].includes(entry.name)) walk(full);
        } else if (/\.(ts|tsx)$/.test(entry.name)) {
          if (/from ['"]react-native-reanimated['"]|require\(['"]react-native-reanimated/.test(
            fs.readFileSync(full, 'utf8')
          )) {
            offenders.push(path.relative(src, full));
          }
        }
      }
    };
    walk(src);
    expect(offenders).toEqual([]);
  });

  it('is an optional peer dependency, and the subpath entry ships', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '../../package.json'), 'utf8'));
    expect(pkg.peerDependenciesMeta['react-native-reanimated'].optional).toBe(true);
    expect(pkg.files).toContain('reanimated');
    const entry = JSON.parse(
      fs.readFileSync(path.join(__dirname, '../../reanimated/package.json'), 'utf8')
    );
    expect(entry['react-native']).toBe('../src/reanimated/index');
  });
});
