import { router } from 'expo-router';
import { useState } from 'react';
import { Image, ImageBackground, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Btn } from '../components/ui';
import { charById } from '../characters';
import { drawMatch, setStore, useStore } from '../store';
import { C, F } from '../theme';

const RULES = [
  ['Kura', 'Her turda biriniz Gölge, gerisi Kaçak olur.'],
  ['Kaçaklar', 'Takım olarak 3 dakikada 15 ışık küresi toplayın. Feneriniz Gölge’yi görünür yapar ve yavaşlatır, ama pil harcar ve yerinizi belli eder.'],
  ['Gölge', 'Görünmezsin, sadece ayak izlerin görünür. Kaçaklara dokun, onları küçük gölgeye çevir. Bir kez Karartma kullanabilirsin: bütün fenerler 5 saniye söner.'],
  ['Saklanmak', 'Uzun süre kıpırdamadan duran Kaçak’ın nefesi Gölge’ye duyulur.'],
] as const;

export default function Menu() {
  const insets = useSafeAreaInsets();
  const { kacakChar, golgeChar, lights, rounds, sound, tutorialDone, profile } = useStore();
  const [help, setHelp] = useState(false);
  const kacak = charById(kacakChar);
  const golge = charById(golgeChar);

  const play = () => {
    if (!tutorialDone) {
      router.push('/egitim');
      return;
    }
    setStore({ match: drawMatch(), online: false });
    router.push('/kura');
  };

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
      <ImageBackground source={require('../../assets/menu_arka.jpg')} resizeMode="cover" style={styles.hero} imageStyle={{ opacity: 0.85 }}>
        <View style={styles.shade} />
        <Image source={golge.sprites.idle} style={styles.heroGolge} resizeMode="contain" />
        <Image source={kacak.sprites.idle} style={styles.heroKacak} resizeMode="contain" />
        <View style={styles.heroText}>
          <Text style={styles.title}>Gölge Kovalamaca</Text>
          <Text style={styles.tag}>Fenerini yak. Ama dikkat, o da seni görür.</Text>
        </View>
      </ImageBackground>

      <ScrollView style={styles.side} contentContainerStyle={{ gap: 12 }} showsVerticalScrollIndicator={false}>
        <View style={styles.top}>
          <Pressable accessibilityRole="button" accessibilityLabel="Profil" onPress={() => router.push('/profil')} style={{ flex: 1 }}>
            <Text style={styles.small} numberOfLines={1}>
              {profile ? profile.name : `${rounds} tur oynandı`}
            </Text>
            <Text style={styles.lights}>{(profile?.lights ?? lights).toLocaleString('tr-TR')} ışık</Text>
          </Pressable>
          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: sound }}
            accessibilityLabel="Ses"
            onPress={() => setStore({ sound: !sound })}
            style={styles.helpBtn}
          >
            <Text style={styles.helpTxt}>{sound ? 'Ses açık' : 'Ses kapalı'}</Text>
          </Pressable>
        </View>

        <Btn kind="gold" label={tutorialDone ? 'Oyna' : 'Oynamayı öğren'} onPress={play} style={{ minHeight: 60 }} />
        <Btn label="Arkadaşlarla oyna" onPress={() => router.push('/cevrimici')} />
        <Btn label="Karakterler" onPress={() => router.push('/karakterler')} />
        <Btn kind="ghost" label={help ? 'Kapat' : 'Nasıl oynanır'} onPress={() => setHelp((h) => !h)} />

        {help && (
          <View style={styles.help}>
            {RULES.map(([h, b]) => (
              <View key={h} style={{ gap: 2 }}>
                <Text style={styles.helpH}>{h}</Text>
                <Text style={styles.helpB}>{b}</Text>
              </View>
            ))}
            <Btn label="Eğitimi oyna" onPress={() => router.push('/egitim')} />
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.night, flexDirection: 'row', gap: 16 },
  side: { width: 300, flexGrow: 0 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  small: { color: C.muted, fontFamily: F.body, fontSize: 13 },
  lights: { color: C.gold, fontFamily: F.bold, fontSize: 17 },
  helpBtn: { minHeight: 44, paddingHorizontal: 16, borderRadius: 14, backgroundColor: C.panel, justifyContent: 'center' },
  helpTxt: { color: C.soft, fontFamily: F.medium, fontSize: 14 },
  hero: { flex: 1, borderRadius: 28, backgroundColor: '#121a2b', overflow: 'hidden' },
  shade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 110, backgroundColor: 'rgba(5,7,13,0.72)' },
  heroGolge: { position: 'absolute', right: '12%', top: 14, width: 150, height: 170, opacity: 0.95 },
  heroKacak: { position: 'absolute', left: '14%', top: 60, width: 120, height: 130 },
  heroText: { position: 'absolute', left: 20, right: 20, bottom: 20, gap: 6 },
  title: { color: '#f4f6fc', fontFamily: F.display, fontSize: 30, lineHeight: 34 },
  tag: { color: C.muted, fontFamily: F.body, fontSize: 15 },
  help: { backgroundColor: C.panel, borderRadius: 20, padding: 18, gap: 12 },
  helpH: { color: C.gold, fontFamily: F.bold, fontSize: 15 },
  helpB: { color: C.soft, fontFamily: F.body, fontSize: 15, lineHeight: 21 },
});
