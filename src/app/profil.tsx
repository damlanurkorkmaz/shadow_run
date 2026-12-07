import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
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
        contentContainerStyle={{
          flexGrow: 1,
          paddingTop: insets.top + 12,
          paddingBottom: insets.bottom + 14,
          paddingLeft: insets.left + 18,
          paddingRight: insets.right + 18,
          gap: 14,
        }}
      >
        <View style={styles.header}>
          <Pressable accessibilityRole="button" accessibilityLabel="Geri" onPress={() => router.back()} hitSlop={10} style={styles.back}>
            <Ionicons name="chevron-back" size={24} color={C.ink} />
          </Pressable>
          <Text style={styles.title}>Profil</Text>
          {profile && <Text style={styles.who}>{profile.name}</Text>}
        </View>

        {profile ? (
          <View style={styles.split}>
            <View style={styles.stats}>
              <Stat label="Işık" value={profile.lights} />
              <Stat label="Online tur" value={profile.rounds} />
              <Stat label="Galibiyet" value={profile.wins} />
            </View>
            <View style={{ flex: 1, gap: 12 }}>
              <View style={styles.card}>
                <Text style={styles.h}>Takma ad</Text>
                <View style={styles.inline}>
                  <TextInput
                    value={name}
                    onChangeText={setName}
                    maxLength={16}
                    autoCorrect={false}
                    style={[styles.input, { flex: 1 }]}
                    accessibilityLabel="Takma ad"
                  />
                  <Btn
                    label="Kaydet"
                    onPress={save}
                    disabled={busy || name.trim() === profile.name || name.trim().length < 2}
                    style={{ width: 130 }}
                  />
                </View>
                {msg && <Text style={[styles.msg, msg.bad && { color: C.danger }]}>{msg.text}</Text>}
              </View>
              <View style={[styles.card, styles.inline]}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.h}>Hesabı sil</Text>
                  <Text style={styles.body}>Sunucudaki her şey silinir. Bu telefondaki çevrimdışı ilerlemen kalır.</Text>
                </View>
                <Btn label="Hesabımı sil" onPress={remove} disabled={busy} style={{ width: 170, backgroundColor: C.dangerBg }} />
              </View>
            </View>
          </View>
        ) : (
          <View style={[styles.card, styles.inline]}>
            <Ionicons name="person-circle" size={44} color={C.gold} />
            <Text style={[styles.body, { flex: 1 }]}>
              Henüz online hesabın yok. Bu telefonda {rounds} tur oynadın, {lights.toLocaleString('tr-TR')} ışık topladın.
            </Text>
            <Btn kind="gold" label="Takma ad seç" onPress={() => router.replace('/cevrimici')} style={{ width: 200 }} />
          </View>
        )}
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
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  back: { width: 32, height: 44, alignItems: 'flex-start', justifyContent: 'center' },
  title: { color: C.gold, fontFamily: F.logo, fontSize: 30, flex: 1 },
  who: { color: C.soft, fontFamily: F.medium, fontSize: 15 },
  split: { flexDirection: 'row', gap: 14 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stats: { width: 200, gap: 10 },
  stat: { flex: 1, backgroundColor: C.panel, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 10, justifyContent: 'center' },
  statVal: { color: C.gold, fontFamily: F.display, fontSize: 22 },
  statLbl: { color: C.muted, fontFamily: F.body, fontSize: 12 },
  card: { backgroundColor: C.panel, borderRadius: 22, padding: 16, gap: 10 },
  h: { color: C.ink, fontFamily: F.bold, fontSize: 17 },
  body: { color: C.soft, fontFamily: F.body, fontSize: 14, lineHeight: 20 },
  input: {
    minHeight: 52,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: C.line,
    backgroundColor: '#121a2b',
    color: C.ink,
    fontFamily: F.medium,
    fontSize: 17,
    paddingHorizontal: 16,
  },
  msg: { color: C.gold, fontFamily: F.medium, fontSize: 14 },
});
