import React, { useRef, useState } from 'react';
import {
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { AnchorBanner } from 'audienzz';
import { REMOTE_CONFIG } from '../remoteConfig';

type Control = 'collapse' | 'close' | 'none';
const CONTROLS: Control[] = ['collapse', 'close', 'none'];

const BRAND = {
  background: { light: '#FFF4E5', dark: '#2B1D0E' },
  hairline: { light: '#E30613' },
  tab: { light: '#E30613', dark: '#B00510' },
  icon: { light: '#FFFFFF' },
};

/**
 * An anchor docked to the bottom (or top) of the screen. The list is laid out inside the safe area,
 * so it ends above the anchor on iOS; on Android the app's root view shrinks instead.
 *
 * "Inline" shows the other mode: the anchor is a normal view above the app's own tab bar (a
 * stand-in here) and takes space in the layout.
 */
export default function AnchorExample({ onBack }: { onBack: () => void }) {
  const anchor = useRef<AnchorBanner>(null);
  const [control, setControl] = useState<Control>('collapse');
  const [top, setTop] = useState(false);
  const [branded, setBranded] = useState(false);
  const [inline, setInline] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [log, setLog] = useState<string[]>([]);
  const add = (line: string) => {
    console.log(`[AnchorExample] ${line}`);
    setLog((l) => [line, ...l].slice(0, 6));
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <TouchableOpacity style={styles.back} onPress={onBack}>
        <Text style={styles.backText}>← Back</Text>
      </TouchableOpacity>
      <View style={styles.controls}>
        <Button
          label={`Control: ${control}`}
          onPress={() =>
            setControl(
              CONTROLS[(CONTROLS.indexOf(control) + 1) % CONTROLS.length]!
            )
          }
        />
        <Button label={top ? 'Top' : 'Bottom'} onPress={() => setTop(!top)} />
        <Button
          label={branded ? 'Brand colors' : 'Default colors'}
          onPress={() => setBranded(!branded)}
        />
        <Button
          label={collapsed ? 'Expand' : 'Collapse'}
          onPress={() => anchor.current?.setCollapsed(!collapsed)}
        />
        <Button
          label={inline ? 'Inline' : 'Docked'}
          onPress={() => setInline(!inline)}
        />
      </View>
      {log.map((line, i) => (
        <Text key={i} style={styles.log}>
          {line}
        </Text>
      ))}
      <ScrollView style={styles.list}>
        {Array.from({ length: 30 }, (_, i) => (
          <View key={i} style={styles.row}>
            <Text>Article {i + 1}: Lorem ipsum dolor sit amet</Text>
          </View>
        ))}
        <Text style={styles.end}>— end of list —</Text>
      </ScrollView>
      <AnchorBanner
        ref={anchor}
        inline={inline}
        onInlineHeightChanged={(h) => add(`inline height ${Math.round(h)}`)}
        adConfigId={REMOTE_CONFIG.anchorBannerId}
        controlStyle={control}
        position={top ? 'top' : 'bottom'}
        colors={branded ? BRAND : undefined}
        onAdLoaded={(size) => add(`loaded ${size.width}x${size.height}`)}
        onAdFailedToLoad={(e) => add(`failed ${e.code} ${e.message}`)}
        onAdSizeChanged={(size) => add(`size ${size.width}x${size.height}`)}
        onCollapseChanged={(c) => {
          setCollapsed(c);
          add(`collapsed=${c}`);
        }}
        onClose={() => add('closed for this session')}
      />
      {inline && (
        <View style={styles.tabBar}>
          <Text style={styles.tabBarText}>App tab bar</Text>
        </View>
      )}
    </SafeAreaView>
  );
}

function Button({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <TouchableOpacity style={styles.button} onPress={onPress}>
      <Text style={styles.buttonText}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#fff' },
  back: { padding: 12 },
  backText: { fontSize: 16, color: '#007AFF' },
  controls: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 8 },
  button: { backgroundColor: '#eef', borderRadius: 6, padding: 8, margin: 4 },
  buttonText: { fontSize: 13 },
  log: { fontSize: 11, color: '#555', paddingHorizontal: 12 },
  list: { flex: 1 },
  row: {
    height: 64,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: '#ccc',
  },
  end: { textAlign: 'center', padding: 16, color: '#999' },
  tabBar: {
    height: 56,
    backgroundColor: '#37474F',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBarText: { color: '#ECEFF1' },
});
