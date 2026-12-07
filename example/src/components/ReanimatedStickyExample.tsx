import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Animated, {
  useAnimatedRef,
  useAnimatedScrollHandler,
  useSharedValue,
} from 'react-native-reanimated';
import { FlashList } from '@shopify/flash-list';
import { AudienzzPage, RemoteConfigBanner, useAudienzzPage } from 'audienzz';
import { AudienzzReanimatedStickyAdWrapper } from '../../../src/reanimated';
import { REMOTE_CONFIG } from '../remoteConfig';

/**
 * `AudienzzReanimatedStickyAdWrapper` in a FlashList driven by Reanimated — the Le Temps setup.
 *
 * FlashList positions every cell absolutely, so a wrapper's `onLayout` y is relative to its cell
 * (≈ 0), not to the list content; the classic `AudienzzStickyAdWrapper` cannot work there. This
 * variant measures its on-screen position on the UI thread on every scroll frame instead.
 *
 * A fixed header sits above the list to show `viewportRef`: the sticky line is the list's top
 * edge, not the window's.
 */

type Item = { type: 'article'; id: string } | { type: 'ad'; id: string; slotKey: string };

const ITEMS: Item[] = Array.from({ length: 40 }, (_, i): Item =>
  i === 3 || i === 15 || i === 27
    ? { type: 'ad', id: `ad-${i}`, slotKey: `in-feed-${i}` }
    : { type: 'article', id: `article-${i}` }
);

// The demo placement also serves 300x600, which would fill a 600 pt area and leave nothing to stick.
const MAX_HEIGHT = 900;

// Reanimated's wrapper, not FlashList's own `AnimatedFlashList` (that one is for RN `Animated` and
// cannot take a Reanimated scroll handler).
const ReanimatedFlashList = Animated.createAnimatedComponent(FlashList<Item>);

function Article({ index }: { index: number }) {
  return (
    <View style={styles.article}>
      <Text style={styles.articleTitle}>Article {index}</Text>
      <Text style={styles.articleBody}>
        A teaser that is long enough to take two or three lines, like a list of news articles.
      </Text>
    </View>
  );
}

function Feed() {
  const page = useAudienzzPage();
  const scrollY = useSharedValue(0);
  const viewportRef = useAnimatedRef<Animated.View>();
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.value = event.contentOffset.y;
  });

  return (
    <Animated.View ref={viewportRef} style={styles.viewport} collapsable={false}>
      <ReanimatedFlashList
        data={ITEMS}
        estimatedItemSize={120}
        keyExtractor={(item: Item) => item.id}
        getItemType={(item: Item) => item.type}
        onScroll={onScroll}
        scrollEventThrottle={16}
        renderItem={({ item, index }: { item: Item; index: number }) =>
          item.type === 'ad' ? (
            <View style={styles.adCell}>
              <AudienzzReanimatedStickyAdWrapper
                scrollY={scrollY}
                viewportRef={viewportRef}
                maxHeight={MAX_HEIGHT}
                stickyTopOffset={0}
              >
                <Text style={styles.adLabel}>Advertisement</Text>
                {page?.isActive ? (
                  <RemoteConfigBanner
                    // key + slotKey: a recycled cell never hands this view to another slot, and
                    // a remount on this page stays the same slot.
                    key={item.slotKey}
                    slotKey={item.slotKey}
                    pageKey={page.page.id}
                    adConfigId={REMOTE_CONFIG.fixedBannerId}
                    style={styles.ad}
                  />
                ) : null}
              </AudienzzReanimatedStickyAdWrapper>
            </View>
          ) : (
            <Article index={index} />
          )
        }
      />
    </Animated.View>
  );
}

export default function ReanimatedStickyExample({ onBack }: { onBack: () => void }) {
  return (
    <AudienzzPage name="reanimated-sticky">
      <View style={styles.screen}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onBack}>
            <Text style={styles.back}>← Back</Text>
          </TouchableOpacity>
          <Text style={styles.title}>Sticky ad · FlashList + Reanimated</Text>
        </View>
        <Feed />
      </View>
    </AudienzzPage>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff', paddingTop: 60 },
  header: { height: 56, paddingHorizontal: 16, justifyContent: 'center', backgroundColor: '#1d3557' },
  back: { color: '#fff', fontSize: 14 },
  title: { color: '#fff', fontSize: 16, fontWeight: '600' },
  viewport: { flex: 1 },
  article: { padding: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#ccc' },
  articleTitle: { fontSize: 16, fontWeight: '600' },
  articleBody: { marginTop: 4, color: '#555' },
  adCell: { backgroundColor: '#f1f1f1', alignItems: 'center' },
  ad: { width: 300, height: 250 },
  adLabel: { width: 300, paddingVertical: 4, fontSize: 11, color: '#fff', backgroundColor: '#e63946', textAlign: 'center' },
});
