// The bottom navigation: a white rounded bar floating above the bottom edge.
// Each tab shows its icon with its name underneath; the open tab's icon sits in
// a dark teal pill, and the planner is a teal circle in the middle that rises
// above the bar (the 2026-12-12 look, matching home).
//
// The bar is drawn inside the space the tab navigator reserves for it, with
// the page colour behind it, rather than laid over the screens. A bar laid
// over them would hide the bottom of every tab's content unless each screen
// padded for it; this way no screen has to change.
import React, { useEffect, useRef } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { LinearGradient } from 'expo-linear-gradient';
import { Sparkles } from 'lucide-react-native';
import { fonts, useTheme } from '@prayana/shared-ui';

const CENTRE_ROUTE = 'create-trip';
const BAR_H = 70;
const PILL_W = 54; // the pill behind the open tab's icon
const PILL_H = 32;
const FAB = 52;
// Shorter, plainer names under the icons than the screen titles.
const SHORT: Record<string, string> = { index: 'Home', explore: 'Explore', 'create-trip': 'Plan', trips: 'Trips', profile: 'Profile' };
const TEAL_INK = '#163A35';

function ActiveDot({ on, color }: { on: boolean; color: string }) {
  const v = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => {
    Animated.spring(v, { toValue: on ? 1 : 0, useNativeDriver: true, speed: 18, bounciness: 8 }).start();
  }, [on, v]);
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.dot, { backgroundColor: color, opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) }] }]}
    />
  );
}

export function FloatingTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { themeColors, isDarkMode } = useTheme();
  const inactive = isDarkMode ? '#8A9094' : '#8C9491';
  const dotColor = isDarkMode ? '#E5F3EF' : TEAL_INK;
  const onDot = isDarkMode ? TEAL_INK : '#FFFFFF';
  const activeText = isDarkMode ? '#E5F3EF' : TEAL_INK;

  return (
    <View style={[styles.wrap, { backgroundColor: themeColors.background, paddingBottom: Math.max(insets.bottom, 10) }]}>
      <View
        style={[
          styles.bar,
          {
            backgroundColor: isDarkMode ? '#15191C' : '#FFFFFF',
            borderColor: isDarkMode ? 'rgba(255,255,255,0.08)' : 'rgba(17,24,39,0.06)',
          },
        ]}
      >
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const focused = state.index === index;
          const label = typeof options.title === 'string' ? options.title : route.name;
          const name = SHORT[route.name] || label;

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
                    <LinearGradient
                      colors={['#6FD3C1', '#3FAE9C']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={[styles.fab, { borderColor: isDarkMode ? '#15191C' : '#FFFFFF' }, pressed && { transform: [{ scale: 0.94 }] }]}
                    >
                      <Sparkles size={22} color="#fff" strokeWidth={2.2} />
                    </LinearGradient>
                    <Text style={[styles.label, { color: isDarkMode ? '#7FD1C1' : '#1F7A6C', fontFamily: fonts.bold }]} numberOfLines={1}>{name}</Text>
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
              <View style={styles.pillBox}>
                <ActiveDot on={focused} color={dotColor} />
                {options.tabBarIcon?.({ focused, color: focused ? onDot : inactive, size: 21 })}
              </View>
              <Text
                style={[styles.label, { color: focused ? activeText : inactive, fontFamily: focused ? fonts.bold : fonts.medium }]}
                numberOfLines={1}
              >
                {name}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 16, paddingTop: 8 },
  bar: {
    height: BAR_H,
    borderRadius: BAR_H / 2,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    ...Platform.select({
      ios: { shadowColor: '#0F172A', shadowOpacity: 0.1, shadowRadius: 16, shadowOffset: { width: 0, height: 6 } },
      android: { elevation: 8 },
    }),
  },
  item: { flex: 1, height: BAR_H, alignItems: 'center', justifyContent: 'center', gap: 3 },
  pillBox: { width: PILL_W, height: PILL_H, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', width: PILL_W, height: PILL_H, borderRadius: PILL_H / 2 },
  label: { fontSize: 11, lineHeight: 14 },
  fab: {
    width: FAB, height: FAB, borderRadius: FAB / 2, alignItems: 'center', justifyContent: 'center',
    marginTop: -22, borderWidth: 3,
    ...Platform.select({
      ios: { shadowColor: '#3FAE9C', shadowOpacity: 0.45, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
      android: { elevation: 5 },
    }),
  },
});
