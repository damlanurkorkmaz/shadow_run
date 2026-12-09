import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Btn } from '../../components/ui';
import { isRoomCode } from '../../net/protocol';
import { session } from '../../net/session';
import { useSession } from '../../net/useSession';
import { useStore } from '../../store';
import { C, F } from '../../theme';
import { t } from '../../i18n';

/** Opened from an invite link: shadowrun://oda/KOD */
export default function JoinFromLink() {
  const { kod } = useLocalSearchParams<{ kod: string }>();
  const code = String(kod ?? '').toUpperCase();
  const { profile } = useStore();
  const net = useSession();
  const asked = useRef(false);

  useEffect(() => {
    if (!isRoomCode(code)) return;
    if (!profile) {
      // pick a nickname first; the code waits on that screen
      router.replace({ pathname: '/cevrimici', params: { kod: code } });
      return;
    }
    if (!asked.current) {
      asked.current = true;
      session.connect();
      session.send({ t: 'join', code });
    }
  }, [code, profile]);

  useEffect(() => {
    if (net.room?.code === code) router.replace('/lobi');
  }, [net.room, code]);

  const error = !isRoomCode(code) ? '{t.badInvite}' : net.error;

  return (
    <View style={styles.root}>
      <Text style={styles.code}>{code}</Text>
      {error ? <Text style={styles.err}>{error}</Text> : <ActivityIndicator color={C.gold} />}
      <Btn label={t.backToMenu} onPress={() => router.dismissTo('/')} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.night, alignItems: 'stretch', justifyContent: 'center', padding: 28, gap: 20 },
  code: { color: C.gold, fontFamily: F.display, fontSize: 48, letterSpacing: 10, textAlign: 'center' },
  err: { color: C.danger, fontFamily: F.medium, fontSize: 16, textAlign: 'center' },
});
