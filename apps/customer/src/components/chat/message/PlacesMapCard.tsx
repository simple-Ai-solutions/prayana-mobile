// Every place in Isha's reply on one map, numbered: the same numbers sit next
// to the names in her text and on the place cards below. The map holds still
// (it mustn't take over the chat's scroll); "Route in Maps" opens Google Maps
// through the places in order, and each name opens that place there.
import React, { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import { useIsha } from '../ishaTheme';
import { regionFor, type NumberedPlace } from '../placeNumbers';

export function NumberPin({ n, ink, onInk, size = 24 }: { n: number; ink: string; onInk: string; size?: number }) {
  return (
    <View style={[pin.dot, { width: size, height: size, borderRadius: size / 2, backgroundColor: ink, borderColor: onInk }]}>
      <Text style={[pin.text, { color: onInk, fontSize: size * 0.5 }]}>{n}</Text>
    </View>
  );
}

const q = encodeURIComponent;
const placeUrl = (x: NumberedPlace) =>
  `https://www.google.com/maps/search/?api=1&query=${q([x.place.name, x.place.city].filter(Boolean).join(', '))}`;
function routeUrl(list: NumberedPlace[]) {
  const pts = list.map((x) => `${x.lat},${x.lng}`);
  const mid = pts.slice(1, -1).join('%7C');
  return `https://www.google.com/maps/dir/?api=1&origin=${pts[0]}&destination=${pts[pts.length - 1]}${mid ? `&waypoints=${mid}` : ''}`;
}

export default function PlacesMapCard({ places }: { places: NumberedPlace[] }) {
  const t = useIsha();
  // The lite map draws each pin once, from a snapshot: let the numbers render
  // first, then stop redrawing them
  const [drawing, setDrawing] = useState(true);
  useEffect(() => {
    const id = setTimeout(() => setDrawing(false), 1500);
    return () => clearTimeout(id);
  }, []);
  if (places.length < 2) return null;
  const open = (url: string) => Linking.openURL(url).catch(() => {});

  return (
    <View style={[styles.card, { borderColor: t.border, backgroundColor: t.surface }]}>
      <Pressable onPress={() => open(routeUrl(places))} accessibilityRole="button" accessibilityLabel={`Route through ${places.length} places in Google Maps`}>
        <View pointerEvents="none">
          <MapView
            provider={PROVIDER_GOOGLE}
            style={styles.map}
            initialRegion={regionFor(places)}
            liteMode
            scrollEnabled={false}
            zoomEnabled={false}
            rotateEnabled={false}
            pitchEnabled={false}
            toolbarEnabled={false}
          >
            {places.map((x) => (
              <Marker key={`${x.n}-${x.lat}`} coordinate={{ latitude: x.lat, longitude: x.lng }} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={drawing}>
                <NumberPin n={x.n} ink={t.ink} onInk={t.onInk} />
              </Marker>
            ))}
          </MapView>
        </View>
        <View style={styles.openMaps}>
          <Ionicons name="navigate-outline" size={12} color="#fff" />
          <Text style={styles.openMapsText}>Route in Maps</Text>
        </View>
      </Pressable>
      <View style={styles.names}>
        {places.map((x) => (
          <Pressable
            key={x.n}
            onPress={() => open(placeUrl(x))}
            accessibilityRole="link"
            accessibilityLabel={`${x.n}. ${x.place.name}, open in Google Maps`}
            style={({ pressed }) => [styles.name, { borderColor: t.border }, pressed && { backgroundColor: t.surfaceMuted }]}
          >
            <NumberPin n={x.n} ink={t.ink} onInk={t.onInk} size={18} />
            <Text style={[styles.nameText, { color: t.text }]} numberOfLines={1}>
              {x.place.name}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const pin = StyleSheet.create({
  dot: { alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
  text: { fontWeight: '800', includeFontPadding: false },
});

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 16, overflow: 'hidden' },
  map: { width: '100%', height: 190 },
  openMaps: { position: 'absolute', top: 8, left: 8, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(0,0,0,0.7)', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  openMapsText: { color: '#fff', fontSize: 11, fontWeight: '600' },
  names: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, padding: 10 },
  name: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 999, paddingLeft: 4, paddingRight: 10, height: 28, maxWidth: '100%' },
  nameText: { fontSize: 12.5, fontWeight: '600', flexShrink: 1 },
});
