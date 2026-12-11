import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { radio, useRadio } from '../net/radio';
import { useSession } from '../net/useSession';
import { C, F } from '../theme';
import { t } from '../i18n';

/** In-round radio control: the mic button, or a note that the radio has gone quiet for you. */
export const RadioHud = () => {
  const r = useRadio();
  const room = useSession().room;
  if (r.status !== 'on') return null;
  if (!r.allowed) {
    return (
      <View style={[styles.pill, styles.quiet]} accessibilityLabel={t.radioQuiet}>
        <Ionicons name="radio-outline" size={16} color={C.muted} />
        <Text style={styles.quietTxt}>{t.radioQuiet}</Text>
      </View>
    );
  }
  const talking = (room?.players ?? []).filter((p) => r.speaking.includes(p.id)).map((p) => p.name);
  return (
    <View style={styles.row}>
      {talking.length > 0 && (
        <View style={styles.pill}>
          <Ionicons name="radio" size={14} color={C.gold} />
          <Text style={styles.talkTxt} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
            {talking.join(', ')}
          </Text>
        </View>
      )}
      <Pressable
        accessibilityRole="switch"
        accessibilityLabel={t.mic}
        accessibilityState={{ checked: r.micOn }}
        onPress={() => radio.setMic(!r.micOn)}
        style={[styles.mic, r.micOn && styles.micOn]}
      >
        <Ionicons name={r.micOn ? 'mic' : 'mic-off'} size={20} color={r.micOn ? C.goldInk : C.ink} />
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(11,15,26,0.78)',
    borderRadius: 999,
    paddingHorizontal: 10,
    height: 34,
    maxWidth: 170,
  },
  quiet: { opacity: 0.85 },
  quietTxt: { color: C.muted, fontFamily: F.medium, fontSize: 12 },
  talkTxt: { color: C.gold, fontFamily: F.medium, fontSize: 12, flexShrink: 1 },
  mic: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(11,15,26,0.78)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  micOn: { backgroundColor: C.gold },
});
