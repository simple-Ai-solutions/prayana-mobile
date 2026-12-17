import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  ScrollView,
} from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { goBack } from '../../lib/goBack';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { FlashList } from '@shopify/flash-list';
import {
  Card,
  EmptyState,
  StarRating,
  colors,
  spacing,
  fontSize,
  fontWeight,
  borderRadius,
  shadow,
  useTheme,
} from '@prayana/shared-ui';
import { transportAPI } from '@prayana/shared-services';
import {
  VEHICLE_FILTERS,
  vehicleName,
  vehiclePhotos,
  vehiclePlace,
  vehicleRate,
  word,
  type Vehicle,
} from '../../lib/vehicles';

export default function TransportScreen() {
  const router = useRouter();
  const { themeColors } = useTheme();
  const [type, setType] = useState('all');
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await transportAPI.listVehicles({
        serviceType: VEHICLE_FILTERS.find((f) => f.key === type)?.serviceType,
        limit: 60,
      });
      setVehicles(Array.isArray(res?.data) ? res.data : []);
      setFailed(false);
    } catch (err: any) {
      console.warn('[Transport] load failed:', err?.message);
      setFailed(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [type]);

  useEffect(() => {
    setLoading(true);
    load();
  }, [load]);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: themeColors.background }]} edges={['top']}>
      <View style={[styles.topBar, { backgroundColor: themeColors.surface, borderBottomColor: themeColors.border }]}>
        <TouchableOpacity onPress={() => goBack()} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
          <Ionicons name="chevron-back" size={26} color={themeColors.text} />
        </TouchableOpacity>
        <Text style={[styles.topBarTitle, { color: themeColors.text }]}>Transport</Text>
        <View style={{ width: 26 }} />
      </View>

      {/* Hero */}
      <LinearGradient
        colors={[colors.primary[500], colors.primary[700]]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.hero}
      >
        <Text style={styles.heroTitle}>Move freely, anywhere</Text>
        <Text style={styles.heroSubtitle}>
          Self-drive cars and bikes, rented by the day
        </Text>
      </LinearGradient>

      {/* Outstation cabs — chauffeur-driven intercity, priced live */}
      <TouchableOpacity
        style={[styles.cabBanner, { backgroundColor: themeColors.surface, borderColor: themeColors.border }]}
        activeOpacity={0.9}
        onPress={() => router.push('/outstation-cabs' as any)}
      >
        <View style={styles.cabBannerIcon}>
          <Ionicons name="car-sport" size={22} color="#F59E0B" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.cabBannerTitle, { color: themeColors.text }]}>Outstation cabs</Text>
          <Text style={[styles.cabBannerSub, { color: themeColors.textSecondary }]} numberOfLines={1}>
            Chauffeur-driven intercity · one-way & round-trip
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={themeColors.textTertiary} />
      </TouchableOpacity>

      {/* Type chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.typeRow}
        style={styles.typeScroll}
      >
        {VEHICLE_FILTERS.map((t) => {
          const active = type === t.key;
          return (
            <TouchableOpacity
              key={t.key}
              onPress={() => setType(t.key)}
              style={[
                styles.typeChip,
                { backgroundColor: themeColors.surface, borderColor: themeColors.border },
                active && styles.typeChipActive,
              ]}
              activeOpacity={0.7}
            >
              <Ionicons name={t.icon as keyof typeof Ionicons.glyphMap} size={16} color={active ? '#fff' : themeColors.textSecondary} />
              <Text style={[styles.typeChipText, { color: themeColors.textSecondary }, active && styles.typeChipTextActive]}>{t.label}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary[500]} />
        </View>
      ) : vehicles.length === 0 && failed ? (
        <EmptyState
          icon={<Ionicons name="cloud-offline-outline" size={56} color={colors.gray[300]} />}
          title="Couldn't load the vehicles"
          description="Check your connection and try again."
          actionLabel="Try again"
          onAction={() => {
            setLoading(true);
            load();
          }}
        />
      ) : vehicles.length === 0 ? (
        <EmptyState
          icon={<Ionicons name="car-outline" size={56} color={colors.gray[300]} />}
          title="No vehicles found"
          description="Try a different vehicle type or check back later."
          actionLabel="Show all"
          onAction={() => setType('all')}
        />
      ) : (
        <FlashList
          data={vehicles}
          keyExtractor={(item) => item._id}
          renderItem={({ item }) => (
            <VehicleCard
              vehicle={item}
              onPress={() => router.push(`/transport/${encodeURIComponent(item.slug || item._id)}`)}
            />
          )}
          contentContainerStyle={{ paddingBottom: spacing['3xl'], paddingTop: spacing.md }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                load();
              }}
            />
          }
        />
      )}
    </SafeAreaView>
  );
}

function VehicleCard({ vehicle, onPress }: { vehicle: Vehicle; onPress: () => void }) {
  const { themeColors } = useTheme();
  const img = vehiclePhotos(vehicle)[0];
  const rate = vehicleRate(vehicle);
  const place = vehiclePlace(vehicle);
  const d = vehicle.vehicleDetails || {};
  const specs = [
    d.seatingCapacity ? `${d.seatingCapacity} seats` : '',
    word(d.transmission),
    word(d.fuelType),
  ].filter(Boolean);
  const rating = vehicle.rating;

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onPress}
      style={styles.cardWrap}
      accessibilityRole="button"
      accessibilityLabel={[vehicleName(vehicle), place, rate ? `${rate.price} ${rate.per}` : ''].filter(Boolean).join(', ')}
    >
      <Card style={styles.card}>
        <View style={styles.cardImageWrap}>
          {img ? (
            <Image source={{ uri: img }} style={styles.cardImage} contentFit="cover" />
          ) : (
            <LinearGradient colors={[colors.gray[200], colors.gray[300]]} style={styles.cardImage} />
          )}
          {vehicle.vehicleType ? (
            <View style={styles.typeBadge}>
              <Text style={styles.typeBadgeText}>{word(vehicle.vehicleType)}</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.cardBody}>
          <Text style={[styles.cardTitle, { color: themeColors.text }]} numberOfLines={2}>{vehicleName(vehicle)}</Text>
          {place ? (
            <View style={styles.metaRow}>
              <Ionicons name="location-outline" size={13} color={themeColors.textTertiary} />
              <Text style={[styles.metaText, { color: themeColors.textSecondary }]}>{place}</Text>
            </View>
          ) : null}
          {specs.length ? (
            <Text style={[styles.metaText, { color: themeColors.textSecondary }]}>{specs.join(' · ')}</Text>
          ) : null}
          {rating?.average ? (
            <View style={styles.metaRow}>
              <StarRating rating={rating.average} size={12} />
              <Text style={[styles.metaText, { color: themeColors.textSecondary }]}>
                {rating.average.toFixed(1)} ({rating.count || 0})
              </Text>
            </View>
          ) : null}
          <View style={[styles.priceRow, { borderTopColor: themeColors.border }]}>
            <Text style={[styles.priceValue, { color: themeColors.text }]}>
              {rate ? rate.price : 'Ask for price'}
              {rate ? <Text style={[styles.metaText, { color: themeColors.textSecondary }]}> {rate.per}</Text> : null}
              {rate?.was ? <Text style={styles.wasGap}>  <Text style={[styles.was, { color: themeColors.textTertiary }]}>{rate.was}</Text></Text> : null}
            </Text>
            <View style={styles.cta}>
              <Text style={styles.ctaText}>View</Text>
              <Ionicons name="arrow-forward" size={14} color="#fff" />
            </View>
          </View>
        </View>
      </Card>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.backgroundSecondary },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.background,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  topBarTitle: { fontSize: fontSize.lg, fontWeight: fontWeight.semibold, color: colors.text },

  hero: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
  },
  heroTitle: { fontSize: fontSize.xl, fontWeight: fontWeight.bold, color: '#fff' },
  heroSubtitle: { fontSize: fontSize.sm, color: 'rgba(255,255,255,0.85)', marginTop: 4 },
  cabBanner: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginHorizontal: spacing.lg, marginTop: spacing.md, padding: spacing.md, borderRadius: borderRadius.xl, borderWidth: 1 },
  cabBannerIcon: { width: 42, height: 42, borderRadius: 12, backgroundColor: 'rgba(245,158,11,0.12)', alignItems: 'center', justifyContent: 'center' },
  cabBannerTitle: { fontSize: fontSize.md, fontWeight: fontWeight.bold },
  cabBannerSub: { fontSize: fontSize.xs, marginTop: 2 },

  typeScroll: { flexGrow: 0, flexShrink: 0 },
  typeRow: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.sm },
  typeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.full,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  typeChipActive: { backgroundColor: colors.primary[500], borderColor: colors.primary[500] },
  typeChipText: { fontSize: fontSize.sm, fontWeight: fontWeight.medium, color: colors.textSecondary },
  typeChipTextActive: { color: '#fff' },

  cardWrap: { paddingHorizontal: spacing.lg, paddingBottom: spacing.md },
  card: { padding: 0, overflow: 'hidden', ...shadow.sm },
  cardImageWrap: { width: '100%', height: 160, position: 'relative', backgroundColor: colors.gray[200] },
  cardImage: { width: '100%', height: '100%' },
  typeBadge: {
    position: 'absolute',
    top: spacing.md,
    left: spacing.md,
    backgroundColor: 'rgba(0,0,0,0.65)',
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: borderRadius.sm,
  },
  typeBadgeText: { color: '#fff', fontSize: fontSize.xs, fontWeight: fontWeight.bold },
  cardBody: { padding: spacing.md, gap: 4 },
  cardTitle: { fontSize: fontSize.md, fontWeight: fontWeight.semibold, color: colors.text },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  metaText: { fontSize: fontSize.sm, color: colors.textSecondary },
  dot: { color: colors.textTertiary, fontSize: fontSize.sm },
  priceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  priceValue: { fontSize: fontSize.lg, fontWeight: fontWeight.bold, color: colors.primary[600] },
  wasGap: { fontSize: fontSize.sm },
  was: { fontSize: fontSize.sm, fontWeight: fontWeight.normal, textDecorationLine: 'line-through' },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.primary[500],
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.lg,
  },
  ctaText: { color: '#fff', fontSize: fontSize.sm, fontWeight: fontWeight.semibold },
});
