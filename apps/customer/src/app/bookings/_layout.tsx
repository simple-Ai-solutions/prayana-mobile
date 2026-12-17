import { Stack } from 'expo-router';

export default function BookingsLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen name="[id]" />
      <Stack.Screen name="memories/[id]" />
      <Stack.Screen name="package/[id]" />
      <Stack.Screen name="ride/[id]" />
    </Stack>
  );
}
