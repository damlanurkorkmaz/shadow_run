import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { deleteAccount, rename } from '../account';
import { Btn } from '../components/ui';
import { ApiError } from '../net/api';
import { session } from '../net/session';
import { useStore } from '../store';
import { C, F } from '../theme';

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const { profile, lights, rounds } = useStore();
  const [name, setName] = useState(profile?.name ?? '');
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await rename(name);
      setMsg({ text: 'Kaydedildi.' });
    } catch (e) {
      setMsg({ text: e instanceof ApiError ? e.message : 'Kaydedilemedi.', bad: true });
    } finally {
      setBusy(false);
    }
  };

  const remove = () => {
    Alert.alert(
      'Hesabın silinsin mi?',
      'Takma adın, ışıkların ve istatistiklerin sunucudan kalıcı olarak silinir. Bu geri alınamaz.',
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Sil',
          style: 'destructive',
          onPress: async () => {
            setBusy(true);
            try {
              session.disconnect();
              await deleteAccount();
              router.dismissTo('/');
            } catch (e) {
              setMsg({ text: e instanceof ApiError ? e.message : 'Silinemedi, tekrar dene.', bad: true });
              setBusy(false);
            }
          },
        },
      ],
    );
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.night }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingTop: insets.top + 20, paddingBottom: insets.bottom + 28, paddingHorizontal: 22, gap: 16 }}
      >
        <Text style={styles.title}>Profil</Text>

        {profile ? (
          <>
            <View style={styles.stats}>
              <Stat label="Işık" value={profile.lights} />
              <Stat label="Online tur" value={profile.rounds} />
              <Stat label="Galibiyet" value={profile.wins} />
            </View>
            <View style={styles.card}>
              <Text style={styles.h}>Takma ad</Text>
              <TextInput
                value={name}
                onChangeText={setName}
                maxLength={16}
                autoCorrect={false}
                style={styles.input}
                accessibilityLabel="Takma ad"
              />
              <Btn label="Kaydet" onPress={save} disabled={busy || name.trim() === profile.name || name.trim().length < 2} />
            </View>
            {msg && <Text style={[styles.msg, msg.bad && { color: C.danger }]}>{msg.text}</Text>}
            <View style={styles.card}>
              <Text style={styles.h}>Hesabı sil</Text>
              <Text style={styles.body}>Sunucudaki her şey silinir. Bu telefondaki çevrimdışı ilerlemen kalır.</Text>
              <Btn label="Hesabımı sil" onPress={remove} disabled={busy} style={{ backgroundColor: C.dangerBg }} />
            </View>
          </>
        ) : (
          <View style={styles.card}>
            <Text style={styles.body}>
              Henüz online hesabın yok. Bu telefonda {rounds} tur oynadın, {lights.toLocaleString('tr-TR')} ışık topladın.
            </Text>
            <Btn kind="gold" label="Takma ad seç" onPress={() => router.replace('/cevrimici')} />
          </View>
        )}
        <Btn kind="ghost" label="Geri" onPress={() => router.back()} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const Stat = ({ label, value }: { label: string; value: number }) => (
  <View style={styles.stat}>
    <Text style={styles.statVal}>{value.toLocaleString('tr-TR')}</Text>
    <Text style={styles.statLbl}>{label}</Text>
  </View>
);

const styles = StyleSheet.create({
  title: { color: C.ink, fontFamily: F.display, fontSize: 28 },
  stats: { flexDirection: 'row', gap: 10 },
  stat: { flex: 1, backgroundColor: C.panel, borderRadius: 18, padding: 14, gap: 2 },
  statVal: { color: C.gold, fontFamily: F.display, fontSize: 20 },
  statLbl: { color: C.muted, fontFamily: F.body, fontSize: 12 },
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
  msg: { color: C.gold, fontFamily: F.medium, fontSize: 15, textAlign: 'center' },
});
