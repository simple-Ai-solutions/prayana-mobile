// The photos at the top of a hotel's page: swipe along, tap to open them full
// screen. Grey with a bed while they load, or when the hotel has none.
import React, { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { PhotoViewer } from '../ui/PhotoViewer';
import { Skeleton } from '../ui/Skeleton';
import { HotelPhoto } from './HotelBits';

export function Gallery({ images, name, height = 270 }: { images: string[] | null; name: string; height?: number }) {
  const { width } = useWindowDimensions();
  const [at, setAt] = useState(0);
  const [full, setFull] = useState(false);
  if (images === null) return <Skeleton height={height} radius={0} />;
  if (!images.length) return <HotelPhoto style={{ width, height }} iconSize={46} />;
  return (
    <View>
      <FlatList
        data={images}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(u, i) => `${i}-${u}`}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        initialNumToRender={1}
        windowSize={3}
        onMomentumScrollEnd={(e) => setAt(Math.round(e.nativeEvent.contentOffset.x / width))}
        renderItem={({ item, index }) => (
          <Pressable onPress={() => setFull(true)} accessibilityRole="imagebutton" accessibilityLabel={`Photo ${index + 1} of ${images.length} of ${name}. Open full screen`}>
            <HotelPhoto uri={item} style={{ width, height }} iconSize={46} />
          </Pressable>
        )}
      />
      {images.length > 1 ? (
        <View style={s.count} pointerEvents="none"><Text style={s.countText}>{Math.min(at, images.length - 1) + 1} / {images.length}</Text></View>
      ) : null}
      <PhotoViewer visible={full} images={images} initialIndex={Math.min(at, images.length - 1)} onClose={() => setFull(false)} />
    </View>
  );
}

const s = StyleSheet.create({
  count: { position: 'absolute', right: 14, bottom: 12, backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  countText: { color: '#fff', fontSize: 12, fontWeight: '700' },
});
