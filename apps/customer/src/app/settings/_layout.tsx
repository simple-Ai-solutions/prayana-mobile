import { Stack } from 'expo-router';
import { TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { colors, fontSize, fontWeight } from '@prayana/shared-ui';
import { goBack } from '../../lib/goBack';

export default function SettingsLayout() {
  const router = useRouter();

  return (
    <Stack
      screenOptions={{
        headerStyle: {
          backgroundColor: colors.surface,
        },
        headerTitleStyle: {
          fontSize: fontSize.lg,
          fontWeight: fontWeight.bold,
          color: colors.text,
        },
        headerTintColor: colors.text,
        headerShadowVisible: false,
        headerBackTitle: '',
        headerLeft: () => (
          <TouchableOpacity
            onPress={() => goBack('/(tabs)/profile')}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            style={{ marginRight: 8 }}
          >
            <Ionicons name="arrow-back" size={24} color={colors.text} />
          </TouchableOpacity>
        ),
      }}
    >
      <Stack.Screen
        name="index"
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="edit-profile"
        options={{ title: 'Edit Profile' }}
      />
      <Stack.Screen
        name="notifications"
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="saved-places"
        options={{ title: 'Saved Places' }}
      />
      <Stack.Screen
        name="help"
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="privacy"
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="country"
        options={{ title: 'Country & Currency' }}
      />
    </Stack>
  );
}
