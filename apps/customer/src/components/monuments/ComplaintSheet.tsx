// A complaint on a monument booking (ONDC IGM 2.0). Port of the web's
// components/monuments/ComplaintPanel.jsx. Without `issueId` it raises one;
// with it, it shows where the complaint stands and what the customer can do:
// answer the seller's question (with photos), accept or reject a proposed
// resolution, escalate to the seller's grievance officer, or close it with a
// rating. Polls every 5 s while open, since the seller answers on its own time.
//
// `api` is the real ondcAPI by default; the development-only sample ticket
// passes an offline stand-in.
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, Modal, ScrollView, TextInput, Image, KeyboardAvoidingView, Platform } from 'react-native';
// RN's own touchables: a <Modal> mounts outside the GestureHandlerRootView
import { TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, fontWeight } from '@prayana/shared-ui';
import { ondcAPI } from '@prayana/shared-services';
import { COMPLAINT_TYPES, ISSUE_STATUS, isoDurationMs, istDay, istTime } from '../../lib/monumentTicketRules';

type Photo = { uri: string; name?: string; type?: string };
export type ComplaintApi = {
  raiseIssue: (p: { transactionId: string; type: string; description?: string }) => Promise<any>;
  getIssue: (issueId: string) => Promise<any>;
  respondToIssue: (issueId: string, body: any) => Promise<any>;
  uploadIssueImages: (issueId: string, photos: Photo[]) => Promise<any>;
};

const POLL_MS = 5000;
const MAX_PHOTOS = 4;
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const ORANGE = '#F97316';
const RED = '#EF4444';

