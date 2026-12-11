import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { t } from '../i18n';
import { SAY_IDS, type SayId } from '../net/protocol';
import { type Said, session } from '../net/session';
import { C, F } from '../theme';

/** A message stays in the corner this long. */
const SHOW_MS = 3500;
/** The server takes one message a second; the buttons wait as long. */
const GAP_MS = 1000;

type Line = { key: number; who: string; id: SayId };

/**
 * Quick messages for players who don't want the radio: a button in the top bar opens six
 * short calls; what the team sends shows under it for a few seconds (and as a ring on the map).
 */
export const QuickChat = ({ nameOf, meId }: { nameOf: (id: string) => string; meId: string }) => {
  const [open, setOpen] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const [wait, setWait] = useState(false);

  useEffect(
    () =>
      session.onSaid((m: Said) => {
        const key = Date.now() + Math.random();
        const who = m.from === meId ? t.you : nameOf(m.from);
        setLines((x) => [...x.slice(-2), { key, who, id: m.id }]);
        if (m.from !== meId) Haptics.selectionAsync().catch(() => {});
        setTimeout(() => setLines((x) => x.filter((l) => l.key !== key)), SHOW_MS);
      }),
    [meId, nameOf],
  );

  const say = (id: SayId) => {
    session.send({ t: 'say', id });
    setOpen(false);
    setWait(true);
    setTimeout(() => setWait(false), GAP_MS);
  };

  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t.quickChat}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((o) => !o)}
        style={[styles.btn, open && styles.btnOn]}
      >
        <Ionicons name="chatbubble-ellipses" size={20} color={open ? C.goldInk : C.ink} />
      </Pressable>
      {open ? (
        <View style={styles.menu}>
          {SAY_IDS.map((id) => (
            <Pressable
              key={id}
              accessibilityRole="button"
              disabled={wait}
              onPress={() => say(id)}
              style={({ pressed }) => [styles.chip, id === 'golge' && styles.chipShadow, pressed && { transform: [{ scale: 0.95 }] }]}
            >
              <Text style={styles.chipTxt} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
                {t.says[id]}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : (
        <View style={styles.feed} pointerEvents="none">
          {lines.map((l) => (
            <View key={l.key} style={styles.line}>
              <Text style={styles.lineTxt} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
                <Text style={styles.who}>{l.who}: </Text>
                {t.says[l.id]}
              </Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  btn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: 'rgba(10,14,28,0.78)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnOn: { backgroundColor: C.gold },
  menu: {
    position: 'absolute',
    top: 52,
    right: 0,
    width: 300,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: 8,
  },
  chip: { backgroundColor: 'rgba(10,14,28,0.9)', borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,207,107,0.45)', paddingHorizontal: 14, minHeight: 40, justifyContent: 'center' },
  chipShadow: { borderColor: 'rgba(127,211,255,0.6)' },
  chipTxt: { color: C.ink, fontFamily: F.bold, fontSize: 14 },
  feed: { position: 'absolute', top: 52, right: 0, alignItems: 'flex-end', gap: 6, width: 280 },
  line: { backgroundColor: 'rgba(10,14,28,0.82)', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 6 },
  lineTxt: { color: C.ink, fontFamily: F.medium, fontSize: 13 },
  who: { color: C.gold, fontFamily: F.bold },
});
