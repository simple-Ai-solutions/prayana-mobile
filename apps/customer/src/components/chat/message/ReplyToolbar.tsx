import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import Toast from 'react-native-toast-message';
import { useIsha, type IshaPalette } from '../ishaTheme';
import { useChatStore } from '../useChatStore';

type ToolProps = {
  t: IshaPalette;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  color?: string;
  label: string;
  onPress: () => void;
  selected?: boolean;
};

function ToolButton({ t, icon, color, label, onPress, selected }: ToolProps) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={selected !== undefined ? { selected } : undefined}
      style={({ pressed }) => [styles.btn, pressed && { backgroundColor: t.sunken }]}
    >
      <Ionicons name={icon} size={17} color={color || t.faint} />
    </Pressable>
  );
}

// What a 👎 most often means; the pick goes to the team with the rating
export const DOWN_REASONS = ['Wrong place', 'Wrong price', 'Too long', 'Not helpful'] as const;

/**
 * Copy, rate (saved, and sent to the team) and, on the latest reply,
 * regenerate. A 👎 asks what went wrong, one tap.
 */
export default function ReplyToolbar({
  messageId,
  content,
  isLatest,
  feedback = null,
  feedbackNote = null,
}: {
  messageId: string;
  content: string;
  isLatest: boolean;
  feedback?: 'up' | 'down' | null;
  feedbackNote?: string | null;
}) {
  const t = useIsha();
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    []
  );

  const copy = useCallback(async () => {
    try {
      await Clipboard.setStringAsync(content);
      Haptics.selectionAsync().catch(() => {});
      setCopied(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      Toast.show({ type: 'error', text1: "Couldn't copy that" });
    }
  }, [content]);

  const rate = (value: 'up' | 'down') => {
    useChatStore.getState().rateReply(messageId, feedback === value ? null : value);
    Haptics.selectionAsync().catch(() => {});
    // A 👎 thanks you once a reason is picked, below
    if (value === 'up' && feedback !== 'up') {
      Toast.show({ type: 'success', text1: 'Thanks for the feedback', visibilityTime: 2000 });
    }
  };

  const why = (reason: string) => {
    const next = feedbackNote === reason ? null : reason;
    useChatStore.getState().rateReply(messageId, 'down', next);
    Haptics.selectionAsync().catch(() => {});
    if (next)
      Toast.show({
        type: 'success',
        text1: "Thanks. We'll use this to improve Isha",
        visibilityTime: 2000,
      });
  };

  return (
    <View>
      <View style={styles.row}>
        <ToolButton
          t={t}
          icon={copied ? 'checkmark' : 'copy-outline'}
          color={copied ? t.text : undefined}
          label={copied ? 'Copied' : 'Copy reply'}
          onPress={copy}
        />
        <ToolButton
          t={t}
          icon={feedback === 'up' ? 'thumbs-up' : 'thumbs-up-outline'}
          color={feedback === 'up' ? t.text : undefined}
          label="Good reply"
          selected={feedback === 'up'}
          onPress={() => rate('up')}
        />
        <ToolButton
          t={t}
          icon={feedback === 'down' ? 'thumbs-down' : 'thumbs-down-outline'}
          color={feedback === 'down' ? t.text : undefined}
          label="Bad reply"
          selected={feedback === 'down'}
          onPress={() => rate('down')}
        />
        {isLatest && (
          <ToolButton
            t={t}
            icon="refresh"
            label="Regenerate reply"
            onPress={() => useChatStore.getState().regenerateLastResponse()}
          />
        )}
      </View>
      {feedback === 'down' && (
        <View
          style={styles.why}
          accessibilityRole="radiogroup"
          accessibilityLabel="What went wrong?"
        >
          <Text style={[styles.whyLabel, { color: t.muted }]}>What went wrong?</Text>
          {DOWN_REASONS.map((r) => {
            const on = feedbackNote === r;
            return (
              <Pressable
                key={r}
                onPress={() => why(r)}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                style={({ pressed }) => [
                  styles.reason,
                  on
                    ? { backgroundColor: t.ink, borderColor: t.ink }
                    : { borderColor: t.borderStrong },
                  pressed && !on && { backgroundColor: t.sunken },
                ]}
              >
                <Text style={[styles.reasonText, { color: on ? t.onInk : t.body }]}>{r}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 2, marginLeft: -8 },
  btn: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  why: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 2 },
  whyLabel: { fontSize: 12.5, marginRight: 2 },
  reason: {
    height: 30,
    paddingHorizontal: 12,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reasonText: { fontSize: 12.5, fontWeight: '500' },
});
