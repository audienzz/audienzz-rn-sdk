/**
 * STRESS FEED — test harness for scroll stutter with many ad slots and a deep view hierarchy.
 *
 * A long feed with a deep view hierarchy (like a publisher home feed with many block types) and
 * N managed ad slots, plus a debug overlay and a fixed-speed auto-scroll so runs are comparable
 * (SDK 0.6.2 vs 0.6.4, ads on vs off, shallow vs deep tree).
 *
 * What the overlay measures:
 *  - JS FPS (requestAnimationFrame on the JS thread): avg over the last second, min, and the
 *    number of long frames (> 50 ms) since the last reset. Main-thread work (OMID tree walker,
 *    SDK visibility KVO, layout) delays these frames too, so it is a usable proxy. For the real UI
 *    thread use the RN Perf Monitor (dev menu) or Xcode Instruments (Time Profiler).
 *  - Slots: mounted / loaded / failed / currently visible (FlatList viewability) and the total
 *    number of loads (onAdLoaded, includes refreshes).
 */
import React from 'react';
import {
  FlatList,
  ScrollView,
  SafeAreaView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import type { ViewToken } from 'react-native';
import { AudienzzBanner, AudienzzPage, RemoteConfigBanner } from 'audienzz';
import { REMOTE_CONFIG } from '../remoteConfig';

// Placements come from REMOTE_CONFIG.stressIds in remoteConfig.ts. The SDK allows the same
// adConfigId several times on one page; slotKey keeps them apart.
// RUN_CONFIG_ONLY: restrict all slots to one adConfigId (null = cycle through stressIds).
const RUN_CONFIG_ONLY: string | null = null;
const AD_CONFIG_IDS: readonly string[] = RUN_CONFIG_ONLY ? [RUN_CONFIG_ONLY] : REMOTE_CONFIG.stressIds;
const FEED_ITEMS = 120;
const DEPTHS = [0, 4, 12, 24] as const;
const SLOT_COUNTS = [0, 5, 10, 20] as const;
const SPEEDS = [800, 2000, 4000] as const; // px per second
const ROUTE_KEY = 'stress';

// Automation for unattended runs: open this screen on launch, auto-scroll, and log every
// slot height change to the Metro console ("[Stress] ..."). LIST_MODE swaps FlatList for a plain
// ScrollView to rule the virtualized list in or out.
export const STRESS_AUTORUN = false;
const LIST_MODE: 'flat' | 'scroll' = 'flat';
// BANNER_MODE: 'managed' = <AudienzzBanner> (height '100%' inside a minHeight reserve);
// 'numeric' = <RemoteConfigBanner style={{width:300,height:250}}> like TestScreenExample.
const BANNER_MODE: 'managed' | 'numeric' = 'managed';
const RUN_DEPTH: (typeof DEPTHS)[number] = 12;
const RUN_SLOTS: (typeof SLOT_COUNTS)[number] = 10;

type Item =
  | { kind: 'ad'; key: string; slot: number; configId: string }
  | { kind: 'teaser' | 'gallery' | 'list'; key: string; index: number };

function buildItems(slotCount: number): Item[] {
  const items: Item[] = [];
  // Spread the ad slots evenly through the feed (first one after a few teasers).
  const every = slotCount > 0 ? Math.floor(FEED_ITEMS / slotCount) : Infinity;
  let slot = 0;
  for (let i = 0; i < FEED_ITEMS; i++) {
    if (slot < slotCount && i % every === 3) {
      items.push({
        kind: 'ad',
        key: `ad-${slot}`,
        slot,
        configId: AD_CONFIG_IDS[slot % AD_CONFIG_IDS.length]!,
      });
      slot++;
    }
    const kinds = ['teaser', 'gallery', 'list'] as const;
    items.push({ kind: kinds[i % 3]!, key: `c-${i}`, index: i });
  }
  return items;
}

/** Wraps children in `depth` nested Views — the tree OMID walks every 200 ms. */
const Nest = React.memo(function Nest({
  depth,
  children,
}: {
  depth: number;
  children: React.ReactNode;
}) {
  let node = children;
  for (let d = 0; d < depth; d++) {
    node = (
      <View style={d % 2 ? styles.nestA : styles.nestB} collapsable={false}>
        {node}
      </View>
    );
  }
  return <>{node}</>;
});

const ContentBlock = React.memo(function ContentBlock({
  item,
  depth,
}: {
  item: Extract<Item, { index: number }>;
  depth: number;
}) {
  if (item.kind === 'gallery') {
    return (
      <Nest depth={depth}>
        <Text style={styles.blockLabel}>#{item.index + 1} Galerie</Text>
        <View style={styles.galleryRow}>
          {[0, 1, 2, 3].map((n) => (
            <Nest key={n} depth={Math.max(1, depth / 4)}>
              <View style={[styles.thumb, { backgroundColor: COLORS[(item.index + n) % COLORS.length] }]} />
            </Nest>
          ))}
        </View>
      </Nest>
    );
  }
  if (item.kind === 'list') {
    return (
      <Nest depth={depth}>
        <Text style={styles.blockLabel}>#{item.index + 1} Liste</Text>
        {[0, 1, 2, 3, 4].map((n) => (
          <Nest key={n} depth={Math.max(1, depth / 4)}>
            <Text style={styles.listLine}>
              {item.index}.{n} Lorem ipsum dolor sit amet, consectetur adipiscing elit
            </Text>
          </Nest>
        ))}
      </Nest>
    );
  }
  return (
    <Nest depth={depth}>
      <View style={styles.teaser}>
        <View style={[styles.teaserImage, { backgroundColor: COLORS[item.index % COLORS.length] }]} />
        <View style={styles.teaserText}>
          <Text style={styles.kicker}>#{item.index + 1} · RUBRIK</Text>
          <Text style={styles.headline} numberOfLines={3}>
            Headline {item.index}: Sed ut perspiciatis unde omnis iste natus error sit voluptatem
          </Text>
          <Text style={styles.meta}>vor {item.index} Min.</Text>
        </View>
      </View>
    </Nest>
  );
});

const COLORS = ['#cfd8dc', '#b0bec5', '#d7ccc8', '#c5cae9', '#c8e6c9', '#ffe0b2'];

type Stats = {
  mounted: Set<number>;
  loaded: Set<number>;
  failed: Set<number>;
  loads: number;
  /** Laid-out height of each slot (RN view) and the last size the SDK reported for its ad. */
  heights: Map<number, number>;
  adSizes: Map<number, string>;
};

// Time of the most recent onAdLoaded, so long frames right after an ad render can be attributed.
const adTiming = { lastLoadAt: -Infinity };
const HITCH_MS = 50;
const AFTER_AD_WINDOW_MS = 1000;

function useJsFps() {
  const [fps, setFps] = React.useState({ avg: 0, min: 0, long: 0, afterAd: 0, worst: 0 });
  const longRef = React.useRef(0);
  const afterAdRef = React.useRef(0);
  const worstRef = React.useRef(0);
  React.useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let windowStart = last;
    let frames = 0;
    let min = 60;
    const tick = (now: number) => {
      const dt = now - last;
      last = now;
      frames++;
      if (dt > HITCH_MS) {
        longRef.current++;
        if (now - adTiming.lastLoadAt < AFTER_AD_WINDOW_MS) afterAdRef.current++;
      }
      worstRef.current = Math.max(worstRef.current, dt);
      if (dt > 0) min = Math.min(min, 1000 / dt);
      if (now - windowStart >= 1000) {
        setFps({
          avg: Math.round((frames * 1000) / (now - windowStart)),
          min: Math.round(min),
          long: longRef.current,
          afterAd: afterAdRef.current,
          worst: Math.round(worstRef.current),
        });
        frames = 0;
        min = 60;
        windowStart = now;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  const reset = React.useCallback(() => {
    longRef.current = 0;
    afterAdRef.current = 0;
    worstRef.current = 0;
  }, []);
  return { fps, reset };
}

export default function StressFeedExample({ onBack }: { onBack: () => void }) {
  const [depth, setDepth] = React.useState<(typeof DEPTHS)[number]>(RUN_DEPTH);
  const [slotCount, setSlotCount] = React.useState<(typeof SLOT_COUNTS)[number]>(RUN_SLOTS);
  const [speed, setSpeed] = React.useState<(typeof SPEEDS)[number]>(800);
  const [overlayOpen, setOverlayOpen] = React.useState(true);
  const [controlsOpen, setControlsOpen] = React.useState(false);
  const [position, setPosition] = React.useState({ first: 0, last: 0 });
  const [autoScroll, setAutoScroll] = React.useState(STRESS_AUTORUN);
  // Remounting the list (new key) gives every run a fresh set of slots.
  const [runId, setRunId] = React.useState(0);

  const items = React.useMemo(() => buildItems(slotCount), [slotCount]);
  const listRef = React.useRef<FlatList<Item>>(null);
  const scrollRef = React.useRef<ScrollView>(null);
  const offsetRef = React.useRef(0);
  const contentHeightRef = React.useRef(0);
  const viewportRef = React.useRef(0);
  const directionRef = React.useRef(1);

  const statsRef = React.useRef<Stats>({ mounted: new Set(), loaded: new Set(), failed: new Set(), loads: 0, heights: new Map(), adSizes: new Map() });
  const [visibleSlots, setVisibleSlots] = React.useState<number[]>([]);
  const [, force] = React.useReducer((x: number) => x + 1, 0);
  const { fps, reset: resetFps } = useJsFps();

  // Refresh the overlay counters twice per second instead of on every event.
  React.useEffect(() => {
    const t = setInterval(force, 500);
    return () => clearInterval(t);
  }, []);

  const restart = React.useCallback(() => {
    statsRef.current = { mounted: new Set(), loaded: new Set(), failed: new Set(), loads: 0, heights: new Map(), adSizes: new Map() };
    offsetRef.current = 0;
    resetFps();
    setRunId((r) => r + 1);
  }, [resetFps]);

  // Fixed-speed auto-scroll, bouncing between top and bottom, so runs are comparable.
  React.useEffect(() => {
    if (!autoScroll) return;
    let raf = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      const max = Math.max(0, contentHeightRef.current - viewportRef.current);
      let next = offsetRef.current + directionRef.current * speed * dt;
      if (next >= max) {
        next = max;
        directionRef.current = -1;
      } else if (next <= 0) {
        next = 0;
        directionRef.current = 1;
      }
      offsetRef.current = next;
      if (LIST_MODE === 'scroll') scrollRef.current?.scrollTo({ y: next, animated: false });
      else listRef.current?.scrollToOffset({ offset: next, animated: false });
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [autoScroll, speed]);

  const onViewableItemsChanged = React.useRef(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    const idx = viewableItems.map((v) => v.index ?? 0);
    if (idx.length) setPosition({ first: Math.min(...idx), last: Math.max(...idx) });
    setVisibleSlots(
      viewableItems
        .map((v) => v.item as Item)
        .filter((i): i is Extract<Item, { kind: 'ad' }> => i.kind === 'ad')
        .map((i) => i.slot)
    );
  }).current;

  const renderItem = React.useCallback(
    ({ item }: { item: Item }) => {
      if (item.kind === 'ad') {
        return (
          <Nest depth={depth}>
            <AdSlot item={item} stats={statsRef.current} />
          </Nest>
        );
      }
      return <ContentBlock item={item} depth={depth} />;
    },
    [depth]
  );

  const s = statsRef.current;
  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack} style={styles.headerButton}>
          <Text style={styles.headerButtonText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Stress feed</Text>
        <TouchableOpacity onPress={() => setOverlayOpen((o) => !o)} style={styles.headerButton}>
          <Text style={styles.headerButtonText}>{overlayOpen ? 'Hide' : 'Debug'}</Text>
        </TouchableOpacity>
      </View>

      <AudienzzPage name="stress" route={{ key: ROUTE_KEY }}>
        {LIST_MODE === 'scroll' ? (
          <ScrollView
            key={`run-${runId}-${slotCount}-${depth}-scroll`}
            ref={scrollRef}
            onScroll={(e) => {
              if (!autoScroll) offsetRef.current = e.nativeEvent.contentOffset.y;
            }}
            scrollEventThrottle={16}
            onContentSizeChange={(_, h) => (contentHeightRef.current = h)}
            onLayout={(e) => (viewportRef.current = e.nativeEvent.layout.height)}
          >
            <Text style={styles.edge}>▼ TOP OF FEED (ScrollView) · {items.length} items</Text>
            {items.map((item) => (
              <React.Fragment key={item.key}>{renderItem({ item })}</React.Fragment>
            ))}
            <Text style={styles.edge}>■ END OF FEED</Text>
          </ScrollView>
        ) : (
        <FlatList
          key={`run-${runId}-${slotCount}-${depth}`}
          ref={listRef}
          data={items}
          keyExtractor={(i) => i.key}
          renderItem={renderItem}
          onScroll={(e) => {
            if (!autoScroll) offsetRef.current = e.nativeEvent.contentOffset.y;
          }}
          scrollEventThrottle={16}
          onContentSizeChange={(_, h) => (contentHeightRef.current = h)}
          onLayout={(e) => (viewportRef.current = e.nativeEvent.layout.height)}
          onViewableItemsChanged={onViewableItemsChanged}
          viewabilityConfig={{ itemVisiblePercentThreshold: 1 }}
          // Publisher-like defaults: virtualized, but no clipping tricks.
          windowSize={11}
          initialNumToRender={6}
          ListHeaderComponent={<Text style={styles.edge}>▼ TOP OF FEED · {items.length} items · {slotCount} ad slots</Text>}
          ListFooterComponent={<Text style={styles.edge}>■ END OF FEED</Text>}
        />
        )}
      </AudienzzPage>

      {overlayOpen && (
        <View style={styles.overlay} pointerEvents="box-none">
          <Text style={[styles.overlayBig, fps.avg < 50 && styles.bad]}>
            JS {fps.avg} fps · min {fps.min} · worst {fps.worst} ms
          </Text>
          <Text style={[styles.overlayText, fps.afterAd > 0 && styles.warn]}>
            Long frames (&gt;{HITCH_MS} ms): {fps.long} · within 1 s after an ad load: {fps.afterAd}
          </Text>
          <Text style={styles.overlayText}>
            Position: item {position.first + 1}–{position.last + 1} / {items.length} (
            {Math.round(((position.last + 1) / Math.max(1, items.length)) * 100)}%)
          </Text>
          <Text style={styles.overlayText}>
            Slots {slotCount}: mounted {s.mounted.size} · loaded {s.loaded.size} · failed {s.failed.size}
          </Text>
          <Text style={styles.overlayText}>
            Visible now: {visibleSlots.length ? visibleSlots.map((v) => v + 1).join(', ') : '–'} · loads total {s.loads}
          </Text>
          <Text style={styles.tableHead}>slot cfg   height   ad        </Text>
          {Array.from({ length: slotCount }, (_, v) => {
            const h = Math.round(s.heights.get(v) ?? 0);
            const ad = s.adSizes.get(v) ?? '–';
            const adH = Number(ad.split('x')[1] ?? 0);
            // Markers + padding add ~75 pt; before load the reserve is 250.
            const oversized = h > Math.max(adH, 250) + 120;
            const cfg = items.find((i) => i.kind === 'ad' && i.slot === v) as Extract<Item, { kind: 'ad' }> | undefined;
            return (
              <Text key={v} style={[styles.tableRow, oversized && styles.bad, visibleSlots.includes(v) && styles.rowVisible]}>
                {String(v + 1).padStart(2)}  {String(cfg?.configId ?? '').padEnd(4)} {String(h || '-').padStart(6)}  {ad.padEnd(9)}{s.loaded.has(v) ? ' ✓' : ''}{oversized ? ' ⚠' : ''}
              </Text>
            );
          })}
          <Text style={styles.overlayText}>
            Depth {depth} · {speed} px/s · auto {autoScroll ? 'on' : 'off'} · pub {REMOTE_CONFIG.publisherId}
          </Text>
          <View style={styles.row}>
            <Text style={styles.overlayText}>Auto-scroll</Text>
            <Switch value={autoScroll} onValueChange={setAutoScroll} />
            <TouchableOpacity onPress={restart} style={styles.chip}>
              <Text style={styles.chipText}>Restart run</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setControlsOpen((o) => !o)} style={styles.chip}>
              <Text style={styles.chipText}>{controlsOpen ? 'Less ▾' : 'Settings ▸'}</Text>
            </TouchableOpacity>
          </View>

          {controlsOpen && (<>
          <Chooser label="Depth" values={DEPTHS} value={depth} onChange={(v) => { setDepth(v); restart(); }} />
          <Chooser label="Slots" values={SLOT_COUNTS} value={slotCount} onChange={(v) => { setSlotCount(v); restart(); }} />
          <Chooser label="px/s" values={SPEEDS} value={speed} onChange={(v) => setSpeed(v as typeof speed)} />
          </>)}
        </View>
      )}
    </SafeAreaView>
  );
}

const AdSlot = React.memo(function AdSlot({
  item,
  stats,
}: {
  item: Extract<Item, { kind: 'ad' }>;
  stats: Stats;
}) {
  React.useEffect(() => {
    stats.mounted.add(item.slot);
    return () => {
      stats.mounted.delete(item.slot);
    };
  }, [item.slot, stats]);
  return (
    <View
      style={styles.adWrap}
      onLayout={(e) => {
        const h = Math.round(e.nativeEvent.layout.height);
        if (Math.round(stats.heights.get(item.slot) ?? -1) !== h) {
          console.log(`[Stress] slot ${item.slot + 1} (config ${item.configId}) height ${h} ad ${stats.adSizes.get(item.slot) ?? '-'} t=${Math.round(performance.now())}`);
        }
        stats.heights.set(item.slot, h);
      }}
    >
      <Text style={styles.adMarker}>
        ▼ AD SLOT {item.slot + 1} START · config {item.configId}
      </Text>
      {BANNER_MODE === 'managed' ? (
      <AudienzzBanner
        adConfigId={item.configId}
        slotKey={`stress-${item.slot}`}
        placeholderHeight={250}
        onAdLoaded={(size) => {
          adTiming.lastLoadAt = performance.now();
          if (size) stats.adSizes.set(item.slot, `${Math.round(size.width)}x${Math.round(size.height)}`);
          console.log(`[Stress] slot ${item.slot + 1} loaded ad ${stats.adSizes.get(item.slot)} t=${Math.round(performance.now())}`);
          stats.loaded.add(item.slot);
          stats.failed.delete(item.slot);
          stats.loads++;
        }}
        onAdFailedToLoad={() => {
          stats.failed.add(item.slot);
        }}
      />
      ) : (
      <RemoteConfigBanner
        adConfigId={item.configId}
        style={styles.numericBanner}
        onAdLoaded={(size) => {
          adTiming.lastLoadAt = performance.now();
          if (size) stats.adSizes.set(item.slot, `${Math.round(size.width)}x${Math.round(size.height)}`);
          console.log(`[Stress] slot ${item.slot + 1} loaded ad ${stats.adSizes.get(item.slot)} t=${Math.round(performance.now())}`);
          stats.loaded.add(item.slot);
          stats.failed.delete(item.slot);
          stats.loads++;
        }}
        onAdFailedToLoad={() => {
          stats.failed.add(item.slot);
        }}
      />
      )}
      <Text style={styles.adMarker}>▲ AD SLOT {item.slot + 1} END</Text>
    </View>
  );
});

function Chooser<T extends number>({
  label,
  values,
  value,
  onChange,
}: {
  label: string;
  values: readonly T[];
  value: T;
  onChange(v: T): void;
}) {
  return (
    <View style={styles.row}>
      <Text style={styles.overlayText}>{label}</Text>
      {values.map((v) => (
        <TouchableOpacity key={v} onPress={() => onChange(v)} style={[styles.chip, v === value && styles.chipOn]}>
          <Text style={[styles.chipText, v === value && styles.chipTextOn]}>{v}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#fff' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F5F5F5',
  },
  headerButton: { paddingHorizontal: 16, paddingVertical: 12 },
  headerButtonText: { fontSize: 16, color: '#1565C0', fontWeight: '600' },
  headerTitle: { fontSize: 16, fontWeight: '700' },
  nestA: { paddingHorizontal: 0.5 },
  nestB: { paddingVertical: 0.5 },
  teaser: { flexDirection: 'row', padding: 12, borderBottomWidth: 1, borderColor: '#eee' },
  teaserImage: { width: 110, height: 80, borderRadius: 4 },
  teaserText: { flex: 1, marginLeft: 12 },
  kicker: { fontSize: 11, color: '#c62828', fontWeight: '700' },
  headline: { fontSize: 16, fontWeight: '700', color: '#111', marginTop: 2 },
  meta: { fontSize: 11, color: '#777', marginTop: 4 },
  galleryRow: { flexDirection: 'row', padding: 12, gap: 6 },
  thumb: { width: 80, height: 80, borderRadius: 4 },
  listLine: { fontSize: 13, color: '#333', paddingHorizontal: 12, paddingVertical: 3 },
  adWrap: { alignItems: 'center', paddingVertical: 12, backgroundColor: '#fafafa' },
  adMarker: {
    alignSelf: 'stretch',
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '700',
    color: '#fff',
    backgroundColor: '#ef6c00',
    paddingVertical: 3,
    marginVertical: 4,
  },
  overlay: {
    position: 'absolute',
    left: 8,
    right: 8,
    bottom: 24,
    padding: 8,
    borderRadius: 10,
    backgroundColor: 'rgba(0,0,0,0.78)',
  },
  overlayBig: { color: '#7CFC00', fontSize: 16, fontWeight: '700', fontVariant: ['tabular-nums'] },
  bad: { color: '#FF5252' },
  warn: { color: '#FFD54F' },
  numericBanner: { width: 300, height: 250 },
  tableHead: { color: '#aaa', fontSize: 10, marginTop: 4, fontFamily: 'Menlo' },
  tableRow: { color: '#fff', fontSize: 10, fontFamily: 'Menlo', lineHeight: 13 },
  rowVisible: { backgroundColor: 'rgba(21,101,192,0.6)' },
  edge: { textAlign: 'center', padding: 24, fontSize: 13, fontWeight: '700', color: '#fff', backgroundColor: '#37474f' },
  blockLabel: { fontSize: 11, fontWeight: '700', color: '#1565C0', paddingHorizontal: 12, paddingTop: 8 },
  overlayText: { color: '#fff', fontSize: 12, marginTop: 2, fontVariant: ['tabular-nums'] },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6, flexWrap: 'wrap' },
  chip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, backgroundColor: '#444' },
  chipOn: { backgroundColor: '#1565C0' },
  chipText: { color: '#ddd', fontSize: 12 },
  chipTextOn: { color: '#fff', fontWeight: '700' },
});
