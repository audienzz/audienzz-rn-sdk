// Test harness: does a slot keep refreshing when the publisher "collapses" it?
// A = control (normal AudienzzBanner). B = collapsed after its first event (as a publisher would do
// on onAdFailedToLoad), in one of two ways:
//   'wrapper0'  – AudienzzBanner inside a View set to { height: 0, overflow: 'hidden' }
//   'adview1px' – RemoteConfigBanner whose own style height is set to 1
// Use a config with a short refresh (test config 46: 7 s) and watch the overlay counters and logcat
// (`AUDZ auction start … PERIODIC_REFRESH`, `refresh blocked by NOT_VISIBLE`).
// Findings 2026-11-23 (Pixel 10a, Android): 'wrapper0' -> mostly NOT_VISIBLE, refresh erratic;
// 'adview1px' -> the SDK resizes the view back to the creative on every fill, so it never stays at 1 px.
import React from 'react';
import { SafeAreaView, ScrollView, Text, View, StyleSheet, Pressable } from 'react-native';
import { AudienzzBanner, AudienzzPage, RemoteConfigBanner } from 'audienzz';
import { REMOTE_CONFIG } from '../remoteConfig';

/** Open this screen automatically after init (unattended runs). */
export const COLLAPSE_AUTORUN = false;
const COLLAPSE_MODE: 'wrapper0' | 'adview1px' = 'wrapper0';
const ROUTE_KEY = 'collapse';

type Stat = { loaded: number; failed: number; last: string; afterCollapse: number };
const t0 = Date.now();
const sec = () => ((Date.now() - t0) / 1000).toFixed(0);

function Slot({ id, collapse }: { id: string; collapse: boolean }) {
  const [s, setS] = React.useState<Stat>({ loaded: 0, failed: 0, last: '-', afterCollapse: 0 });
  const [collapsed, setCollapsed] = React.useState(false);
  const ev = (kind: 'loaded' | 'failed') => {
    setS((p) => ({
      ...p,
      [kind]: p[kind] + 1,
      last: `${kind}@${sec()}s`,
      afterCollapse: collapsed ? p.afterCollapse + 1 : p.afterCollapse,
    }));
    if (collapse) setCollapsed(true);
  };
  const label = collapse ? `(collapse after 1st event, ${COLLAPSE_MODE})` : '(control)';
  return (
    <View style={st.box}>
      <Text style={st.info}>
        {id} {label} | loaded {s.loaded} | failed {s.failed} | last {s.last} | events while
        collapsed {s.afterCollapse} | collapsed {collapsed ? 'yes' : 'no'}
      </Text>
      {collapse && COLLAPSE_MODE === 'adview1px' ? (
        <RemoteConfigBanner
          adConfigId={REMOTE_CONFIG.fixedBannerId}
          pageKey={ROUTE_KEY}
          style={{ width: '100%', height: collapsed ? 1 : 250 }}
          onAdLoaded={() => ev('loaded')}
          onAdFailedToLoad={() => ev('failed')}
        />
      ) : (
        <View style={collapse && collapsed ? st.collapsed : undefined}>
          <AudienzzBanner
            adConfigId={REMOTE_CONFIG.fixedBannerId}
            slotKey={id}
            placeholderHeight={250}
            onAdLoaded={() => ev('loaded')}
            onAdFailedToLoad={() => ev('failed')}
          />
        </View>
      )}
    </View>
  );
}

export default function CollapseTestExample({ onBack }: { onBack: () => void }) {
  const [, tick] = React.useState(0);
  React.useEffect(() => {
    const i = setInterval(() => tick((x) => x + 1), 1000);
    return () => clearInterval(i);
  }, []);
  return (
    <SafeAreaView style={st.safe}>
      <AudienzzPage name="collapse" route={{ key: ROUTE_KEY }}>
        <Pressable onPress={onBack}>
          <Text style={st.back}>← Back   t={sec()}s</Text>
        </Pressable>
        <ScrollView>
          <Slot id="A" collapse={false} />
          <Slot id="B" collapse />
          <Text style={st.info}>(content below B)</Text>
        </ScrollView>
      </AudienzzPage>
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#fff' },
  box: { borderWidth: 1, borderColor: '#ccc', margin: 4 },
  info: { fontSize: 12, padding: 4 },
  back: { fontSize: 16, padding: 8 },
  collapsed: { height: 0, overflow: 'hidden' },
});
