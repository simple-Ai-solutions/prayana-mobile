import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Dimensions,
} from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Button,
  Card,
  Badge,
  StarRating,
  colors,
  spacing,
  fontSize,
  fontWeight,
  useTheme,
} from '@prayana/shared-ui';
import { transportAPI } from '@prayana/shared-services';
import { useRequireAuth } from '../../lib/useRequireAuth';
import { goBack } from '../../lib/goBack';
import {
  canBook,
  cancelRule,
  isSelfDrive,
  isTwoWheeler,
  kmRule,
  minDriverAge,
  pickupPointsOf,
  rupees,
  shopPlace,
  vehicleName,
  vehiclePhotos,
  vehiclePlace,
  vehicleRate,
  word,
  type Vehicle,
} from '../../lib/vehicles';

const { width: SCREEN_W } = Dimensions.get('window');

export default function TransportDetailScreen() {
  const router = useRouter();
  const requireAuth = useRequireAuth();
  const { themeColors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeImg, setActiveImg] = useState(0);

  const fetchVehicle = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const res = await transportAPI.getVehicleBySlug(id);
      setVehicle(res?.data || null);
    } catch (err: any) {
      console.warn('[TransportDetail] fetch failed:', err?.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchVehicle();
  }, [fetchVehicle]);

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: themeColors.backgroundSecondary }]} edges={['top']}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary[500]} />
        </View>
      </SafeAreaView>
    );
  }

  if (!vehicle) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: themeColors.backgroundSecondary }]} edges={['top']}>
        <View style={styles.center}>
          <Ionicons name="alert-circle-outline" size={48} color={colors.error} />
          <Text style={[styles.errorTitle, { color: themeColors.text }]}>This vehicle isn&apos;t available</Text>
          <Button title="See other vehicles" onPress={() => router.replace('/transport')} variant="primary" size="md" />
        </View>
      </SafeAreaView>
    );
  }

  const photos = vehiclePhotos(vehicle);
  const images = photos.length ? photos : [''];
  const rate = vehicleRate(vehicle);
  const place = vehiclePlace(vehicle);
  const name = vehicleName(vehicle);
  const details = vehicle.vehicleDetails || {};
  const points = pickupPointsOf(vehicle);
  const deposit = Number(vehicle.pricing?.securityDeposit) || 0;
  const km = kmRule(vehicle);
  const cancel = cancelRule(vehicle.cancellationPolicy);
  const features = (details.features || []).filter(Boolean);
  const bike = isTwoWheeler(vehicle);
  const needs = isSelfDrive(vehicle)
    ? [
        `A driver aged ${minDriverAge(vehicle)} or over`,
        'The original driving licence and a government ID',
        deposit ? `A ${rupees(deposit)} refundable deposit, paid at the shop when you collect it` : '',
      ].filter(Boolean)
    : [];
  const text = { color: themeColors.text };
  const muted = { color: themeColors.textSecondary };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: themeColors.backgroundSecondary }]} edges={['top']}>
      <TouchableOpacity
        onPress={() => goBack()}
        style={styles.fab}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      >
        <Ionicons name="chevron-back" size={22} color="#fff" />
      </TouchableOpacity>

      <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
        <View style={styles.carousel}>
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(e) => setActiveImg(Math.round(e.nativeEvent.contentOffset.x / SCREEN_W))}
          >
            {images.map((url, idx) =>
              url ? (
                <Image key={url} source={{ uri: url }} style={styles.carouselImage} contentFit="cover" />
              ) : (
                <LinearGradient key={idx} colors={[colors.gray[300], colors.gray[400]]} style={styles.carouselImage} />
              ),
            )}
          </ScrollView>
          {images.length > 1 ? (
            <View style={styles.dots}>
              {images.map((_, i) => (
                <View key={i} style={[styles.dot, i === activeImg && styles.dotActive]} />
              ))}
            </View>
          ) : null}
        </View>

        <View style={[styles.headerSection, { backgroundColor: themeColors.background }]}>
          <Badge label={[word(vehicle.serviceType), word(vehicle.vehicleType)].filter(Boolean).join(' · ') || 'Vehicle'} variant="primary" size="sm" />
          <Text style={[styles.title, text]}>{name}</Text>
          {place ? (
            <View style={styles.metaRow}>
              <Ionicons name="location-outline" size={15} color={themeColors.textSecondary} />
              <Text style={[styles.metaText, muted]}>{place}</Text>
            </View>
          ) : null}
          {vehicle.business?.businessName ? (
            <View style={styles.metaRow}>
              <Ionicons name="storefront-outline" size={15} color={themeColors.textSecondary} />
              <Text style={[styles.metaText, muted]}>Rented out by {vehicle.business.businessName}</Text>
            </View>
          ) : null}
          {vehicle.rating?.average ? (
            <View style={styles.metaRow}>
              <StarRating rating={vehicle.rating.average} size={14} />
              <Text style={[styles.metaText, muted]}>
                {vehicle.rating.average.toFixed(1)} ({vehicle.rating.count || 0} ratings)
              </Text>
            </View>
          ) : null}
        </View>

        <Card style={styles.specCard}>
          <View style={styles.specGrid}>
            <SpecCell icon="people-outline" label="Seats" value={details.seatingCapacity ? String(details.seatingCapacity) : '-'} />
            {bike ? (
              <SpecCell icon="speedometer-outline" label="Engine" value={vehicle.twoWheelerDetails?.engineCC ? `${vehicle.twoWheelerDetails.engineCC} cc` : '-'} />
            ) : (
              <SpecCell icon="briefcase-outline" label="Bags" value={details.luggageCapacity ? String(details.luggageCapacity) : '-'} />
            )}
            <SpecCell icon="cog-outline" label="Gears" value={word(details.transmission) || '-'} />
            <SpecCell icon="water-outline" label="Fuel" value={word(details.fuelType) || '-'} />
          </View>
        </Card>

        {vehicle.description ? (
          <Card style={styles.section}>
            <Text style={[styles.sectionTitle, text]}>About this vehicle</Text>
            <Text style={[styles.bodyText, muted]}>{vehicle.description}</Text>
          </Card>
        ) : null}

        {needs.length ? (
          <Card style={styles.section}>
            <Text style={[styles.sectionTitle, text]}>What you need</Text>
            {needs.map((n) => (
              <View key={n} style={styles.checkRow}>
                <Ionicons name="checkmark-circle" size={18} color={colors.success} />
                <Text style={[styles.checkText, text]}>{n}</Text>
              </View>
            ))}
          </Card>
        ) : null}

        <Card style={styles.section}>
          <Text style={[styles.sectionTitle, text]}>Where you collect it</Text>
          {points.length ? (
            points.map((p) => (
              <View key={p._id} style={styles.checkRow}>
                <Ionicons name={p.isAirport ? 'airplane-outline' : p.isRailway ? 'train-outline' : 'location-outline'} size={18} color={themeColors.textSecondary} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.checkText, text]}>{p.name}{Number(p.deliveryCharge) > 0 ? ` (+${rupees(p.deliveryCharge)})` : ''}</Text>
                  {p.address ? <Text style={[styles.metaText, muted]}>{p.address}</Text> : null}
                </View>
              </View>
            ))
          ) : (
            <Text style={[styles.bodyText, muted]}>
              {isSelfDrive(vehicle)
                ? `${shopPlace(vehicle)}. The shop shares the exact address after you book. No home delivery.`
                : 'The driver picks you up. You add the place when you book.'}
            </Text>
          )}
        </Card>

        {features.length ? (
          <Card style={styles.section}>
            <Text style={[styles.sectionTitle, text]}>Features</Text>
            <View style={styles.featRow}>
              {features.map((f) => (
                <Badge key={f} label={f} variant="default" size="sm" />
              ))}
            </View>
          </Card>
        ) : null}

        {cancel || km ? (
          <Card style={styles.section}>
            <Text style={[styles.sectionTitle, text]}>Good to know</Text>
            {cancel ? <Text style={[styles.bodyText, muted]}>If you cancel: {cancel.charAt(0).toLowerCase() + cancel.slice(1)}</Text> : null}
            {km ? <Text style={[styles.bodyText, muted]}>{km}</Text> : null}
          </Card>
        ) : null}
      </ScrollView>

      <View style={[styles.cta, { backgroundColor: themeColors.background, borderTopColor: themeColors.border }]}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.priceLabel, muted]}>{rate ? `Price ${rate.per}` : 'Price'}</Text>
          <Text style={[styles.priceValue, text]}>
            {rate ? rate.price : 'Ask us'}
            {rate?.was ? <Text style={styles.wasGap}>  <Text style={[styles.was, { color: themeColors.textTertiary }]}>{rate.was}</Text></Text> : null}
          </Text>
        </View>
        {canBook(vehicle) ? (
          <Button
            title="Choose dates"
            onPress={() => {
              // By slug: the server doesn't open a listing by its _id, so the
              // booking screen used to say "Vehicle not found"
              const path = `/transport/checkout/${encodeURIComponent(vehicle.slug!)}`;
              if (!requireAuth({ reason: 'Sign in to book this vehicle. Trip details and payment will be saved to your account.', redirectAfter: path })) return;
              router.push(path as any);
            }}
            variant="primary"
            size="lg"
            icon={<Ionicons name="calendar" size={18} color="#fff" />}
          />
        ) : (
          <Button title="Ask us" onPress={() => router.push('/support' as any)} variant="primary" size="lg" />
        )}
      </View>
    </SafeAreaView>
  );
}

