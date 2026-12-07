import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { signUp } from '../account';
import { Btn } from '../components/ui';
import { ApiError } from '../net/api';
import { isRoomCode } from '../net/protocol';
import { session } from '../net/session';
import { useSession } from '../net/useSession';
import { useStore } from '../store';
import { C, F } from '../theme';

export default function Online() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ kod?: string }>();
  const { profile } = useStore();
  const net = useSession();
  const [name, setName] = useState('');
  const [code, setCode] = useState(typeof params.kod === 'string' ? params.kod.toUpperCase() : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const waitingRoom = useRef(false);

  useEffect(() => {
    if (profile) session.connect();
  }, [profile]);

  // a room arrived after we asked for one: go to the lobby
  useEffect(() => {
    if (waitingRoom.current && net.room) {
      waitingRoom.current = false;
      setBusy(false);
      router.replace('/lobi');
    }
  }, [net.room]);

  useEffect(() => {
    if (net.error && waitingRoom.current) {
      waitingRoom.current = false;
      setBusy(false);
    }
  }, [net.error]);

  const register = async () => {
    setError(null);
    setBusy(true);
    try {
      await signUp(name);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Bir şeyler ters gitti.');
    } finally {
      setBusy(false);
    }
  };

  const create = () => {
    session.clearError();
    waitingRoom.current = true;
    setBusy(true);
    session.send({ t: 'create' });
  };

  const join = () => {
    const c = code.trim().toUpperCase();
    if (!isRoomCode(c)) {
      setError('Oda kodu 4 karakter olmalı.');
      return;
    }
    setError(null);
    session.clearError();
    waitingRoom.current = true;
    setBusy(true);
    session.send({ t: 'join', code: c });
  };

  const shownError = error ?? net.error;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.night }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingTop: insets.top + 20, paddingBottom: insets.bottom + 28, paddingHorizontal: 22, gap: 16 }}
      >
        <Text style={styles.title}>Arkadaşlarla oyna</Text>

        {!profile ? (
          <View style={styles.card}>
            <Text style={styles.h}>Takma adın</Text>
            <Text style={styles.body}>Arkadaşların seni bu adla görecek. Şifre gerekmez, hesabın bu telefona kaydedilir.</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Örn. Gece Kuşu"
              placeholderTextColor={C.muted}
              maxLength={16}
              autoCorrect={false}
              style={styles.input}
              returnKeyType="done"
              onSubmitEditing={register}
              accessibilityLabel="Takma ad"
            />
            <Btn kind="gold" label="Devam" onPress={register} disabled={busy || name.trim().length < 2} />
          </View>
        ) : (
          <>
            <Text style={styles.body}>
              Merhaba <Text style={{ color: C.gold, fontFamily: F.bold }}>{profile.name}</Text>.{' '}
              {net.status === 'online' ? 'Sunucuya bağlısın.' : net.status === 'connecting' ? 'Bağlanıyor…' : 'Sunucuya bağlanılamadı, tekrar deneniyor.'}
            </Text>
            <View style={styles.card}>
              <Text style={styles.h}>Oda kur</Text>
              <Text style={styles.body}>Bir kod alırsın, arkadaşlarına gönderirsin. Eksik koltukları istersen botlar doldurur.</Text>
              <Btn kind="gold" label="Oda kur" onPress={create} disabled={busy} />
            </View>
            <View style={styles.card}>
              <Text style={styles.h}>Odaya katıl</Text>
              <TextInput
                value={code}
                onChangeText={(v) => setCode(v.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                placeholder="KOD"
                placeholderTextColor={C.muted}
                maxLength={4}
                autoCapitalize="characters"
                autoCorrect={false}
                style={[styles.input, styles.code]}
                returnKeyType="go"
                onSubmitEditing={join}
                accessibilityLabel="Oda kodu"
              />
              <Btn label="Katıl" onPress={join} disabled={busy || code.length !== 4} />
            </View>
          </>
        )}

        {busy && <ActivityIndicator color={C.gold} />}
        {shownError && <Text style={styles.error}>{shownError}</Text>}

        <Btn kind="ghost" label="Geri" onPress={() => router.back()} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  title: { color: C.ink, fontFamily: F.display, fontSize: 28 },
  card: { backgroundColor: C.panel, borderRadius: 22, padding: 18, gap: 10 },
  h: { color: C.ink, fontFamily: F.bold, fontSize: 17 },
  body: { color: C.soft, fontFamily: F.body, fontSize: 15, lineHeight: 21 },
  input: {
    minHeight: 54,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: C.line,
    backgroundColor: '#121a2b',
    color: C.ink,
    fontFamily: F.medium,
    fontSize: 17,
    paddingHorizontal: 16,
  },
  code: { fontFamily: F.display, fontSize: 26, letterSpacing: 8, textAlign: 'center' },
  error: { color: C.danger, fontFamily: F.medium, fontSize: 15, textAlign: 'center' },
});
