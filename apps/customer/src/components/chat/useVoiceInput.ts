// Speak to Isha: the phone's own speech recogniser turns speech into the
// composer's text as you talk (Indian English, which also copes with Hinglish).
// Nothing is sent until you press send, so you can fix a misheard word first.
// Where the phone has no recogniser the mic simply doesn't show.
import { useCallback, useEffect, useRef, useState } from 'react';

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
        showError(voiceErrorText(e?.error));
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
    };
  }, [supported, showError]);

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
      try {
        speech.start({
          lang: 'en-IN',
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
    },
    [showError],
  );

  const stop = useCallback(() => {
    try {
      speech?.stop();
    } catch {
      /* already stopped */
    }
    setListening(false);
  }, []);

  return { supported, listening, error, start, stop };
}
