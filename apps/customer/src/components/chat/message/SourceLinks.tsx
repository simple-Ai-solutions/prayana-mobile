import React from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useIsha } from '../ishaTheme';
import type { Source } from '../types';

/** "example.com" from a page's title or address, for a short label. */
function siteName(s: Source): string {
  const title = (s.title || '').trim();
  if (title && !/\s/.test(title) && title.includes('.')) return title.replace(/^www\./, '');
  if (title) return title.length > 28 ? `${title.slice(0, 27)}…` : title;
  const host = /^https?:\/\/([^/]+)/i.exec(s.url)?.[1] || s.url;
  return host.replace(/^www\./, '');
}

/** The web pages an answer from Google Search drew on, each one tap to open. */
export default function SourceLinks({ sources }: { sources: Source[] }) {
  const t = useIsha();
  const list = sources.filter((s) => /^https?:\/\//i.test(s.url)).slice(0, 4);
  if (!list.length) return null;
  return (
    <View style={styles.row} accessibilityLabel="Sources">
      <Text style={[styles.label, { color: t.faint }]}>Sources</Text>
      {list.map((s) => (
        <Pressable
          key={s.url}
          onPress={() => Linking.openURL(s.url).catch(() => {})}
          accessibilityRole="link"
          accessibilityLabel={`Open ${siteName(s)}`}
          hitSlop={4}
          style={({ pressed }) => [
            styles.chip,
            { borderColor: t.border, backgroundColor: pressed ? t.sunken : 'transparent' },
          ]}
        >
          <Text numberOfLines={1} style={[styles.chipText, { color: t.muted }]}>
            {siteName(s)}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 6 },
  label: { fontSize: 12, fontWeight: '600', marginRight: 2 },
  chip: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
    maxWidth: 180,
  },
  chipText: { fontSize: 12 },
});
