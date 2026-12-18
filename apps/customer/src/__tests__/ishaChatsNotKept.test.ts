// Isha's chats live only while the app is open: nothing about them is written
// to the phone, and what older builds left there is wiped on start.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useChatStore } from '../components/chat/useChatStore';

const OLD_KEYS = [
  'prayana.isha.conversations.v1',
  'prayana.isha.session.v1',
  'prayana.chat.sessionId',
];

test('chats from an older build are wiped on start and never loaded', async () => {
  await AsyncStorage.setItem(
    OLD_KEYS[0],
    JSON.stringify([{ id: 'c1', title: 'Old chat', messages: [] }])
  );
  await AsyncStorage.setItem(OLD_KEYS[1], JSON.stringify({ sessionId: 's1', sessionKey: 'k1' }));
  await AsyncStorage.setItem(OLD_KEYS[2], 's0');

  await useChatStore.getState().hydrate();

  assert.deepEqual(useChatStore.getState().conversationHistory, []);
  for (const k of OLD_KEYS) assert.equal(await AsyncStorage.getItem(k), null, k);
});

test('a chat is listed while the app is open but never written to the phone', async () => {
  useChatStore.setState({
    messages: [
      { id: 'u1', role: 'user', content: 'Weekend in Goa?', timestamp: new Date().toISOString() },
      {
        id: 'a1',
        role: 'assistant',
        content: 'Here is a plan.',
        timestamp: new Date().toISOString(),
      },
    ] as any,
    currentSessionId: 's2',
    currentSessionKey: 'k2',
  });
  useChatStore.getState().saveConversation();

  assert.equal(useChatStore.getState().conversationHistory.length, 1);
  const keys = await (AsyncStorage as any).getAllKeys();
  assert.ok(!keys.some((k: string) => /conversation|session/i.test(k)), keys.join(','));
});
