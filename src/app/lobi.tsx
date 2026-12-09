import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Image, Pressable, ScrollView, Share, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MapPreview } from '../components/MapPreview';
import { RadioCard } from '../components/RadioCard';
import { Btn } from '../components/ui';
import { charById } from '../characters';
import { MAP_LIST } from '../game/map';
import { inviteLink } from '../net/api';
import { matchFromDraw } from '../net/match';
import { radio, useRadio } from '../net/radio';
import { session } from '../net/session';
import { useSession } from '../net/useSession';
import { getStore, setStore, useStore } from '../store';
import { C, F } from '../theme';

export default function Lobby() {
  const voice = useRadio();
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
    Share.share({
      message: `Shadow Run'da odama gel! Kod: ${room.code}\n${inviteLink(room.code)}`,
    }).catch(() => {});
  };

  const canStart = isHost && room.phase === 'lobby' && (connected >= 2 || room.fillBots);

  return (
    <View
      style={[
        styles.root,
        {
          paddingTop: insets.top + 14,
          paddingBottom: insets.bottom + 14,
          paddingLeft: insets.left + 18,
          paddingRight: insets.right + 18,
        },
      ]}
    >
      <View style={styles.left}>
        <View style={styles.codeBox}>
          <Text style={styles.small}>Oda kodu</Text>
          <Text style={styles.code} accessibilityLabel={`Oda kodu ${room.code.split('').join(' ')}`}>
            {room.code}
          </Text>
        </View>
        <Btn kind="dark" icon="share-social" label="Arkadaşlarını çağır" onPress={share} />
        <View style={styles.maps} accessibilityRole="radiogroup" accessibilityLabel="Harita">
          {MAP_LIST.map((m) => {
            const on = room.map === m.id;
            return (
              <Pressable
                key={m.id}
                accessibilityRole="radio"
                accessibilityState={{ checked: on, disabled: !isHost }}
                disabled={!isHost}
                onPress={() => session.send({ t: 'map', id: m.id })}
                style={[styles.mapChip, on && styles.mapChipOn]}
              >
                <MapPreview id={m.id} style={styles.mapThumb} />
                <Text style={[styles.mapName, on && { color: C.ink }]} numberOfLines={1}>
                  {m.name}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <View style={{ flex: 1 }} />
        {isHost ? (
          <Btn
            kind="gold"
            icon="play"
            label={room.phase === 'lobby' ? 'Turu başlat' : 'Tur sürüyor…'}
            onPress={() => session.send({ t: 'start' })}
            disabled={!canStart}
          />
        ) : (
          <Text style={[styles.sub, { textAlign: 'center' }]}>Ev sahibinin turu başlatması bekleniyor.</Text>
        )}
        <Btn
          kind="ghost"
          icon="exit-outline"
          label="Odadan çık"
          onPress={() => {
            session.leaveRoom();
            router.dismissTo('/');
          }}
        />
      </View>

      <View style={styles.right}>
        <View style={styles.head}>
          <Text style={styles.title}>Oyuncular</Text>
          <Text style={styles.sub}>{room.players.length}/6</Text>
        </View>
        {net.status !== 'online' && <Text style={styles.warn}>Bağlantı koptu, yeniden bağlanılıyor…</Text>}
        {net.error && <Text style={styles.warn}>{net.error}</Text>}
        <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.grid}>
          {room.players.map((p) => (
            <View
              key={p.id}
              style={[styles.tile, p.id === profile?.id && styles.tileMe, voice.speaking.includes(p.id) && styles.tileTalking]}
            >
              <Image
                source={charById(p.kacakChar).sprites.idle}
                style={[styles.avatar, !p.connected && { opacity: 0.4 }]}
                resizeMode="contain"
              />
              <View style={{ flex: 1 }}>
                <Text style={[styles.name, !p.connected && { color: C.muted }]} numberOfLines={1}>
                  {p.name}
                  {p.id === profile?.id ? ' (sen)' : ''}
                </Text>
                <Text style={styles.sub}>
                  {voice.speaking.includes(p.id) ? 'Konuşuyor' : p.host ? 'Ev sahibi' : p.connected ? 'Hazır' : 'Bağlantı koptu'}
                </Text>
              </View>
              {voice.status === 'on' && p.id !== profile?.id && (
                <Pressable
                  accessibilityRole="switch"
                  accessibilityLabel={`${p.name} sesini duy`}
                  accessibilityState={{ checked: !voice.muted.includes(p.id) }}
                  onPress={() => radio.setMuted(p.id, !voice.muted.includes(p.id))}
                  hitSlop={6}
                  style={styles.muteBtn}
                >
                  <Ionicons
                    name={voice.muted.includes(p.id) ? 'volume-mute' : 'volume-high'}
                    size={20}
                    color={voice.muted.includes(p.id) ? C.danger : C.soft}
                  />
                </Pressable>
              )}
            </View>
          ))}
          {room.players.length < 2 && (
            <View style={[styles.tile, styles.empty]}>
              <Text style={styles.sub}>Arkadaşların katıldıkça burada görünecek.</Text>
            </View>
          )}
        </ScrollView>
        <View style={styles.bottom}>
          <RadioCard />
          <View style={styles.botRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>Botlarla tamamla</Text>
              <Text style={styles.sub}>{isHost ? 'Eksik Kaçakları botlar oynar.' : 'Bunu ev sahibi seçer.'}</Text>
            </View>
            <Switch
              value={room.fillBots}
              disabled={!isHost}
              onValueChange={(on) => session.send({ t: 'bots', on })}
              trackColor={{ true: C.gold, false: C.panel2 }}
              accessibilityLabel="Botlarla tamamla"
            />
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.night, flexDirection: 'row', gap: 18 },
  left: { width: 270, gap: 10 },
  right: { flex: 1, gap: 10 },
  codeBox: {
    backgroundColor: C.panel,
    borderRadius: 22,
    paddingVertical: 10,
    alignItems: 'center',
  },
  small: { color: C.muted, fontFamily: F.body, fontSize: 13 },
  code: {
    color: C.gold,
    fontFamily: F.display,
    fontSize: 50,
    letterSpacing: 10,
    marginRight: -10,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  title: { color: C.ink, fontFamily: F.display, fontSize: 18 },
  warn: { color: C.danger, fontFamily: F.medium, fontSize: 13 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: {
    width: '48.5%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: C.panel,
    borderRadius: 18,
    padding: 10,
    minHeight: 64,
  },
  tileMe: { borderWidth: 1.5, borderColor: 'rgba(255,207,107,0.5)' },
  empty: {
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: C.panel2,
    borderStyle: 'dashed',
    backgroundColor: 'transparent',
  },
  avatar: { width: 44, height: 44 },
  name: { color: C.ink, fontFamily: F.medium, fontSize: 15 },
  sub: { color: C.muted, fontFamily: F.body, fontSize: 12 },
  maps: { flexDirection: 'row', gap: 6 },
  mapChip: {
    flex: 1,
    backgroundColor: C.panel,
    borderRadius: 14,
    padding: 5,
    gap: 4,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
  },
  mapChipOn: { borderColor: C.gold },
  mapThumb: { alignSelf: 'stretch', height: 40, borderRadius: 10 },
  mapName: { color: C.muted, fontFamily: F.medium, fontSize: 11 },
  bottom: { flexDirection: 'row', gap: 10 },
  tileTalking: { borderWidth: 2, borderColor: C.gold },
  muteBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: C.panel2,
  },
  botRow: {
    flex: 1,
    backgroundColor: C.panel,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
});
