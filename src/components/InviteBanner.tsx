import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router, usePathname } from 'expo-router';
import { useEffect } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { charById } from '../characters';
import { t } from '../i18n';
import { session } from '../net/session';
import { useSession } from '../net/useSession';
import { C, F } from '../theme';

/** Screens where a pop-up would get in the way of a round. */
const BUSY = ['/oyun', '/egitim', '/cevrimici-oyun', '/kura'];
const SHOW_MS = 30_000;

/** A friend's invite, shown over whatever screen is open. */
export const InviteBanner = () => {
  const net = useSession();
  const path = usePathname();
  const insets = useSafeAreaInsets();
  const invite = net.invite;
  const hidden = !invite || !!net.room || BUSY.includes(path);

  useEffect(() => {
    if (!invite) return;
    if (!hidden) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    const timer = setTimeout(() => session.dismissInvite(), SHOW_MS);
    return () => clearTimeout(timer);
  }, [invite, hidden]);

  if (hidden) return null;

  const join = () => {
    session.dismissInvite();
    router.push({ pathname: '/oda/[kod]', params: { kod: invite.code } });
  };

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { top: insets.top + 10 }]}>
      <View style={styles.card} accessibilityLiveRegion="polite">
        <Image source={charById(invite.from.kacakChar).sprites.idle} style={styles.avatar} resizeMode="contain" />
        <Text style={styles.txt} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7}>
          {t.invitedBy(invite.from.name)}
        </Text>
        <Pressable accessibilityRole="button" onPress={join} style={({ pressed }) => [styles.join, pressed && { transform: [{ scale: 0.96 }] }]}>
          <Text style={styles.joinTxt}>{t.join}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={t.close} onPress={() => session.dismissInvite()} hitSlop={10} style={styles.close}>
          <Ionicons name="close" size={20} color={C.soft} />
        </Pressable>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    maxWidth: 520,
    backgroundColor: C.panel,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,207,107,0.4)',
    paddingVertical: 8,
    paddingLeft: 10,
    paddingRight: 8,
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  avatar: { width: 40, height: 40 },
  txt: { flexShrink: 1, color: C.ink, fontFamily: F.medium, fontSize: 14 },
  join: { backgroundColor: C.gold, borderRadius: 14, paddingHorizontal: 16, minHeight: 38, justifyContent: 'center' },
  joinTxt: { color: C.goldInk, fontFamily: F.bold, fontSize: 14 },
  close: { width: 32, height: 38, alignItems: 'center', justifyContent: 'center' },
});
