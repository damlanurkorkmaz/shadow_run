import Ionicons from '@expo/vector-icons/Ionicons';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { C, F } from '../theme';
import { Btn } from './ui';

const RULES = [
  { icon: 'shuffle', title: 'Kura', body: 'Her turda biri Gölge, diğerleri Kaçak olur.' },
  { icon: 'flashlight', title: 'Kaçaklar', body: 'Takımca 15 ışık topla. Fener Gölge’yi görünür yapar ve yavaşlatır, ama pili biter.' },
  { icon: 'eye-off', title: 'Gölge', body: 'Görünmezsin, yalnızca izlerin belli. Kaçaklara dokun. Atıl ile hızlan, Karartma ile fenerleri söndür.' },
  { icon: 'pulse', title: 'Saklanmak', body: 'Kıpırdamadan duranın nefesi duyulur. Kalp atışın hızlanıyorsa Gölge yakında.' },
] as const;

type Props = { visible: boolean; onClose: () => void; onTutorial: () => void };

export const HelpModal = ({ visible, onClose, onTutorial }: Props) => (
  <Modal visible={visible} transparent animationType="fade" supportedOrientations={['landscape']} onRequestClose={onClose}>
    <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Kapat">
      <Pressable style={styles.card} onPress={() => {}}>
        <View style={styles.head}>
          <Text style={styles.title}>Nasıl oynanır</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Kapat" onPress={onClose} style={styles.close} hitSlop={8}>
            <Ionicons name="close" size={24} color={C.soft} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.grid}>
          {RULES.map((r) => (
            <View key={r.title} style={styles.rule}>
              <View style={styles.iconWrap}>
                <Ionicons name={r.icon} size={22} color={C.gold} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.ruleTitle}>{r.title}</Text>
                <Text style={styles.ruleBody}>{r.body}</Text>
              </View>
            </View>
          ))}
        </ScrollView>
        <View style={styles.actions}>
          <Btn label="Eğitimi oyna" icon="school" onPress={onTutorial} style={{ flex: 1, minHeight: 48 }} />
          <Btn kind="gold" label="Anladım" onPress={onClose} style={{ flex: 1, minHeight: 48 }} />
        </View>
      </Pressable>
    </Pressable>
  </Modal>
);

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(3,5,10,0.78)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: {
    width: '100%',
    maxWidth: 720,
    maxHeight: '100%',
    backgroundColor: C.panel,
    borderRadius: 26,
    padding: 16,
    gap: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,207,107,0.25)',
  },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: C.gold, fontFamily: F.display, fontSize: 24 },
  close: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: C.panel2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  rule: { width: '48%', flexGrow: 1, flexDirection: 'row', gap: 12, backgroundColor: '#121a2b', borderRadius: 14, padding: 10, alignItems: 'center' },
  iconWrap: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,207,107,0.12)', alignItems: 'center', justifyContent: 'center' },
  ruleTitle: { color: C.ink, fontFamily: F.display, fontSize: 15 },
  ruleBody: { color: C.soft, fontFamily: F.body, fontSize: 13, lineHeight: 17 },
  actions: { flexDirection: 'row', gap: 12 },
});
