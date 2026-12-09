// Cancel a monument ticket the TRV14 way. Port of the web's
// components/monuments/CancelTicketPanel.jsx: choose the whole booking or some
// tickets of one type, give a reason (ONDC 001–007), see the seller's refund
// and charges (SOFT_CANCEL), then confirm (CONFIRM_CANCEL). A refusal leaves
// the ticket valid; no answer within the wait isn't a failure (a late reply
// still updates the ticket).
//
// `api` is the real ondcAPI by default; the development-only sample ticket
// passes an offline stand-in so the flow can be seen without a booking.
import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, Modal, ScrollView, ActivityIndicator } from 'react-native';
// RN's own touchables: a <Modal> mounts outside the GestureHandlerRootView
import { TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, fontWeight } from '@prayana/shared-ui';
import { ondcAPI } from '@prayana/shared-services';
import { CUSTOMER_CANCEL_REASONS, cancellationTermsText } from '../../lib/monumentTicketRules';

export type CancelApi = {
  cancelOrder: (p: { transactionId: string; step: 'quote' | 'confirm'; reasonCode?: string; itemId?: string; cancelCount?: number }) => Promise<any>;
  getTransaction: (transactionId: string) => Promise<any>;
};

const POLL_MS = 2000;
const POLL_TRIES = 20;
const RED = '#EF4444';
const money = (v: any) => `₹${Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Stage = 'choose' | 'quoting' | 'quoted' | 'cancelling' | 'done' | 'refused' | 'waiting';

export function CancelTicketSheet({
  ticket,
  api = ondcAPI as unknown as CancelApi,
  onClose,
  onDone,
}: {
  ticket: any;
  api?: CancelApi;
  onClose: () => void;
  onDone: () => void;
}) {
  const { themeColors: c, isDarkMode } = useTheme();
  const insets = useSafeAreaInsets();

  const lines = useMemo(() => {
    const names = Object.fromEntries((ticket.order?.items || []).map((i: any) => [i.id, i.descriptor?.name]));
    return (ticket.selection?.items || [])
      .filter((l: any) => l.quantity?.selected?.count > 0)
      .map((l: any) => ({ id: l.id as string, count: l.quantity.selected.count as number, name: (names[l.id] as string) || l.id }));
  }, [ticket]);

  const [scope, setScope] = useState<string>('all');
  const [count, setCount] = useState(1);
  const [reasonCode, setReasonCode] = useState('');
  // The reasons fold into one row, like the web's select, so the sheet stays short
  const [reasonOpen, setReasonOpen] = useState(false);
  // A quote the seller sent after the sheet was closed opens at "quoted"
  const lateQuote = ticket.cancellation?.phase === 'quoted' ? ticket.cancellation.quote : null;
  const [stage, setStage] = useState<Stage>(lateQuote ? 'quoted' : 'choose');
  const [quote, setQuote] = useState<any>(lateQuote);
  const [waitingFor, setWaitingFor] = useState<'quote' | 'confirm' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const line = lines.find((l: any) => l.id === scope);
  const partial = line ? { itemId: line.id, cancelCount: count } : {};
  const busy = stage === 'quoting' || stage === 'cancelling';

  /** Wait until the seller's reply moves cancellation.phase to one of `phases`. */
  const waitForPhase = async (phases: string[]) => {
    for (let i = 0; i < POLL_TRIES; i++) {
      await sleep(POLL_MS);
      try {
        const txn = (await api.getTransaction(ticket.transactionId))?.transaction;
        if (!txn) continue;
        const phase = txn.cancellation?.phase;
        if (phases.includes(phase) || phase === 'rejected') return txn;
        if (/^(cancel|update)_failed$/.test(txn.currentAction || '')) return txn;
      } catch {
        // keep waiting
      }
    }
    return null;
  };

  const fail = (txn: any, fallback: string, step: 'quote' | 'confirm') => {
    if (!txn) {
      setWaitingFor(step);
      setStage('waiting');
      return;
    }
    const refused = txn.cancellation?.phase === 'rejected';
    setError(refused ? txn.lastError?.message || "The seller doesn't allow cancelling this ticket." : fallback);
    setStage(refused ? 'refused' : 'choose');
  };

  const getQuote = async () => {
    setError(null);
    setStage('quoting');
    try {
      await api.cancelOrder({ transactionId: ticket.transactionId, step: 'quote', reasonCode, ...partial });
    } catch (e: any) {
      setError(e?.message || 'Could not reach the seller. Please try again.');
      setStage('choose');
      return;
    }
    const txn = await waitForPhase(['quoted']);
    if (txn?.cancellation?.phase === 'quoted') {
      setQuote(txn.cancellation.quote);
      setStage('quoted');
    } else fail(txn, "The seller couldn't give the cancellation charges. Please try again.", 'quote');
  };

  const confirm = async () => {
    setError(null);
    setStage('cancelling');
    try {
      await api.cancelOrder({ transactionId: ticket.transactionId, step: 'confirm' });
    } catch (e: any) {
      setError(e?.message || 'Could not reach the seller. Please try again.');
      setStage('quoted');
      return;
    }
    const txn = await waitForPhase(['cancelled', 'partially_cancelled']);
    if (txn && ['cancelled', 'partially_cancelled'].includes(txn.cancellation?.phase)) {
      setStage('done');
      onDone();
    } else fail(txn, "The seller couldn't cancel the tickets. Please try again.", 'confirm');
  };

  const sheet = isDarkMode ? '#1F2937' : '#FFFFFF';
  const inset = isDarkMode ? '#111827' : '#F9FAFB';
  const line1 = isDarkMode ? '#374151' : '#E5E7EB';
  const soft = isDarkMode ? '#374151' : '#F3F4F6';
  const pickedBg = isDarkMode ? 'rgba(239,68,68,0.12)' : '#FEF2F2';
  const terms = cancellationTermsText(ticket.order);

  const Option = ({ on, onPress, title, sub }: { on: boolean; onPress: () => void; title: string; sub?: string }) => (
    <TouchableOpacity
      onPress={onPress}
      disabled={busy}
      style={[styles.option, { borderColor: on ? '#F87171' : line1, backgroundColor: on ? pickedBg : 'transparent' }]}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
    >
      <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={20} color={on ? RED : c.textSecondary} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.optionTitle, { color: c.text }]}>{title}</Text>
        {sub ? <Text style={[styles.small, { color: c.textSecondary }]}>{sub}</Text> : null}
      </View>
    </TouchableOpacity>
  );

  const Btn = ({ label, onPress, kind = 'red', disabled }: { label: string; onPress: () => void; kind?: 'red' | 'soft' | 'orange'; disabled?: boolean }) => (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      style={[
        styles.btn,
        { backgroundColor: disabled ? '#9CA3AF' : kind === 'red' ? RED : kind === 'orange' ? '#F97316' : soft },
      ]}
    >
      <Text style={[styles.btnText, { color: kind === 'soft' && !disabled ? c.text : '#fff' }]}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <Modal visible transparent animationType="slide" onRequestClose={() => !busy && onClose()}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { backgroundColor: sheet, paddingBottom: insets.bottom + 20 }]}>
          <View style={styles.head}>
            <Text style={[styles.title, { color: c.text }]}>Cancel tickets</Text>
            <TouchableOpacity onPress={onClose} disabled={busy} accessibilityLabel="Close" hitSlop={10}>
              <Ionicons name="close" size={24} color={c.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={{ gap: 12 }} keyboardShouldPersistTaps="handled">
            {(stage === 'choose' || stage === 'quoting') && (
              <>
                <Option on={scope === 'all'} onPress={() => setScope('all')} title="The whole booking" />
                {/* One type with 2+ tickets (2 adults) can lose some too */}
                {(lines.length > 1 || lines.some((l: any) => l.count > 1)) &&
                  lines.map((l: any) => (
                    <Option
                      key={l.id}
                      on={scope === l.id}
                      onPress={() => { setScope(l.id); setCount(1); }}
                      title={`Some ${l.name}`}
                      sub={`${l.count} in this booking`}
                    />
                  ))}

                {line && line.count > 1 ? (
                  <View style={styles.row}>
                    <Text style={[styles.body, { color: c.text }]}>How many to cancel</Text>
                    <View style={styles.stepper}>
                      <TouchableOpacity accessibilityLabel="Fewer" disabled={count <= 1 || busy} onPress={() => setCount(count - 1)} style={[styles.stepBtn, { backgroundColor: soft, opacity: count <= 1 ? 0.4 : 1 }]}>
                        <Ionicons name="remove" size={18} color={c.text} />
                      </TouchableOpacity>
                      <Text style={[styles.count, { color: c.text }]}>{count}</Text>
                      <TouchableOpacity accessibilityLabel="More" disabled={count >= line.count || busy} onPress={() => setCount(count + 1)} style={[styles.stepBtn, { backgroundColor: soft, opacity: count >= line.count ? 0.4 : 1 }]}>
                        <Ionicons name="add" size={18} color={c.text} />
                      </TouchableOpacity>
                    </View>
                  </View>
                ) : null}

                {terms ? <Text style={[styles.small, { color: c.textSecondary }]}>Seller's terms: {terms}</Text> : null}

                <Text style={[styles.label, { color: c.text }]}>Why are you cancelling?</Text>
                <TouchableOpacity
                  onPress={() => setReasonOpen((o) => !o)}
                  disabled={busy}
                  style={[styles.select, { borderColor: reasonOpen ? '#F87171' : line1, backgroundColor: isDarkMode ? '#232838' : '#FFFFFF' }]}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: reasonOpen }}
                >
                  <Text style={[styles.body, { flex: 1, color: reasonCode ? c.text : c.textSecondary }]} numberOfLines={2}>
                    {CUSTOMER_CANCEL_REASONS.find((r) => r.code === reasonCode)?.label || 'Choose a reason'}
                  </Text>
                  <Ionicons name={reasonOpen ? 'chevron-up' : 'chevron-down'} size={18} color={c.textSecondary} />
                </TouchableOpacity>
                {reasonOpen ? (
                  <View style={[styles.menu, { borderColor: line1 }]}>
                    {CUSTOMER_CANCEL_REASONS.map((r, i) => {
                      const on = reasonCode === r.code;
                      return (
                        <TouchableOpacity
                          key={r.code}
                          onPress={() => { setReasonCode(r.code); setReasonOpen(false); }}
                          style={[styles.menuItem, i > 0 && { borderTopWidth: 1, borderTopColor: line1 }, on && { backgroundColor: pickedBg }]}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: on }}
                        >
                          <Text style={[styles.body, { flex: 1, color: c.text }]}>{r.label}</Text>
                          {on ? <Ionicons name="checkmark" size={18} color={RED} /> : null}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                ) : null}

                <Btn label={stage === 'quoting' ? 'Asking the seller…' : 'See refund'} onPress={getQuote} disabled={busy || !reasonCode} />
                {stage === 'quoting' ? <ActivityIndicator color={RED} /> : null}
              </>
            )}

            {(stage === 'quoted' || stage === 'cancelling') && quote && (
              <>
                {quote.given === false ? (
                  <View style={[styles.inset, { backgroundColor: inset }]}>
                    <Text style={[styles.optionTitle, { color: c.text }]}>The seller didn't include the refund amount</Text>
                    <Text style={[styles.small, { color: c.textSecondary, marginTop: 4 }]}>
                      You can still confirm. The refund will show on your ticket when the seller sends it.
                    </Text>
                  </View>
                ) : (
                  <View style={[styles.inset, { backgroundColor: inset, gap: 8 }]}>
                    <View style={styles.row}>
                      <Text style={[styles.body, { color: c.textSecondary }]}>Tickets cancelled</Text>
                      <Text style={[styles.body, { color: c.text }]}>{money(quote.refundGross ?? quote.refund)}</Text>
                    </View>
                    <View style={styles.row}>
                      <Text style={[styles.body, { color: c.textSecondary }]}>Cancellation charges</Text>
                      <Text style={[styles.body, { color: c.text }]}>− {money(quote.charges)}</Text>
                    </View>
                    <View style={[styles.row, styles.total, { borderTopColor: line1 }]}>
                      <Text style={[styles.body, styles.green]}>You get back</Text>
                      <Text style={[styles.body, styles.green]}>{money(quote.refund)}</Text>
                    </View>
                  </View>
                )}
                <Text style={[styles.small, { color: c.textSecondary }]}>Nothing is cancelled until you confirm.</Text>
                <View style={styles.pair}>
                  <View style={{ flex: 1 }}><Btn label="Keep tickets" kind="soft" onPress={onClose} disabled={busy} /></View>
                  <View style={{ flex: 1 }}><Btn label={stage === 'cancelling' ? 'Cancelling…' : 'Confirm cancellation'} onPress={confirm} disabled={busy} /></View>
                </View>
              </>
            )}

            {stage === 'done' && (
              <>
                <Text style={[styles.body, { color: c.text }]}>
                  Cancelled.{quote && quote.given !== false ? ` ${money(quote.refund)} will be refunded.` : ''}
                </Text>
                <Btn label="Done" kind="orange" onPress={onClose} />
              </>
            )}

            {stage === 'waiting' && (
              <>
                <View style={[styles.inset, { backgroundColor: inset }]}>
                  <Text style={[styles.optionTitle, { color: c.text }]}>
                    {waitingFor === 'confirm' ? 'Your cancellation is with the seller' : 'Your request is with the seller'}
                  </Text>
                  <Text style={[styles.small, { color: c.textSecondary, marginTop: 4 }]}>
                    {waitingFor === 'confirm'
                      ? "They haven't confirmed it yet. Your ticket will update here when they do."
                      : "They haven't sent the refund details yet. Your ticket will update here when they do."}
                  </Text>
                </View>
                <View style={styles.pair}>
                  <View style={{ flex: 1 }}><Btn label="Close" kind="soft" onPress={onClose} /></View>
                  <View style={{ flex: 1 }}><Btn label="Try again" onPress={waitingFor === 'confirm' ? confirm : getQuote} /></View>
                </View>
              </>
            )}

            {stage === 'refused' && <Btn label="Keep my tickets" kind="orange" onPress={onClose} />}

            {error ? <Text style={[styles.body, { color: RED }]}>{error}</Text> : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 18, maxHeight: '90%' },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  title: { fontSize: 19, fontWeight: fontWeight.bold },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1.5, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12 },
  optionTitle: { fontSize: 14, fontWeight: fontWeight.semibold },
  label: { fontSize: 14, fontWeight: fontWeight.bold, marginTop: 4 },
  body: { fontSize: 14 },
  select: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 13 },
  menu: { borderWidth: 1, borderRadius: 12, overflow: 'hidden' },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12 },
  small: { fontSize: 12, lineHeight: 17 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepBtn: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  count: { width: 20, textAlign: 'center', fontSize: 16, fontWeight: fontWeight.bold },
  inset: { borderRadius: 14, padding: 14 },
  total: { borderTopWidth: 1, paddingTop: 8 },
  green: { color: '#16A34A', fontWeight: fontWeight.bold },
  pair: { flexDirection: 'row', gap: 12 },
  btn: { borderRadius: 14, paddingVertical: 14, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontSize: 14, fontWeight: fontWeight.bold },
});
