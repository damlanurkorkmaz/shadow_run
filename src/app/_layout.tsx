import { Rubik_400Regular, Rubik_500Medium, Rubik_700Bold } from '@expo-google-fonts/rubik';
import { SpicyRice_400Regular } from '@expo-google-fonts/spicy-rice';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import { loadAccount } from '../account';
import { loadLang, useLang } from '../i18n';
import { holdMusic, preloadSounds, setMusic } from '../sound';
import { loadProfile } from '../store';
import { C } from '../theme';

export default function RootLayout() {
  const [loaded] = useFonts({
    SpicyRice_400Regular,
    Rubik_400Regular,
    Rubik_500Medium,
    Rubik_700Bold,
  });

  const lang = useLang();
  const [langReady, setLangReady] = useState(false);

  useEffect(() => {
    loadLang().finally(() => setLangReady(true));
    loadProfile().then(loadAccount);
    preloadSounds();
    setMusic('menu');
    // iOS stops audio in the background; pick the track up again on return
    const sub = AppState.addEventListener('change', (st) => holdMusic('arka', st !== 'active'));
    return () => sub.remove();
  }, []);

  if (!loaded || !langReady) return <View style={{ flex: 1, backgroundColor: C.night }} />;

  return (
    <>
      <StatusBar style="light" />
      {/* a new language remounts every screen, so all texts switch at once */}
      <Stack
        key={lang}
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
