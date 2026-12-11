import Ionicons from '@expo/vector-icons/Ionicons';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { radio, useRadio } from '../net/radio';
import { C, F } from '../theme';
import { t } from '../i18n';

/** Lobby card for the team radio: join (listening only), then turn the mic on when you want to talk. */
export const RadioCard = () => {
  const r = useRadio();
  return (
    <View style={styles.card}>
      <Ionicons name="radio" size={22} color={r.status === 'on' ? C.gold : C.muted} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.name} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
          {t.radio}
        </Text>
        <Text style={styles.sub} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7}>
          {r.error ??
            (r.status === 'on'
              ? r.micOn
                ? t.micOn
                : t.listening
              : t.radioRule)}
        </Text>
      </View>
      {r.status === 'connecting' && <ActivityIndicator color={C.gold} />}
      {r.status === 'off' && (
        <Pressable accessibilityRole="button" onPress={() => void radio.join()} style={styles.join}>
          <Text style={styles.joinTxt}>{t.join}</Text>
        </Pressable>
      )}
      {r.status === 'on' && (
        <>
          <Pressable
            accessibilityRole="switch"
            accessibilityLabel={t.mic}
            accessibilityState={{ checked: r.micOn }}
            onPress={() => radio.setMic(!r.micOn)}
            style={[styles.mic, r.micOn && styles.micOn]}
          >
            <Ionicons name={r.micOn ? 'mic' : 'mic-off'} size={20} color={r.micOn ? C.goldInk : C.ink} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.leaveRadio}
            onPress={() => radio.leave()}
            hitSlop={8}
            style={styles.out}
          >
            <Ionicons name="close" size={18} color={C.muted} />
          </Pressable>
        </>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    flex: 1,
    backgroundColor: C.panel,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  name: { color: C.ink, fontFamily: F.medium, fontSize: 15 },
  sub: { color: C.muted, fontFamily: F.body, fontSize: 12 },
  join: {
    backgroundColor: C.gold,
    borderRadius: 999,
    paddingHorizontal: 16,
    minHeight: 40,
    justifyContent: 'center',
  },
  joinTxt: { color: C.goldInk, fontFamily: F.bold, fontSize: 14 },
  mic: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: C.panel2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  micOn: { backgroundColor: C.gold },
  out: {
    width: 28,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
