import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { signUp } from '../account';
import { Btn } from '../components/ui';
import { ApiError } from '../net/api';
import { isRoomCode } from '../net/protocol';
import { session } from '../net/session';
import { useSession } from '../net/useSession';
import { useStore } from '../store';
import { C, F } from '../theme';
import { t } from '../i18n';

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
  const onlineFriends = (net.friends ?? []).filter((f) => f.online).length;

  useEffect(() => {
    if (!profile) return;
    session.connect();
    session.send({ t: 'friends' });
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
      setError(e instanceof ApiError ? e.message : t.somethingWrong);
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
      setError(t.codeLength);
      return;
    }
    setError(null);
    session.clearError();
    waitingRoom.current = true;
    setBusy(true);
    session.send({ t: 'join', code: c });
  };

  const shownError = error ?? net.error;

  const statusText =
    net.status === 'online' ? t.connected : net.status === 'connecting' ? t.connecting : t.offline;
  const statusColor = net.status === 'online' ? '#7be0a0' : net.status === 'connecting' ? C.gold : C.danger;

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
          <Pressable accessibilityRole="button" accessibilityLabel={t.back} onPress={() => router.back()} hitSlop={10} style={styles.back}>
            <Ionicons name="chevron-back" size={24} color={C.ink} />
          </Pressable>
          <Text style={styles.title}>{t.playWithFriends}</Text>
          <View style={{ flex: 1 }} />
          {busy && <ActivityIndicator color={C.gold} />}
          {profile && (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/arkadaslar')}
              style={({ pressed }) => [styles.status, pressed && { transform: [{ scale: 0.96 }] }]}
            >
              <Ionicons name="people" size={16} color={C.gold} />
              <Text style={styles.statusTxt}>
                {t.friends}
                {onlineFriends ? ` · ${onlineFriends} ${t.online.toLocaleLowerCase()}` : ''}
              </Text>
            </Pressable>
          )}
          {profile && (
            <View style={styles.status}>
              <View style={[styles.dot, { backgroundColor: statusColor }]} />
              <Text style={styles.statusTxt} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
                <Text style={{ color: C.gold, fontFamily: F.bold }}>{profile.name}</Text> · {statusText}
              </Text>
            </View>
          )}
        </View>

        {shownError && <Text style={styles.error}>{shownError}</Text>}

        {!profile ? (
          <View style={[styles.card, styles.signup]}>
            <View style={{ flex: 1, gap: 6 }}>
              <Ionicons name="person-circle" size={34} color={C.gold} />
              <Text style={styles.h}>{t.nickname}</Text>
              <Text style={styles.body}>{t.nicknameBody}</Text>
            </View>
            <View style={{ flex: 1, gap: 10 }}>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder={t.nicknamePlaceholder}
                placeholderTextColor={C.muted}
                maxLength={16}
                autoCorrect={false}
                style={styles.input}
                returnKeyType="done"
                onSubmitEditing={register}
                accessibilityLabel={t.nicknameLabel}
              />
              <Btn kind="gold" label={t.continue} onPress={register} disabled={busy || name.trim().length < 2} />
            </View>
          </View>
        ) : (
          <View style={styles.cards}>
            <View style={[styles.card, styles.half]}>
              <View style={styles.cardHead}>
                <Ionicons name="add-circle" size={26} color={C.gold} />
                <Text style={styles.h}>{t.createRoom}</Text>
              </View>
              <Text style={[styles.body, { flex: 1 }]}>{t.createRoomBody}</Text>
              <Btn kind="gold" label={t.createRoom} onPress={create} disabled={busy} />
            </View>
            <View style={[styles.card, styles.half]}>
              <View style={styles.cardHead}>
                <Ionicons name="key" size={24} color={C.shadow} />
                <Text style={styles.h}>{t.joinRoom}</Text>
              </View>
              <TextInput
                value={code}
                onChangeText={(v) => setCode(v.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                placeholder={t.codePlaceholder}
                placeholderTextColor={C.muted}
                maxLength={4}
                autoCapitalize="characters"
                autoCorrect={false}
                style={[styles.input, styles.code]}
                returnKeyType="go"
                onSubmitEditing={join}
                accessibilityLabel={t.roomCode}
              />
              <Btn label={t.join} onPress={join} disabled={busy || code.length !== 4} />
            </View>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  back: { width: 32, height: 44, alignItems: 'flex-start', justifyContent: 'center' },
  title: { color: C.gold, fontFamily: F.logo, fontSize: 30 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.panel, borderRadius: 999, paddingHorizontal: 14, minHeight: 36, maxWidth: 300 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  statusTxt: { color: C.soft, fontFamily: F.medium, fontSize: 13, flexShrink: 1 },
  cards: { flexDirection: 'row', gap: 14 },
  card: { backgroundColor: C.panel, borderRadius: 22, padding: 16, gap: 10 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  signup: { flexDirection: 'row', alignItems: 'center', gap: 20 },
  half: { flex: 1 },
  h: { color: C.ink, fontFamily: F.bold, fontSize: 17 },
  body: { color: C.soft, fontFamily: F.body, fontSize: 14, lineHeight: 20 },
  input: {
    minHeight: 50,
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
  error: { color: C.danger, fontFamily: F.medium, fontSize: 14 },
});
