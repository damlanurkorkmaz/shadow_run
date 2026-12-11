import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { charById } from '../characters';
import { type MenuPlayer, PlayerMenu } from '../components/PlayerMenu';
import { Btn } from '../components/ui';
import { t } from '../i18n';
import type { FriendInfo } from '../net/protocol';
import { session } from '../net/session';
import { useSession } from '../net/useSession';
import { type RecentPlayer, useStore } from '../store';
import { C, F } from '../theme';

type Tab = 'friends' | 'recent' | 'blocked';
const REFRESH_MS = 10_000;

/** Friends (kept on the server) and people from recent online rounds (kept on the phone). */
export default function Friends() {
  const insets = useSafeAreaInsets();
  const net = useSession();
  const { profile, recent } = useStore();
  const [tab, setTab] = useState<Tab>('friends');
  const [sent, setSent] = useState<string[]>([]);
  // "x minutes ago" is measured from when the screen opened
  const [now] = useState(() => Date.now());
  const friends = net.friends ?? [];
  const friendIds = new Set(friends.map((f) => f.id));
  const blocks = net.blocks ?? [];
  const blockedIds = new Set(blocks.map((b) => b.id));
  const [menuFor, setMenuFor] = useState<MenuPlayer | null>(null);
  const room = net.room?.phase === 'lobby' ? net.room : null;

  useEffect(() => {
    if (!profile) return;
    session.send({ t: 'friends' });
    const timer = setInterval(() => session.send({ t: 'friends' }), REFRESH_MS);
    return () => clearInterval(timer);
  }, [profile]);

  const invite = (f: FriendInfo) => {
    session.send({ t: 'invite', to: f.id });
    setSent((x) => [...x, f.id]);
    setTimeout(() => setSent((x) => x.filter((id) => id !== f.id)), REFRESH_MS);
  };

  return (
    <View
      style={[
        styles.root,
        { paddingTop: insets.top + 14, paddingBottom: insets.bottom + 14, paddingLeft: insets.left + 18, paddingRight: insets.right + 18 },
      ]}
    >
      <View style={styles.left}>
        <View style={styles.topRow}>
          <Pressable accessibilityRole="button" accessibilityLabel={t.back} onPress={() => router.back()} hitSlop={10} style={styles.back}>
            <Ionicons name="chevron-back" size={24} color={C.ink} />
          </Pressable>
          <Text style={styles.title} numberOfLines={1} adjustsFontSizeToFit>
            {t.friends}
          </Text>
        </View>
        <View style={styles.tabs}>
          {(['friends', 'recent', 'blocked'] as const).map((x) => (
            <Pressable
              key={x}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === x }}
              onPress={() => setTab(x)}
              style={[styles.tab, tab === x && styles.tabOn]}
            >
              <Ionicons
                name={x === 'friends' ? 'people' : x === 'recent' ? 'time' : 'ban'}
                size={18}
                color={tab === x ? C.gold : C.muted}
              />
              <Text style={[styles.tabTxt, tab === x && styles.tabTxtOn]} numberOfLines={1} adjustsFontSizeToFit>
                {x === 'friends' ? `${t.friends} ${friends.length}` : x === 'recent' ? t.recentPlayers : t.blocked}
              </Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.info}>
          <Ionicons name={room ? 'home' : 'information-circle'} size={20} color={room ? C.gold : C.muted} />
          <Text style={styles.infoTxt}>{room ? `${t.roomCode}: ${room.code}` : t.inviteNeedsRoom}</Text>
        </View>
        <Btn kind="gold" label={t.ok} onPress={() => router.back()} />
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.list}>
        {!profile ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTxt}>{t.needAccount}</Text>
            <Btn label={t.playWithFriends} icon="people" onPress={() => router.replace('/cevrimici')} />
          </View>
        ) : tab === 'friends' ? (
          friends.length === 0 ? (
            <View style={styles.empty}>
              <Text style={styles.emptyTxt}>{t.noFriends}</Text>
            </View>
          ) : (
            friends.map((f) => (
              <FriendRow
                key={f.id}
                f={f}
                canInvite={!!room && !room.players.some((p) => p.id === f.id)}
                sent={sent.includes(f.id)}
                onInvite={() => invite(f)}
                onMenu={() => setMenuFor({ id: f.id, name: f.name, charId: f.kacakChar })}
              />
            ))
          )
        ) : tab === 'blocked' ? (
          blocks.length === 0 ? (
            <View style={styles.empty}>
              <Text style={styles.emptyTxt}>{t.noBlocked}</Text>
            </View>
          ) : (
            blocks.map((b) => (
              <View key={b.id} style={styles.row}>
                <Image source={charById(b.kacakChar).sprites.idle} style={[styles.avatar, { opacity: 0.5 }]} resizeMode="contain" />
                <Text style={[styles.name, { flex: 1 }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
                  {b.name}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => session.send({ t: 'block', id: b.id, on: false })}
                  style={({ pressed }) => [styles.action, pressed && { transform: [{ scale: 0.96 }] }]}
                >
                  <Ionicons name="lock-open" size={15} color={C.soft} />
                  <Text style={[styles.actionTxt, { color: C.soft }]}>{t.unblock}</Text>
                </Pressable>
              </View>
            ))
          )
        ) : recent.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTxt}>{t.noRecent}</Text>
          </View>
        ) : (
          recent.map((r) => (
            <RecentRow
              key={r.id}
              r={r}
              now={now}
              isFriend={friendIds.has(r.id)}
              isBlocked={blockedIds.has(r.id)}
              onMenu={() => setMenuFor({ id: r.id, name: r.name, charId: r.charId })}
            />
          ))
        )}
      </ScrollView>
      <PlayerMenu player={menuFor} onClose={() => setMenuFor(null)} />
    </View>
  );
}

