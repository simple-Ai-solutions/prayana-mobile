// The bottom navigation: a rounded bar floating just above the bottom edge,
// with the planner as a raised orange button in the middle.
//
// The bar is drawn inside the space the tab navigator reserves for it, with
// the page colour behind it, rather than laid over the screens. A bar laid
// over them would hide the bottom of every tab's content unless each screen
// padded for it; this way no screen has to change.
import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { LinearGradient } from 'expo-linear-gradient';
import { Sparkles } from 'lucide-react-native';
import { useTheme, fonts } from '@prayana/shared-ui';

const ORANGE = '#EA580C';
const CENTRE_ROUTE = 'create-trip';
const BAR_H = 64;
const FAB = 50;

export function FloatingTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { themeColors, isDarkMode } = useTheme();
  const inactive = isDarkMode ? '#8A8A96' : '#9CA3AF';

  return (
    <View
      style={[
        styles.wrap,
        { backgroundColor: themeColors.background, paddingBottom: Math.max(insets.bottom, 10) },
      ]}
    >
      <View
        style={[
          styles.bar,
          {
            backgroundColor: isDarkMode ? '#171821' : '#FFFFFF',
            borderColor: isDarkMode ? 'rgba(255,255,255,0.08)' : 'rgba(17,24,39,0.06)',
          },
        ]}
      >
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const focused = state.index === index;
          const label = typeof options.title === 'string' ? options.title : route.name;
          const color = focused ? ORANGE : inactive;

          const onPress = () => {
            const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) navigation.navigate(route.name, route.params);
          };
          const onLongPress = () => navigation.emit({ type: 'tabLongPress', target: route.key });

          if (route.name === CENTRE_ROUTE) {
            return (
              <Pressable
                key={route.key}
                onPress={onPress}
                onLongPress={onLongPress}
                style={styles.item}
                accessibilityRole="tab"
                accessibilityState={{ selected: focused }}
                accessibilityLabel={label}
              >
                {({ pressed }) => (
                  <>
                    <View style={[styles.fabRing, { backgroundColor: themeColors.background }, pressed && { transform: [{ scale: 0.94 }] }]}>
                      <LinearGradient colors={['#F97316', '#DC2626']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.fab}>
                        <Sparkles size={22} color="#fff" strokeWidth={2.2} />
                      </LinearGradient>
                    </View>
                    <Text style={[styles.label, { color }]} numberOfLines={1}>{label}</Text>
                  </>
                )}
              </Pressable>
            );
          }

          return (
            <Pressable
              key={route.key}
              onPress={onPress}
              onLongPress={onLongPress}
              style={({ pressed }) => [styles.item, pressed && { opacity: 0.6 }]}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={label}
            >
              {options.tabBarIcon?.({ focused, color, size: 22 })}
              <Text style={[styles.label, { color }]} numberOfLines={1}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Room on top for the raised planner button, so it never pokes out of the
  // tab bar's own space (where it could not be tapped on Android).
  wrap: { paddingHorizontal: 16, paddingTop: 16 },
  bar: {
    height: BAR_H,
    borderRadius: BAR_H / 2,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    ...Platform.select({
      ios: { shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 16, shadowOffset: { width: 0, height: 6 } },
      android: { elevation: 10 },
    }),
  },
  item: { flex: 1, height: BAR_H, alignItems: 'center', justifyContent: 'center' },
  // Full slot width: left to size itself, Android measured the label too
  // narrow and cut even "Me" down to an ellipsis.
  label: { alignSelf: 'stretch', textAlign: 'center', fontSize: 11, fontFamily: fonts.semibold, marginTop: 1 },
  // The planner button sits half above the bar, ringed in the page colour so
  // it reads as cut out of the bar's edge.
  fabRing: {
    width: FAB + 8, height: FAB + 8, borderRadius: (FAB + 8) / 2,
    alignItems: 'center', justifyContent: 'center', marginTop: -22,
  },
  fab: {
    width: FAB, height: FAB, borderRadius: FAB / 2, alignItems: 'center', justifyContent: 'center',
    ...Platform.select({
      ios: { shadowColor: ORANGE, shadowOpacity: 0.45, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
      android: { elevation: 6 },
    }),
  },
});
