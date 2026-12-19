// Speak to Isha: the phone's own speech recogniser turns speech into the
// composer's text as you talk: Indian English (which also copes with Hinglish),
// Hindi or Kannada, picked while listening and remembered.
// Nothing is sent until you press send, so you can fix a misheard word first.
// Where the phone has no recogniser the mic simply doesn't show.
import { useCallback, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const VOICE_LANGS = [
  { code: 'en-IN', label: 'English' },
  { code: 'hi-IN', label: 'हिंदी' },
  { code: 'kn-IN', label: 'ಕನ್ನಡ' },
] as const;
export type VoiceLang = (typeof VOICE_LANGS)[number]['code'];
const LANG_STORAGE = 'prayana.isha.voiceLang.v1';
export const isVoiceLang = (v: unknown): v is VoiceLang => VOICE_LANGS.some((l) => l.code === v);

type SpeechModule = {
  isRecognitionAvailable: () => boolean;
  requestPermissionsAsync: () => Promise<{ granted: boolean; canAskAgain?: boolean }>;
  start: (opts: Record<string, unknown>) => void;
  stop: () => void;
  abort: () => void;
  addListener: (event: string, fn: (e: any) => void) => { remove: () => void };
};

let speech: SpeechModule | null = null;
try {
  // Not in every build (Expo Go, an older APK): then there's just no mic
  speech = require('expo-speech-recognition').ExpoSpeechRecognitionModule as SpeechModule;
} catch {
  speech = null;
}

function available() {
  try {
    return !!speech && speech.isRecognitionAvailable();
  } catch {
    return false;
  }
}

// What the recogniser's error codes mean to someone holding the phone
export function voiceErrorText(code: string | undefined) {
  switch (code) {
    case 'not-allowed':
      return 'Allow the microphone in Settings to speak to Isha.';
    case 'no-speech':
    case 'speech-timeout':
      return "Didn't catch that. Tap the mic and try again.";
    case 'network':
      return 'Voice needs a connection. Type instead, or try again.';
    case 'language-not-supported':
      return "This phone's voice typing doesn't have that language yet. Try English.";
    case 'busy':
      return 'The microphone is busy. Try again in a moment.';
    case 'aborted':
      return null;
    default:
      return "Voice didn't work this time. Try again.";
  }
}

/**
 * `text` is what's in the composer when listening starts; speech is added
 * after it. `onText` gets the composer's new text as words arrive.
 */
export function useVoiceInput(onText: (text: string) => void) {
  const [supported] = useState(available);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const base = useRef('');
  const onTextRef = useRef(onText);
  onTextRef.current = onText;
  const errorTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [lang, setLangState] = useState<VoiceLang>('en-IN');
  const langRef = useRef<VoiceLang>('en-IN');
  const restartTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(LANG_STORAGE)
      .then((v) => {
        if (isVoiceLang(v)) {
          langRef.current = v;
          setLangState(v);
        }
      })
      .catch(() => {});
  }, []);

  const showError = useCallback((msg: string | null) => {
    setError(msg);
    if (errorTimer.current) clearTimeout(errorTimer.current);
    if (msg) errorTimer.current = setTimeout(() => setError(null), 4000);
  }, []);

  useEffect(() => {
    if (!supported || !speech) return;
    const subs = [
      speech.addListener('start', () => setListening(true)),
      speech.addListener('end', () => setListening(false)),
      speech.addListener('result', (e: any) => {
        const said = String(e?.results?.[0]?.transcript || '').trim();
        if (!said) return;
        const lead = base.current.trim();
        onTextRef.current(lead ? `${lead} ${said}` : said);
      }),
      // Listening ended without any words
      speech.addListener('nomatch', () => {
        setListening(false);
        showError(voiceErrorText('no-speech'));
      }),
      speech.addListener('error', (e: any) => {
        setListening(false);
        // A language the phone can't do: back to English, so the next tap works
        if (e?.error === 'language-not-supported' && langRef.current !== 'en-IN') {
          const name = VOICE_LANGS.find((l) => l.code === langRef.current)?.label || 'that language';
          langRef.current = 'en-IN';
          setLangState('en-IN');
          AsyncStorage.setItem(LANG_STORAGE, 'en-IN').catch(() => {});
          showError(`This phone's voice typing doesn't have ${name} yet. Switched back to English.`);
          return;
        }
        // 'aborted' (our own stop or language switch) says nothing, and
        // mustn't wipe a message that's showing
        const msg = voiceErrorText(e?.error);
        if (msg) showError(msg);
      }),
    ];
    return () => {
      subs.forEach((s) => s.remove());
      try {
        speech?.abort();
      } catch {
        /* already stopped */
      }
      if (errorTimer.current) clearTimeout(errorTimer.current);
      if (restartTimer.current) clearTimeout(restartTimer.current);
    };
  }, [supported, showError]);

  const listen = useCallback(() => {
    if (!speech) return;
    try {
      speech.start({
        lang: langRef.current,
        interimResults: true,
        continuous: false,
        addsPunctuation: true,
        // Short pauses don't end it; a longer silence does
        androidIntentOptions: { EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS: 2000 },
      });
      setListening(true);
    } catch {
      showError(voiceErrorText(undefined));
    }
  }, [showError]);

  const start = useCallback(
    async (currentText: string) => {
      if (!speech) return;
      showError(null);
      const perm = await speech.requestPermissionsAsync().catch(() => ({ granted: false }));
      if (!perm.granted) {
        showError(voiceErrorText('not-allowed'));
        return;
      }
      base.current = currentText;
      listen();
    },
    [showError, listen],
  );

  // Switching language while listening starts again in the new one, keeping
  // what was in the composer before the mic was tapped
  const setLang = useCallback(
    (next: VoiceLang) => {
      if (next === langRef.current) return;
      langRef.current = next;
      setLangState(next);
      AsyncStorage.setItem(LANG_STORAGE, next).catch(() => {});
      if (!listening || !speech) return;
      try {
        speech.abort();
      } catch {
        /* already stopped */
      }
      onTextRef.current(base.current);
      if (restartTimer.current) clearTimeout(restartTimer.current);
      restartTimer.current = setTimeout(listen, 350);
    },
    [listening, listen],
  );

  const stop = useCallback(() => {
    try {
      speech?.stop();
    } catch {
      /* already stopped */
    }
    setListening(false);
  }, []);

  return { supported, listening, error, start, stop, lang, setLang };
}