export function ComplaintSheet({
  transactionId,
  issueId: initialIssueId,
  api = ondcAPI as unknown as ComplaintApi,
  onClose,
  onChange,
}: {
  transactionId: string;
  issueId?: string | null;
  api?: ComplaintApi;
  onClose: () => void;
  onChange?: () => void;
}) {
  const { themeColors: c, isDarkMode } = useTheme();
  const insets = useSafeAreaInsets();
  const [issueId, setIssueId] = useState<string | null>(initialIssueId || null);
  const [issue, setIssue] = useState<any>(null);
  const [type, setType] = useState(COMPLAINT_TYPES[0].key);
  const [text, setText] = useState('');
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);

  const load = useCallback(async () => {
    if (!issueId) return;
    try {
      const res = await api.getIssue(issueId);
      if (res?.issue) setIssue(res.issue);
    } catch {
      // keep the last answer
    }
    setNow(Date.now());
  }, [issueId, api]);

  useEffect(() => {
    load();
    if (!issueId) return;
    const timer = setInterval(load, POLL_MS);
    return () => clearInterval(timer);
  }, [issueId, load]);

  const act = async (fn: () => Promise<void>) => {
    setError(null);
    setBusy(true);
    try {
      await fn();
      await load();
      onChange?.();
    } catch (e: any) {
      setError(e?.message || 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const raise = () =>
    act(async () => {
      const res = await api.raiseIssue({ transactionId, type, description: text.trim() || undefined });
      setIssueId(res.issueId);
      setText('');
    });
  const reply = (body: any) =>
    act(async () => {
      await api.respondToIssue(issueId!, body);
      setText('');
    });
  const sendAnswer = () =>
    act(async () => {
      const images = photos.length ? (await api.uploadIssueImages(issueId!, photos))?.urls || [] : [];
      await api.respondToIssue(issueId!, { reply: 'info', text, images });
      setText('');
      setPhotos([]);
    });

  const addPhotos = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: MAX_PHOTOS - photos.length,
      quality: 0.8,
    });
    if (res.canceled) return;
    const tooBig = res.assets.some((a) => (a.fileSize || 0) > MAX_PHOTO_BYTES);
    setError(tooBig ? 'Each photo can be up to 5 MB.' : null);
    const fit = res.assets
      .filter((a) => (a.fileSize || 0) <= MAX_PHOTO_BYTES)
      .slice(0, MAX_PHOTOS - photos.length)
      .map((a) => ({ uri: a.uri, name: a.fileName || undefined, type: a.mimeType || 'image/jpeg' }));
    setPhotos((list) => [...list, ...fit]);
  };

  const closed = issue?.status === 'CLOSED';
  const escalated = issue?.level === 'GRIEVANCE';
  // Escalating needs a reason (the server's canEscalate rule): the seller
  // proposed a resolution, or didn't answer within its response time
  const latest = issue?.latest;
  const proposed = (latest?.actions || []).some((a: any) => a?.descriptor?.code === 'RESOLUTION_PROPOSED');
  const waitMs = isoDurationMs(latest?.expected_response_time?.duration);
  const escalateFrom = latest?.created_at && waitMs ? new Date(latest.created_at).getTime() + waitMs : null;
  const canEscalate = !closed && !escalated && (proposed || (escalateFrom !== null && now >= escalateFrom));
  const options: any[] = issue?.lastActionCode === 'RESOLUTION_PROPOSED' ? issue.resolutionOptions || [] : [];

  const sheet = isDarkMode ? '#1F2937' : '#FFFFFF';
  const inset = isDarkMode ? '#111827' : '#F9FAFB';
  const line = isDarkMode ? '#374151' : '#E5E7EB';
  const soft = isDarkMode ? '#374151' : '#F3F4F6';
  const box = {
    backgroundColor: isDarkMode ? '#232838' : '#FFFFFF',
    borderColor: focused ? ORANGE : isDarkMode ? '#3F4657' : '#D1D5DB',
    color: c.text,
  };

  const Btn = ({ label, onPress, kind = 'orange', disabled, icon, flex }: { label: string; onPress: () => void; kind?: 'orange' | 'soft'; disabled?: boolean; icon?: keyof typeof Ionicons.glyphMap; flex?: boolean }) => (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      style={[styles.btn, flex && { flex: 1 }, { backgroundColor: kind === 'orange' ? (disabled ? '#9CA3AF' : ORANGE) : soft, opacity: kind === 'soft' && disabled ? 0.6 : 1 }]}
    >
      {icon ? <Ionicons name={icon} size={16} color={kind === 'orange' ? '#fff' : c.text} /> : null}
      <Text style={[styles.btnText, { color: kind === 'orange' ? '#fff' : c.text }]}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <Modal visible transparent animationType="slide" onRequestClose={() => !busy && onClose()}>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.sheet, { backgroundColor: sheet, paddingBottom: insets.bottom + 20 }]}>
          <View style={styles.head}>
            <Text style={[styles.title, { color: c.text }]}>{issueId ? 'Your complaint' : 'Raise a complaint'}</Text>
            <TouchableOpacity onPress={onClose} disabled={busy} accessibilityLabel="Close" hitSlop={10}>
              <Ionicons name="close" size={24} color={c.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={{ gap: 12 }} keyboardShouldPersistTaps="handled">
            {!issueId && (
              <>
                <Text style={[styles.label, { color: c.text }]}>What went wrong?</Text>
                <View style={{ gap: 8 }}>
                  {COMPLAINT_TYPES.map((t) => {
                    const on = type === t.key;
                    return (
                      <TouchableOpacity
                        key={t.key}
                        onPress={() => setType(t.key)}
                        style={[styles.option, { borderColor: on ? '#FB923C' : line, backgroundColor: on ? (isDarkMode ? 'rgba(249,115,22,0.12)' : '#FFF7ED') : 'transparent' }]}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: on }}
                      >
                        <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={20} color={on ? ORANGE : c.textSecondary} />
                        <Text style={[styles.optionTitle, { color: c.text, flex: 1 }]}>{t.label}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                <TextInput
                  style={[styles.input, styles.multi, box]}
                  multiline
                  maxLength={2000}
                  value={text}
                  onChangeText={setText}
                  placeholder="What happened? (optional)"
                  placeholderTextColor={c.textSecondary}
                  onFocus={() => setFocused(true)}
                  onBlur={() => setFocused(false)}
                />
                <Btn label={busy ? 'Sending…' : 'Send complaint'} onPress={raise} disabled={busy} />
                <Text style={[styles.small, { color: c.textSecondary }]}>
                  Your complaint goes to the monument's ticket seller through ONDC. Their replies appear here.
                </Text>
              </>
            )}

            {issueId && !issue ? <Text style={[styles.body, { color: c.textSecondary }]}>Loading…</Text> : null}

            {issue && (
              <>
                <View style={[styles.inset, { backgroundColor: inset }]}>
                  <Text style={[styles.optionTitle, { color: c.text }]}>
                    {ISSUE_STATUS[issue.status] || issue.status}
                    {escalated ? ' · escalated to a grievance' : ''}
                  </Text>
                  {issue.description ? <Text style={[styles.small, { color: c.textSecondary, marginTop: 4 }]}>{issue.description}</Text> : null}
                </View>

                {/* The seller needs more information */}
                {!closed && issue.infoRequest && (
                  <View style={{ gap: 10 }}>
                    <Text style={[styles.body, { color: c.text }]}>
                      <Text style={{ fontWeight: fontWeight.bold }}>The seller asks: </Text>
                      {issue.infoRequest.shortDesc || 'Please share more details.'}
                    </Text>
                    <TextInput
                      style={[styles.input, styles.multi, box]}
                      multiline
                      maxLength={500}
                      value={text}
                      onChangeText={setText}
                      placeholder="Your answer"
                      placeholderTextColor={c.textSecondary}
                      onFocus={() => setFocused(true)}
                      onBlur={() => setFocused(false)}
                    />
                    {photos.length > 0 && (
                      <View style={styles.photos}>
                        {photos.map((p) => (
                          <View key={p.uri}>
                            <Image source={{ uri: p.uri }} style={styles.photo} />
                            <TouchableOpacity
                              onPress={() => setPhotos((l) => l.filter((x) => x.uri !== p.uri))}
                              disabled={busy}
                              accessibilityLabel="Remove photo"
                              style={styles.photoX}
                            >
                              <Ionicons name="close" size={12} color="#fff" />
                            </TouchableOpacity>
                          </View>
                        ))}
                      </View>
                    )}
                    <View style={styles.pair}>
                      <Btn label="Add photo" kind="soft" icon="image-outline" onPress={addPhotos} disabled={busy || photos.length >= MAX_PHOTOS} flex />
                      <Btn label={busy ? 'Sending…' : 'Send answer'} onPress={sendAnswer} disabled={busy || (!text.trim() && !photos.length)} flex />
                    </View>
                  </View>
                )}

                {/* Resolutions the seller proposes */}
                {!closed && options.length > 0 && (
                  <View style={{ gap: 8 }}>
                    <Text style={[styles.label, { color: c.text }]}>The seller offers:</Text>
                    {options.map((o) => (
                      <View key={o.id} style={[styles.offer, { borderColor: line }]}>
                        <Text style={[styles.optionTitle, { color: c.text }]}>
                          {o.code === 'REFUND' && o.refundAmount ? `Refund of ₹${o.refundAmount}` : o.shortDesc || o.code}
                        </Text>
                        <View style={styles.pair}>
                          <Btn label="Accept" onPress={() => reply({ reply: 'accept', resolutionId: o.id })} disabled={busy} flex />
                          <Btn label="Reject" kind="soft" onPress={() => reply({ reply: 'reject', resolutionId: o.id })} disabled={busy} flex />
                        </View>
                      </View>
                    ))}
                  </View>
                )}

                {!closed && issue.status === 'RESOLVED' && (
                  <View style={{ gap: 8 }}>
                    <Text style={[styles.body, { color: c.text }]}>Happy with how it was handled? Closing ends the complaint.</Text>
                    <View style={styles.pair}>
                      <Btn label="Close" kind="soft" icon="thumbs-up-outline" onPress={() => reply({ reply: 'close', rating: 'THUMBS_UP' })} disabled={busy} flex />
                      <Btn label="Close" kind="soft" icon="thumbs-down-outline" onPress={() => reply({ reply: 'close', rating: 'THUMBS_DOWN' })} disabled={busy} flex />
                    </View>
                  </View>
                )}

                {!closed && !escalated && !canEscalate && escalateFrom !== null && (
                  <Text style={[styles.small, { color: c.textSecondary }]}>
                    If the seller hasn't proposed a resolution by {istTime(escalateFrom)}, {istDay(escalateFrom)}, you can escalate it to their grievance officer.
                  </Text>
                )}
                {canEscalate && (
                  <TouchableOpacity onPress={() => reply({ reply: 'escalate', text: text.trim() || undefined })} disabled={busy}>
                    <Text style={[styles.body, styles.link, { color: c.textSecondary }]}>Not resolved? Escalate to the seller's grievance officer</Text>
                  </TouchableOpacity>
                )}

                {issue.lastError?.message ? (
                  <Text style={[styles.body, { color: RED }]}>The seller reported a problem: {issue.lastError.message}</Text>
                ) : null}
              </>
            )}

            {error ? <Text style={[styles.body, { color: RED }]}>{error}</Text> : null}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 18, maxHeight: '92%' },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  title: { fontSize: 19, fontWeight: fontWeight.bold },
  label: { fontSize: 14, fontWeight: fontWeight.bold },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1.5, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12 },
  optionTitle: { fontSize: 14, fontWeight: fontWeight.semibold },
  body: { fontSize: 14, lineHeight: 20 },
  small: { fontSize: 12, lineHeight: 17 },
  input: { borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  multi: { minHeight: 96, textAlignVertical: 'top' },
  inset: { borderRadius: 14, padding: 14 },
  offer: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 10 },
  pair: { flexDirection: 'row', gap: 10 },
  btn: { flexDirection: 'row', gap: 6, borderRadius: 14, paddingVertical: 13, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontSize: 14, fontWeight: fontWeight.bold },
  link: { textDecorationLine: 'underline' },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  photo: { width: 64, height: 64, borderRadius: 10 },
  photoX: { position: 'absolute', top: -6, right: -6, width: 20, height: 20, borderRadius: 10, backgroundColor: '#111827', alignItems: 'center', justifyContent: 'center' },
});