function SpecCell({ icon, label, value }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string }) {
  const { themeColors } = useTheme();
  return (
    <View style={styles.specCell}>
      <Ionicons name={icon} size={20} color={colors.primary[500]} />
      <Text style={[styles.specLabel, { color: themeColors.textSecondary }]}>{label}</Text>
      <Text style={[styles.specValue, { color: themeColors.text }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.backgroundSecondary },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg, padding: spacing.lg },
  errorTitle: { fontSize: fontSize.lg, fontWeight: fontWeight.semibold, color: colors.text },

  fab: {
    position: 'absolute',
    top: spacing.md,
    left: spacing.md,
    zIndex: 50,
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },

  carousel: { width: SCREEN_W, height: 260, backgroundColor: colors.gray[200] },
  carouselImage: { width: SCREEN_W, height: 260 },
  dots: { position: 'absolute', bottom: spacing.md, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.5)' },
  dotActive: { backgroundColor: '#fff', width: 18 },

  headerSection: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
    backgroundColor: colors.background,
    gap: spacing.xs,
  },
  title: { fontSize: fontSize['2xl'], fontWeight: fontWeight.bold, color: colors.text, marginTop: spacing.sm },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: 4 },
  metaText: { fontSize: fontSize.sm, color: colors.textSecondary },

  specCard: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
    padding: spacing.md,
  },
  specGrid: { flexDirection: 'row', justifyContent: 'space-between' },
  specCell: { alignItems: 'center', flex: 1, gap: 4 },
  specLabel: { fontSize: fontSize.xs, color: colors.textTertiary },
  specValue: { fontSize: fontSize.sm, fontWeight: fontWeight.semibold, color: colors.text },

  section: { marginHorizontal: spacing.lg, marginTop: spacing.md, padding: spacing.lg, gap: spacing.sm },
  sectionTitle: { fontSize: fontSize.lg, fontWeight: fontWeight.semibold, color: colors.text, marginBottom: spacing.sm },
  bodyText: { fontSize: fontSize.sm, color: colors.textSecondary, lineHeight: 22 },

  featRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 4 },
  checkText: { flex: 1, fontSize: fontSize.sm, color: colors.text },

  cta: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    backgroundColor: colors.background,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  wasGap: { fontSize: fontSize.sm },
  was: { fontSize: fontSize.sm, fontWeight: fontWeight.normal, textDecorationLine: 'line-through' },
  priceLabel: { fontSize: fontSize.xs, color: colors.textTertiary },
  priceValue: { fontSize: fontSize.lg, fontWeight: fontWeight.bold, color: colors.primary[600] },
});
