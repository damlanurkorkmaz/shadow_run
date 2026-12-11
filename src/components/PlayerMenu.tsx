import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { charById } from '../characters';
import { t } from '../i18n';
import { REPORT_REASONS, type ReportReason } from '../net/protocol';
import { session } from '../net/session';
import { useSession } from '../net/useSession';
import { C, F } from '../theme';

export type MenuPlayer = { id: string; name: string; charId: string };
type Step = 'main' | 'reason' | 'thanks' | 'block';

/**
 * What one can do about another player: add or remove as a friend, report, block or unblock.
 * Opened from a player's card in the lobby and from the friends screen.
 */
export const PlayerMenu = ({ player, onClose }: { player: MenuPlayer | null; onClose: () => void }) => {
  const net = useSession();
  const [step, setStep] = useState<Step>('main');
  if (!player) return null;

  const isFriend = !!net.friends?.some((f) => f.id === player.id);
  const isBlocked = !!net.blocks?.some((b) => b.id === player.id);
  const close = () => {
    setStep('main');
    onClose();
  };
  const report = (reason: ReportReason) => {
    session.send({ t: 'report', id: player.id, reason });
    setStep('thanks');
  };
  const block = () => {
    session.send({ t: 'block', id: player.id, on: true });
    close();
  };

  return (
    <Modal transparent animationType="fade" supportedOrientations={['landscape']} onRequestClose={close}>
      <Pressable style={styles.backdrop} onPress={close} accessibilityLabel={t.close}>
        <Pressable style={styles.sheet} onPress={() => {}} accessibilityViewIsModal>
          <View style={styles.head}>
            <Image source={charById(player.charId).sprites.idle} style={styles.avatar} resizeMode="contain" />
            <Text style={styles.name} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
              {player.name}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel={t.close} onPress={close} hitSlop={10} style={styles.x}>
              <Ionicons name="close" size={22} color={C.soft} />
            </Pressable>
          </View>

          {step === 'main' && (
            <View style={styles.items}>
              {!isBlocked && (
                <Item
                  icon={isFriend ? 'person-remove' : 'person-add'}
                  label={isFriend ? t.removeFriendShort : t.add}
                  onPress={() => {
                    session.send({ t: 'friend', id: player.id, on: !isFriend });
                    close();
                  }}
                />
              )}
              <Item icon="flag" label={t.report} onPress={() => setStep('reason')} />
              {isBlocked ? (
                <Item
                  icon="lock-open"
                  label={t.unblock}
                  onPress={() => {
                    session.send({ t: 'block', id: player.id, on: false });
                    close();
                  }}
                />
              ) : (
                <Item icon="ban" label={t.block} danger onPress={() => setStep('block')} />
              )}
            </View>
          )}

          {step === 'reason' && (
            <View style={styles.items}>
              <Text style={styles.q}>{t.reportWhy}</Text>
              {REPORT_REASONS.map((r) => (
                <Item key={r} icon="chevron-forward" label={t.reasons[r]} onPress={() => report(r)} />
              ))}
            </View>
          )}

          {step === 'thanks' && (
            <View style={styles.items}>
              <Text style={styles.body}>{t.reportThanks}</Text>
              {!isBlocked && <Item icon="ban" label={t.alsoBlock} danger onPress={() => setStep('block')} />}
              <Item icon="checkmark" label={t.ok} onPress={close} />
            </View>
          )}

          {step === 'block' && (
            <View style={styles.items}>
              <Text style={styles.q}>{t.blockTitle(player.name)}</Text>
              <Text style={styles.body}>{t.blockBody}</Text>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Item icon="close" label={t.cancel} onPress={close} style={{ flex: 1 }} />
                <Item icon="ban" label={t.block} danger onPress={block} style={{ flex: 1 }} />
              </View>
            </View>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const Item = ({
  icon,
  label,
  onPress,
  danger,
  style,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  danger?: boolean;
  style?: object;
}) => (
  <Pressable
    accessibilityRole="button"
    onPress={onPress}
    style={({ pressed }) => [styles.item, danger && styles.itemDanger, pressed && { transform: [{ scale: 0.98 }] }, style]}
  >
    <Ionicons name={icon} size={18} color={danger ? '#ff8a8a' : C.gold} />
    <Text style={[styles.itemTxt, danger && { color: '#ffb0b0' }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
      {label}
    </Text>
  </Pressable>
);

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center', padding: 16 },
  sheet: { width: 380, maxWidth: '100%', backgroundColor: C.panel, borderRadius: 24, padding: 16, gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 40, height: 40 },
  name: { flex: 1, color: C.ink, fontFamily: F.display, fontSize: 20 },
  x: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  items: { gap: 8 },
  q: { color: C.ink, fontFamily: F.bold, fontSize: 15 },
  body: { color: C.soft, fontFamily: F.body, fontSize: 13, lineHeight: 19 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.panel2, borderRadius: 14, paddingHorizontal: 14, minHeight: 44 },
  itemDanger: { backgroundColor: 'rgba(255,90,90,0.12)' },
  itemTxt: { flex: 1, color: C.ink, fontFamily: F.bold, fontSize: 14 },
});
