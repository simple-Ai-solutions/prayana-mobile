// "Before you go" for the 1-min plan: the trip's start date (dates on the
// days, the right weekday for opening hours, and the plan into a calendar),
// visa for Indian passports, plugs, the time difference, an eSIM, a few
// phrases, emergency numbers and a packing list you can tick. The website's
// GuideCompanion → BeforeYouGo.
import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, Pressable, Platform, Linking } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as WebBrowser from 'expo-web-browser';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { fonts } from '@prayana/shared-ui';
import { esimAPI } from '@prayana/shared-services';
import { pickEsimPlans } from '../../lib/bookSearch';
import { visaForIndians } from '../../lib/tripPlan/visaIndia';
import { plugAdvice, timeDifference, timeZoneFor, phrasesFor } from '../../lib/tripPlan/countryEssentials';
import { icsFor, type GuideDay } from '../../lib/tripPlan/guide';
import type { PlanColors } from './colors';

const anyFn = (f: unknown) => f as (...a: any[]) => any;

interface Props {
  c: PlanColors;
  destination: string;
  days: GuideDay[];
  record: any | null;
  startDate: Date | null;
  onPickDate: (d: Date | null) => void;
  /** Morning reminders on the trip days; null when the plan can't hold them. */
  reminders?: { on: boolean; message: string; toggle: () => void } | null;
}

