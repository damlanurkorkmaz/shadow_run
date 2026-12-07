import { router } from 'expo-router';
import { useEffect } from 'react';
import { Image, ScrollView, Share, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Btn } from '../components/ui';
import { charById } from '../characters';
import { inviteLink } from '../net/api';
import { matchFromDraw } from '../net/match';
import { session } from '../net/session';
import { useSession } from '../net/useSession';
import { getStore, setStore, useStore } from '../store';
import { C, F } from '../theme';

export default function Lobby() {
  const insets = useSafeAreaInsets();
  const net = useSession();
  const { profile } = useStore();
  const room = net.room;
  const me = room?.players.find((p) => p.id === profile?.id);
  const isHost = !!me?.host;
  const connected = room?.players.filter((p) => p.connected).length ?? 0;

  useEffect(
    () =>
      session.onDraw((d) => {
        const id = getStore().profile?.id;
        if (!id) return;
        setStore({ match: matchFromDraw(d, id), online: true });
        router.push('/kura');
      }),
    [],
  );

  // removed from the room (left on another device, or the account was deleted)
  useEffect(() => {
    if (!room && net.status === 'online') router.dismissTo('/');
  }, [room, net.status]);

  if (!room) {
    return <View style={{ flex: 1, backgroundColor: C.night }} />;
  }

  const share = () => {
    Share.share({ message: `Shadow Run'da odama gel! Kod: ${room.code}\n${inviteLink(room.code)}` }).catch(() => {});
  };

  const canStart = isHost && room.phase === 'lobby' && (connected >= 2 || room.fillBots);

  return (
    <View style={{ flex: 1, backgroundColor: C.night }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 20, paddingHorizontal: 22, paddingBottom: 20, gap: 16 }}>
        <Text style={styles.small}>Oda kodu</Text>
        <Text style={styles.code} accessibilityLabel={`Oda kodu ${room.code.split('').join(' ')}`}>
          {room.code}
        </Text>
        <Btn kind="gold" label="Arkadaşlarını çağır" onPress={share} />

        {net.status !== 'online' && <Text style={styles.warn}>Bağlantı koptu, yeniden bağlanılıyor…</Text>}

        <View style={styles.list}>
          {room.players.map((p) => (
            <View key={p.id} style={styles.row}>
              <Image source={charById(p.kacakChar).sprites.idle} style={styles.avatar} resizeMode="contain" />
              <View style={{ flex: 1 }}>
                <Text style={[styles.name, !p.connected && { color: C.muted }]}>
                  {p.name}
                  {p.id === profile?.id ? ' (sen)' : ''}
                </Text>
                <Text style={styles.sub}>{p.host ? 'Ev sahibi' : p.connected ? 'Hazır' : 'Bağlantı koptu'}</Text>
              </View>
            </View>
          ))}
          {room.players.length < 2 && <Text style={styles.sub}>Arkadaşların katıldıkça burada görünecek.</Text>}
        </View>

        <View style={styles.botRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>Botlarla 4 kişiye tamamla</Text>
            <Text style={styles.sub}>{isHost ? 'Az kişiyseniz eksik Kaçakları botlar oynar.' : 'Bunu ev sahibi seçer.'}</Text>
          </View>
          <Switch
            value={room.fillBots}
            disabled={!isHost}
            onValueChange={(on) => session.send({ t: 'bots', on })}
            trackColor={{ true: C.gold, false: C.panel2 }}
            accessibilityLabel="Botlarla tamamla"
          />
        </View>
        {net.error && <Text style={styles.warn}>{net.error}</Text>}
      </ScrollView>

      <View style={{ padding: 22, paddingBottom: insets.bottom + 18, gap: 10 }}>
        {isHost ? (
          <Btn kind="gold" label={room.phase === 'lobby' ? 'Turu başlat' : 'Tur sürüyor…'} onPress={() => session.send({ t: 'start' })} disabled={!canStart} />
        ) : (
          <Text style={[styles.sub, { textAlign: 'center' }]}>Ev sahibinin turu başlatması bekleniyor.</Text>
        )}
        <Btn
          label="Odadan çık"
          onPress={() => {
            session.leaveRoom();
            router.dismissTo('/');
          }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  small: { color: C.muted, fontFamily: F.body, fontSize: 14, textAlign: 'center' },
  code: { color: C.gold, fontFamily: F.display, fontSize: 56, letterSpacing: 10, textAlign: 'center' },
  warn: { color: C.danger, fontFamily: F.medium, fontSize: 14, textAlign: 'center' },
  list: { backgroundColor: C.panel, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60 },
  avatar: { width: 42, height: 42 },
  name: { color: C.ink, fontFamily: F.medium, fontSize: 16 },
  sub: { color: C.muted, fontFamily: F.body, fontSize: 13 },
  botRow: { backgroundColor: C.panel, borderRadius: 20, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
});
