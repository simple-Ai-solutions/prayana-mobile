// Loaded first (see index.ts), before expo-router pulls in any screen, so the
// filters are in place by the time libraries print at import.
//
// Expo Go on Android prints a red error the moment expo-notifications is
// imported: remote push was removed from Expo Go in SDK 53. It is expected
// there, local notifications still work, and real builds are unaffected, so
// the development overlay hides it. (The app also skips push registration in
// Expo Go: see app/_layout.tsx.)
import { LogBox } from 'react-native';

if (__DEV__) {
  LogBox.ignoreLogs([
    'expo-notifications: Android Push notifications (remote notifications) functionality provided by expo-notifications was removed from Expo Go',
    '`expo-notifications` functionality is not fully supported in Expo Go',
  ]);
}