const FriendRow = ({
  f,
  canInvite,
  sent,
  onInvite,
  onMenu,
}: {
  f: FriendInfo;
  canInvite: boolean;
  sent: boolean;
  onInvite: () => void;
  onMenu: () => void;
}) => {
  const status = f.busy ? t.inGame : f.online ? t.online : t.offlineState;
  const ready = canInvite && f.online && !f.busy && !sent;
  return (
    <View style={styles.row} accessible={false}>
      <View>
        <Image source={charById(f.kacakChar).sprites.idle} style={[styles.avatar, !f.online && { opacity: 0.45 }]} resizeMode="contain" />
        <View style={[styles.dot, { backgroundColor: f.busy ? C.gold : f.online ? '#5ee39a' : C.panel2 }]} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.name} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
          {f.name}
        </Text>
        <Text style={styles.sub}>{status}</Text>
      </View>
      {canInvite && (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: !ready }}
          disabled={!ready}
          onPress={onInvite}
          style={({ pressed }) => [styles.action, ready && styles.actionGold, pressed && { transform: [{ scale: 0.96 }] }]}
        >
          <Ionicons name={sent ? 'checkmark' : 'paper-plane'} size={15} color={ready ? C.goldInk : C.muted} />
          <Text style={[styles.actionTxt, ready && { color: C.goldInk }]}>{sent ? t.invited : t.inviteBtn}</Text>
        </Pressable>
      )}
      <MenuButton name={f.name} onPress={onMenu} />
    </View>
  );
};

const MenuButton = ({ name, onPress }: { name: string; onPress: () => void }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={t.playerMenu(name)} onPress={onPress} hitSlop={8} style={styles.remove}>
    <Ionicons name="ellipsis-horizontal" size={20} color={C.soft} />
  </Pressable>
);

const RecentRow = ({
  r,
  now,
  isFriend,
  isBlocked,
  onMenu,
}: {
  r: RecentPlayer;
  now: number;
  isFriend: boolean;
  isBlocked: boolean;
  onMenu: () => void;
}) => (
  <View style={styles.row}>
    <Image source={charById(r.charId).sprites.idle} style={styles.avatar} resizeMode="contain" />
    <View style={{ flex: 1 }}>
      <Text style={styles.name} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
        {r.name}
      </Text>
      <Text style={styles.sub}>{t.agoMinutes(Math.floor((now - r.at) / 60_000))}</Text>
    </View>
    {isBlocked ? (
      <View style={styles.action}>
        <Ionicons name="ban" size={15} color={C.muted} />
        <Text style={styles.actionTxt}>{t.blocked}</Text>
      </View>
    ) : isFriend ? (
      <View style={styles.action}>
        <Ionicons name="checkmark" size={15} color={C.gold} />
        <Text style={[styles.actionTxt, { color: C.gold }]}>{t.added}</Text>
      </View>
    ) : (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t.addFriendNamed(r.name)}
        onPress={() => session.send({ t: 'friend', id: r.id, on: true })}
        style={({ pressed }) => [styles.action, styles.actionGold, pressed && { transform: [{ scale: 0.96 }] }]}
      >
        <Ionicons name="person-add" size={15} color={C.goldInk} />
        <Text style={[styles.actionTxt, { color: C.goldInk }]}>{t.add}</Text>
      </Pressable>
    )}
    <MenuButton name={r.name} onPress={onMenu} />
  </View>
);

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.night, flexDirection: 'row', gap: 18 },
  left: { width: 270, gap: 10, justifyContent: 'space-between' },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  back: { width: 36, height: 44, alignItems: 'flex-start', justifyContent: 'center' },
  title: { flex: 1, color: C.gold, fontFamily: F.logo, fontSize: 30 },
  tabs: { flexDirection: 'row', backgroundColor: C.panel, borderRadius: 16, padding: 4 },
  tab: { flex: 1, minHeight: 52, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, gap: 2 },
  tabOn: { backgroundColor: C.panel2 },
  tabTxt: { color: C.muted, fontFamily: F.medium, fontSize: 11 },
  tabTxtOn: { color: C.ink },
  info: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.panel, borderRadius: 16, padding: 12 },
  infoTxt: { flex: 1, color: C.soft, fontFamily: F.medium, fontSize: 13, lineHeight: 18 },
  list: { gap: 8, paddingVertical: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.panel, borderRadius: 18, paddingVertical: 8, paddingHorizontal: 12, minHeight: 60 },
  avatar: { width: 44, height: 44 },
  dot: { position: 'absolute', right: -2, bottom: 2, width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: C.panel },
  name: { color: C.ink, fontFamily: F.bold, fontSize: 15 },
  sub: { color: C.muted, fontFamily: F.body, fontSize: 12 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.panel2, borderRadius: 12, paddingHorizontal: 12, minHeight: 36 },
  actionGold: { backgroundColor: C.gold },
  actionTxt: { color: C.muted, fontFamily: F.bold, fontSize: 13 },
  remove: { width: 32, height: 36, alignItems: 'center', justifyContent: 'center' },
  empty: { padding: 24, gap: 16, alignItems: 'center' },
  emptyTxt: { color: C.soft, fontFamily: F.body, fontSize: 14, textAlign: 'center', lineHeight: 20, maxWidth: 420 },
});
