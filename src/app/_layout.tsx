import { Rubik_400Regular, Rubik_500Medium, Rubik_700Bold } from '@expo-google-fonts/rubik';
import { RubikWetPaint_400Regular } from '@expo-google-fonts/rubik-wet-paint';
import { SpicyRice_400Regular } from '@expo-google-fonts/spicy-rice';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';
import { loadAccount } from '../account';
import { preloadSounds } from '../sound';
import { loadProfile } from '../store';
import { C } from '../theme';

export default function RootLayout() {
  const [loaded] = useFonts({
    RubikWetPaint_400Regular,
    SpicyRice_400Regular,
    Rubik_400Regular,
    Rubik_500Medium,
    Rubik_700Bold,
  });

  useEffect(() => {
    loadProfile().then(loadAccount);
    preloadSounds();
  }, []);

  if (!loaded) return <View style={{ flex: 1, backgroundColor: C.night }} />;

  return (
    <>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: C.night },
          animation: 'fade',
        }}
      >
        <Stack.Screen name="oyun" options={{ gestureEnabled: false }} />
        <Stack.Screen name="egitim" options={{ gestureEnabled: false }} />
        <Stack.Screen name="cevrimici-oyun" options={{ gestureEnabled: false }} />
      </Stack>
    </>
  );
}