export function BeforeYouGo({ c, destination, days, record, startDate, onPickDate, reminders }: Props) {
  const ec = record?.emergencyContacts || {};
  const cc: string | null = ec.countryCode ? String(ec.countryCode).toUpperCase() : null;
  const abroad = !!cc && cc !== 'IN';
  const visa = abroad ? anyFn(visaForIndians)(cc) : null;
  const plug = abroad ? anyFn(plugAdvice)(cc, true) : null;
  const [clock, setClock] = useState<any>(null);
  useEffect(() => {
    if (!abroad) return;
    const tick = () => setClock(anyFn(timeDifference)(cc, destination));
    tick();
    const t = setInterval(tick, 60000);
    return () => clearInterval(t);
  }, [abroad, cc, destination]);
  const phrases: any[] | null = abroad ? anyFn(phrasesFor)(cc) : null;
  const [showPhrases, setShowPhrases] = useState(false);
  const [picking, setPicking] = useState(false);
  const [esim, setEsim] = useState<{ price: number; data: string; days: number | null } | null>(null);
  useEffect(() => {
    if (!abroad || !cc) return;
    let alive = true;
    (esimAPI as any)
      .getCatalogue({ country: cc })
      .then((res: any) => {
        const bundles: any[] = res?.data?.bundles || res?.data?.bundlesByCountry?.[cc] || [];
        const best = pickEsimPlans(bundles, cc)[0];
        if (alive && best) setEsim({ price: best.price, data: best.data, days: best.days });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [abroad, cc]);

  const zone = anyFn(timeZoneFor)(cc, destination);
  const ics = useMemo(() => (startDate ? icsFor(days, startDate, `${destination} trip`, zone) : null), [days, startDate, zone, destination]);
  const [calMsg, setCalMsg] = useState('');
  const addToCalendar = async () => {
    if (!ics) return;
    try {
      const uri = `${FileSystem.cacheDirectory}${String(destination || 'trip').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-trip.ics`;
      await FileSystem.writeAsStringAsync(uri, ics);
      await Sharing.shareAsync(uri, { mimeType: 'text/calendar', UTI: 'public.calendar-event', dialogTitle: 'Add to calendar' });
    } catch {
      setCalMsg("Couldn't open your calendar. Please try again.");
    }
  };

  const packing: { category: string; items: string[] }[] = (record?.packingList?.categories || [])
    .map((cat: any) => ({
      category: cat.name || cat.category || 'Pack',
      items: (cat.items || []).map((i: any) => (typeof i === 'string' ? i : i?.label || i?.name || i?.item)).filter(Boolean),
    }))
    .filter((cat: any) => cat.items.length);
  const [packed, setPacked] = useState<Record<string, boolean>>({});
  const [showPack, setShowPack] = useState(false);
  const packCount = packing.reduce((n, cat) => n + cat.items.length, 0);
  const packedCount = Object.values(packed).filter(Boolean).length;
  const emergency: any[] = (ec.universal || []).slice(0, 4);

  const dateText = startDate
    ? startDate.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
    : null;

  const Row = ({ icon, title, children }: { icon: keyof typeof Ionicons.glyphMap; title: string; children?: React.ReactNode }) => (
    <View style={[s.row, { borderTopColor: c.line }]}>
      <View style={[s.rowIcon, { backgroundColor: c.soft }]}>
        <Ionicons name={icon} size={17} color={c.ink} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[s.rowTitle, { color: c.ink }]}>{title}</Text>
        {children}
      </View>
    </View>
  );

  return (
    <View style={[s.card, { borderColor: c.line, backgroundColor: c.card }]}>
      <Text style={[s.h2, { color: c.ink }]}>Before you go</Text>

      <Row icon="calendar-outline" title={dateText ? `Starts ${dateText}` : 'When does the trip start?'}>
        <Text style={[s.rowSub, { color: c.muted }]}>
          {dateText ? 'Days show their dates and opening hours use the right weekday.' : 'Add a date to see each day’s date and put the plan in your calendar.'}
        </Text>
        <View style={s.btnRow}>
          <Pressable onPress={() => setPicking(true)} accessibilityRole="button" style={[s.btn, { borderColor: c.ink }]}>
            <Text style={[s.btnText, { color: c.ink }]}>{dateText ? 'Change date' : 'Pick a date'}</Text>
          </Pressable>
          {ics && (
            <Pressable onPress={addToCalendar} accessibilityRole="button" style={[s.btn, { backgroundColor: c.ink, borderColor: c.ink }]}>
              <Ionicons name="add" size={15} color={c.onInk} />
              <Text style={[s.btnText, { color: c.onInk }]}>Add to calendar</Text>
            </Pressable>
          )}
          {dateText && (
            <Pressable onPress={() => onPickDate(null)} accessibilityRole="button" style={[s.btn, { borderColor: c.line }]}>
              <Text style={[s.btnText, { color: c.muted }]}>Clear</Text>
            </Pressable>
          )}
        </View>
        {startDate && reminders && <ReminderSwitch c={c} reminders={reminders} />}
        {startDate && !ics && <Text style={[s.rowSub, { color: c.faint }]}>This plan has no set times yet, so there’s nothing to add to a calendar.</Text>}
        {!!calMsg && <Text style={[s.rowSub, { color: c.bad }]}>{calMsg}</Text>}
        {picking && (
          <DateTimePicker
            value={startDate || new Date(Date.now() + 7 * 864e5)}
            mode="date"
            minimumDate={new Date()}
            display={Platform.OS === 'ios' ? 'inline' : 'default'}
            onChange={(e: any, d?: Date) => {
              setPicking(Platform.OS === 'ios');
              if (e?.type === 'dismissed') return;
              if (d) onPickDate(d);
            }}
          />
        )}
      </Row>

      {visa && (
        <Row icon="document-text-outline" title={visa.title}>
          {!!visa.detail && <Text style={[s.rowSub, { color: c.muted }]}>{visa.detail}</Text>}
          <Pressable onPress={() => WebBrowser.openBrowserAsync(visa.url).catch(() => Linking.openURL(visa.url))} accessibilityRole="link">
            <Text style={[s.link, { color: c.ink }]}>Confirm on the official site ↗</Text>
          </Pressable>
          <Text style={[s.rowSub, { color: c.faint }]}>For Indian passports · rules change, so check before you book</Text>
        </Row>
      )}

      {plug && (
        <Row icon="flash-outline" title={`Plugs: ${plug.title}`}>
          {!!plug.detail && <Text style={[s.rowSub, { color: c.muted }]}>{plug.detail}</Text>}
        </Row>
      )}

      {clock && (
        <Row icon="time-outline" title={clock.label}>
          {!!clock.localTime && <Text style={[s.rowSub, { color: c.muted }]}>It’s {clock.localTime} there now</Text>}
        </Row>
      )}

      {esim && (
        <Row icon="cellular-outline" title={`eSIM from ₹${esim.price.toLocaleString('en-IN')}`}>
          <Text style={[s.rowSub, { color: c.muted }]}>
            {[esim.data, esim.days ? `${esim.days} days` : null].filter(Boolean).join(' · ')} · works the moment you land
          </Text>
          <Pressable onPress={() => router.push(`/esim/${cc}` as any)} accessibilityRole="button" style={[s.btn, { borderColor: c.ink, alignSelf: 'flex-start', marginTop: 8 }]}>
            <Text style={[s.btnText, { color: c.ink }]}>See eSIM plans</Text>
          </Pressable>
        </Row>
      )}

      {phrases && phrases.length > 0 && (
        <Row icon="chatbubble-ellipses-outline" title="A few words">
          {(showPhrases ? phrases : phrases.slice(0, 2)).map((p: any, i: number) => (
            <Text key={i} style={[s.rowSub, { color: c.muted }]}>
              <Text style={{ fontFamily: fonts.bold, color: c.ink }}>{p[0]}</Text> ({p[1]}) — {p[2]}
            </Text>
          ))}
          {phrases.length > 2 && (
            <Pressable onPress={() => setShowPhrases((v) => !v)} accessibilityRole="button">
              <Text style={[s.link, { color: c.ink }]}>{showPhrases ? 'Fewer' : `All ${phrases.length} phrases`}</Text>
            </Pressable>
          )}
        </Row>
      )}

      {emergency.length > 0 && (
        <Row icon="call-outline" title={`Emergency numbers${ec.country ? ` in ${ec.country}` : ''}`}>
          <View style={s.btnRow}>
            {emergency.map((e: any) => (
              <Pressable key={`${e.label}-${e.number}`} onPress={() => Linking.openURL(`tel:${e.number}`)} accessibilityRole="button" accessibilityLabel={`Call ${e.label} ${e.number}`} style={[s.btn, { borderColor: c.line }]}>
                <Text style={[s.btnText, { color: c.ink }]}>{e.label} {e.number}</Text>
              </Pressable>
            ))}
          </View>
        </Row>
      )}

      {packCount > 0 && (
        <Row icon="briefcase-outline" title={`Packing list · ${packedCount}/${packCount} packed`}>
          <Pressable onPress={() => setShowPack((v) => !v)} accessibilityRole="button">
            <Text style={[s.link, { color: c.ink }]}>{showPack ? 'Hide list' : 'Show list'}</Text>
          </Pressable>
          {showPack &&
            packing.map((cat) => (
              <View key={cat.category} style={{ marginTop: 10 }}>
                <Text style={[s.packCat, { color: c.muted }]}>{cat.category.toUpperCase()}</Text>
                {cat.items.map((item) => {
                  const k = `${cat.category}:${item}`;
                  const on = !!packed[k];
                  return (
                    <Pressable key={k} onPress={() => setPacked((p) => ({ ...p, [k]: !p[k] }))} accessibilityRole="checkbox" accessibilityState={{ checked: on }} style={s.packRow}>
                      <View style={[s.box, { borderColor: c.ink, backgroundColor: on ? c.ink : 'transparent' }]}>
                        {on && <Ionicons name="checkmark" size={12} color={c.onInk} />}
                      </View>
                      <Text style={[s.packItem, { color: on ? c.faint : c.ink, textDecorationLine: on ? 'line-through' : 'none' }]}>{item}</Text>
                    </Pressable>
                  );
                })}
              </View>
            ))}
        </Row>
      )}
    </View>
  );
}

/** "Remind me each trip morning", an on/off switch with what it did. */
export function ReminderSwitch({ c, reminders }: { c: PlanColors; reminders: { on: boolean; message: string; toggle: () => void } }) {
  return (
    <>
      <Pressable
        onPress={reminders.toggle}
        accessibilityRole="switch"
        accessibilityState={{ checked: reminders.on }}
        accessibilityLabel="Remind me each trip morning"
        style={[s.remind, { borderColor: reminders.on ? c.ink : c.line, backgroundColor: c.card }]}
      >
        <Ionicons name={reminders.on ? 'notifications' : 'notifications-outline'} size={17} color={c.ink} />
        <View style={{ flex: 1 }}>
          <Text style={[s.remindTitle, { color: c.ink }]}>Remind me each trip morning</Text>
          <Text style={[s.remindSub, { color: c.muted }]}>The day’s first stop each morning, and an hour before ticketed stops</Text>
        </View>
        <View style={[s.track, { backgroundColor: reminders.on ? c.ink : c.line }]}>
          <View style={[s.knob, { backgroundColor: c.card, alignSelf: reminders.on ? 'flex-end' : 'flex-start' }]} />
        </View>
      </Pressable>
      {!!reminders.message && <Text style={[s.rowSub, { color: c.muted }]}>{reminders.message}</Text>}
    </>
  );
}

const s = StyleSheet.create({
  remind: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12, marginTop: 10 },
  remindTitle: { fontFamily: fonts.bold, fontSize: 14 },
  remindSub: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 16, marginTop: 1 },
  track: { width: 38, height: 22, borderRadius: 11, padding: 3, justifyContent: 'center' },
  knob: { width: 16, height: 16, borderRadius: 8 },
  card: { borderWidth: 1, borderRadius: 22, padding: 16, marginTop: 28 },
  h2: { fontFamily: fonts.extrabold, fontSize: 20, marginBottom: 6 },
  row: { flexDirection: 'row', gap: 12, paddingVertical: 14, borderTopWidth: 1 },
  rowIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontFamily: fonts.bold, fontSize: 14.5, lineHeight: 20 },
  rowSub: { fontFamily: fonts.medium, fontSize: 12.5, lineHeight: 18, marginTop: 3 },
  link: { fontFamily: fonts.bold, fontSize: 12.5, marginTop: 6, textDecorationLine: 'underline' },
  btnRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  btn: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, height: 36 },
  btnText: { fontFamily: fonts.bold, fontSize: 12.5 },
  packCat: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 0.8, marginBottom: 4 },
  packRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  box: { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  packItem: { fontFamily: fonts.medium, fontSize: 13.5, flex: 1 },
});
