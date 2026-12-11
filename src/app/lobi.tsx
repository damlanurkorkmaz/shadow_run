import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Modal, Pressable, ScrollView, Share, StyleSheet, Switch, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MapCards } from '../components/MapCards';
import { MapPreview } from '../components/MapPreview';
import { RadioCard } from '../components/RadioCard';
import { Btn } from '../components/ui';
import { charById } from '../characters';
import { mapById } from '../game/map';
import { inviteLink } from '../net/api';
import { matchFromDraw } from '../net/match';
import { radio, useRadio } from '../net/radio';
import { session } from '../net/session';
import { useSession } from '../net/useSession';
import { getStore, setStore, useStore } from '../store';
import { C, F } from '../theme';
import { t } from '../i18n';
import { type MenuPlayer, PlayerMenu } from '../components/PlayerMenu';
import { Segmented } from '../components/Segmented';
import { GAME_MODES } from '../game/types';

export default function Lobby() {
  const voice = useRadio();
  const [picking, setPicking] = useState(false);
  const insets = useSafeAreaInsets();
  const net = useSession();
  const { profile } = useStore();
  const room = net.room;
  const me = room?.players.find((p) => p.id === profile?.id);
  const isHost = !!me?.host;
  const map = mapById(room?.map);
  const connected = room?.players.filter((p) => p.connected).length ?? 0;
  const blockedIds = new Set((net.blocks ?? []).map((b) => b.id));
  // on small phones the radio and bots cards sit one above the other so their texts fit
  const narrow = useWindowDimensions().width < 760;
  const [menuFor, setMenuFor] = useState<MenuPlayer | null>(null);

  // nobody hears a player they blocked
  const blockedKey = [...blockedIds].join(',');
  useEffect(() => {
    for (const id of blockedKey.split(',')) if (id) radio.setMuted(id, true);
  }, [blockedKey, voice.status]);

  useEffect(() => {
    session.send({ t: 'friends' });
  }, []);

  useEffect(
    () =>
      session.onDraw((d) => {
        const id = getStore().profile?.id;
        if (!id) return;
        setStore({ match: matchFromDraw(d, id), online: true });
        // a rematch starts while the results screen is still on top of the lobby
        router.dismissTo('/lobi');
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
      message: t.invite(room.code, inviteLink(room.code)),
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
        <View style={styles.codeRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.small}>{t.roomCode}</Text>
            <Text style={styles.code} accessibilityLabel={t.roomCodeSpoken(room.code.split('').join(' '))}>
              {room.code}
            </Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={t.inviteFriends} onPress={share} style={styles.shareBtn}>
            <Ionicons name="share-social" size={22} color={C.goldInk} />
          </Pressable>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.mapSpoken(t.maps[map.id].name, isHost)}
          disabled={!isHost}
          onPress={() => setPicking(true)}
          style={({ pressed }) => [styles.mapCard, pressed && { transform: [{ scale: 0.98 }] }]}
        >
          <MapPreview id={map.id} style={StyleSheet.absoluteFill} />
          <View style={styles.mapFoot}>
            <Text style={styles.mapName} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
              {t.maps[map.id].name}
            </Text>
            {isHost ? (
              <View style={styles.change}>
                <Ionicons name="swap-horizontal" size={14} color={C.ink} />
                <Text style={styles.changeTxt}>{t.change}</Text>
              </View>
            ) : (
              <Text style={styles.mapHint}>{t.hostPicks}</Text>
            )}
          </View>
          {/* the mode sits on the map card so the column keeps its height on short phones */}
          <View style={styles.modeOnMap}>
            <Segmented
              label={t.modeLabel}
              compact
              options={GAME_MODES.map((id) => ({ id, label: t.modes[id].name }))}
              value={room.mode ?? 'klasik'}
              disabled={!isHost || room.phase !== 'lobby'}
              onChange={(id) => session.send({ t: 'mode', id })}
            />
          </View>
        </Pressable>
        {isHost ? (
          <Btn
            kind="gold"
            icon="play"
            label={room.phase === 'lobby' ? t.startRound : t.roundRunning}
            onPress={() => session.send({ t: 'start' })}
            disabled={!canStart}
          />
        ) : (
          <Text style={[styles.sub, { textAlign: 'center' }]}>{t.waitingHost}</Text>
        )}
        <Btn
          kind="ghost"
          icon="exit-outline"
          label={t.leaveRoom}
          style={styles.leave}
          onPress={() => {
            session.leaveRoom();
            router.dismissTo('/');
          }}
        />
      </View>

      <Modal
        visible={picking}
        transparent
        animationType="fade"
        supportedOrientations={['landscape']}
        onRequestClose={() => setPicking(false)}
      >
        <View
          style={[
            styles.sheet,
            {
              paddingTop: insets.top + 12,
              paddingBottom: insets.bottom + 14,
              paddingLeft: insets.left + 18,
              paddingRight: insets.right + 18,
            },
          ]}
        >
          <View style={styles.sheetHead}>
            <Text style={styles.sheetTitle}>{t.pickMap}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.close}
              onPress={() => setPicking(false)}
              hitSlop={10}
              style={styles.close}
            >
              <Ionicons name="close" size={24} color={C.ink} />
            </Pressable>
          </View>
          <MapCards
            selected={room.map}
            action="check"
            onPick={(id) => {
              session.send({ t: 'map', id });
              setPicking(false);
            }}
          />
        </View>
      </Modal>

      <View style={styles.right}>
        <View style={styles.head}>
          <Text style={styles.title}>{t.players}</Text>
          <Text style={styles.sub}>{room.players.length}/6</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/arkadaslar')}
            style={({ pressed }) => [styles.callBtn, pressed && { transform: [{ scale: 0.96 }] }]}
          >
            <Ionicons name="people" size={16} color={C.gold} />
            <Text style={styles.callTxt}>{t.callFriends}</Text>
          </Pressable>
        </View>
        {net.status !== 'online' && <Text style={styles.warn}>{t.reconnecting}</Text>}
        {net.error && <Text style={styles.warn}>{net.error}</Text>}
        <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.grid}>
          {room.players.map((p) => (
            <View
              key={p.id}
              style={[
                styles.tile,
                p.id === profile?.id ? styles.tileMe : { paddingRight: 34 },
                voice.speaking.includes(p.id) && styles.tileTalking,
              ]}
            >
              <Image
                source={charById(p.kacakChar).sprites.idle}
                style={[styles.avatar, !p.connected && { opacity: 0.4 }]}
                resizeMode="contain"
              />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.name, !p.connected && { color: C.muted }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
                  {p.name}
                  {p.id === profile?.id ? t.youTag : ''}
                </Text>
                <Text style={styles.sub} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
                  {voice.speaking.includes(p.id)
                    ? t.talking
                    : p.again
                      ? t.wantsAgain
                      : p.host
                        ? t.host
                        : p.connected
                          ? t.readyState
                          : t.disconnected}
                </Text>
              </View>
              {/* add friend, report, block: a small corner button so the name keeps its room */}
              {p.id !== profile?.id && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t.playerMenu(p.name)}
                  onPress={() => setMenuFor({ id: p.id, name: p.name, charId: p.kacakChar })}
                  hitSlop={10}
                  style={styles.moreBtn}
                >
                  <Ionicons name="ellipsis-horizontal" size={16} color={C.soft} />
                </Pressable>
              )}
              {voice.status === 'on' && p.id !== profile?.id && (
                <Pressable
                  accessibilityRole="switch"
                  accessibilityLabel={t.hearPlayer(p.name)}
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
              <Text style={styles.sub}>{t.friendsAppear}</Text>
            </View>
          )}
        </ScrollView>
        <View style={[styles.bottom, narrow && { flexDirection: 'column' }]}>
          <RadioCard />
          <View style={styles.botRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{t.fillBots}</Text>
              <Text style={styles.sub}>{isHost ? t.fillBotsHost : t.fillBotsGuest}</Text>
            </View>
            <Switch
              value={room.fillBots}
              disabled={!isHost}
              onValueChange={(on) => session.send({ t: 'bots', on })}
              trackColor={{ true: C.gold, false: C.panel2 }}
              accessibilityLabel={t.fillBots}
            />
          </View>
        </View>
      </View>
      <PlayerMenu player={menuFor} onClose={() => setMenuFor(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.night, flexDirection: 'row', gap: 18 },
  callBtn: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.panel, borderRadius: 14, paddingHorizontal: 12, minHeight: 36 },
  callTxt: { color: C.ink, fontFamily: F.bold, fontSize: 13 },
  left: { width: 270, gap: 10 },
  right: { flex: 1, gap: 10 },
  codeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: C.panel,
    borderRadius: 20,
    paddingVertical: 8,
    paddingLeft: 16,
    paddingRight: 10,
  },
  shareBtn: { width: 48, height: 48, borderRadius: 24, backgroundColor: C.gold, alignItems: 'center', justifyContent: 'center' },
  mapCard: { flex: 1, minHeight: 110, borderRadius: 20, overflow: 'hidden', backgroundColor: C.panel, justifyContent: 'flex-end' },
  modeOnMap: { position: 'absolute', top: 8, left: 8 },
  mapFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: 'rgba(11,15,26,0.78)',
  },
  mapName: { flex: 1, color: C.ink, fontFamily: F.display, fontSize: 17 },
  mapHint: { color: C.muted, fontFamily: F.body, fontSize: 12 },
  change: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: C.panel2,
    borderRadius: 999,
    paddingHorizontal: 10,
    minHeight: 30,
  },
  changeTxt: { color: C.ink, fontFamily: F.medium, fontSize: 12 },
  leave: { minHeight: 46 },
  sheet: { flex: 1, backgroundColor: 'rgba(5,7,13,0.96)', gap: 12 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  sheetTitle: { flex: 1, color: C.gold, fontFamily: F.logo, fontSize: 30 },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  small: { color: C.muted, fontFamily: F.body, fontSize: 13 },
  code: { color: C.gold, fontFamily: F.display, fontSize: 30, letterSpacing: 6 },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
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
  bottom: { flexDirection: 'row', gap: 10 },
  tileTalking: { borderWidth: 2, borderColor: C.gold },
  moreBtn: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: C.panel2,
  },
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
