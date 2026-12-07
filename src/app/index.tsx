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
  ['Kaçaklar', 'Takım olarak 3 dakikada 12 ışık küresi toplayın. Feneriniz Gölge’yi görünür yapar ve yavaşlatır, ama pil harcar ve yerinizi belli eder.'],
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
    <ScrollView
      style={{ flex: 1, backgroundColor: C.night }}
      contentContainerStyle={{ paddingTop: insets.top + 20, paddingBottom: insets.bottom + 28, paddingHorizontal: 22, gap: 18 }}
    >
      <View style={styles.top}>
        <Pressable accessibilityRole="button" accessibilityLabel="Profil" onPress={() => router.push('/profil')}>
          <Text style={styles.small}>{profile ? profile.name : `${rounds} tur oynandı`}</Text>
          <Text style={styles.lights}>{(profile?.lights ?? lights).toLocaleString('tr-TR')} ışık</Text>
        </Pressable>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: sound }}
            accessibilityLabel="Ses"
            onPress={() => setStore({ sound: !sound })}
            style={styles.helpBtn}
          >
            <Text style={styles.helpTxt}>{sound ? 'Ses açık' : 'Ses kapalı'}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => setHelp((h) => !h)} style={styles.helpBtn}>
            <Text style={styles.helpTxt}>{help ? 'Kapat' : 'Nasıl oynanır'}</Text>
          </Pressable>
        </View>
      </View>

      <ImageBackground source={require('../../assets/menu_arka.jpg')} resizeMode="cover" style={styles.hero} imageStyle={{ opacity: 0.85 }}>
        <View style={styles.shade} />
        <Image source={golge.sprites.idle} style={styles.heroGolge} resizeMode="contain" />
        <Image source={kacak.sprites.idle} style={styles.heroKacak} resizeMode="contain" />
        <View style={styles.heroText}>
          <Text style={styles.title}>Gölge{'\n'}Kovalamaca</Text>
          <Text style={styles.tag}>Fenerini yak. Ama dikkat, o da seni görür.</Text>
        </View>
      </ImageBackground>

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

      <Btn kind="gold" label={tutorialDone ? 'Oyna' : 'Oynamayı öğren'} onPress={play} style={{ minHeight: 62 }} />
      <Btn label="Karakterler" onPress={() => router.push('/karakterler')} />
      <Btn label="Arkadaşlarla oyna" onPress={() => router.push('/cevrimici')} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  small: { color: C.muted, fontFamily: F.body, fontSize: 13 },
  lights: { color: C.gold, fontFamily: F.bold, fontSize: 17 },
  helpBtn: { minHeight: 44, paddingHorizontal: 16, borderRadius: 14, backgroundColor: C.panel, justifyContent: 'center' },
  helpTxt: { color: C.soft, fontFamily: F.medium, fontSize: 14 },
  hero: { height: 360, borderRadius: 28, backgroundColor: '#121a2b', overflow: 'hidden' },
  shade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 150, backgroundColor: 'rgba(5,7,13,0.72)' },
  heroGolge: { position: 'absolute', right: 12, top: 18, width: 170, height: 200, opacity: 0.95 },
  heroKacak: { position: 'absolute', left: 22, top: 90, width: 140, height: 150 },
  heroText: { position: 'absolute', left: 20, right: 20, bottom: 20, gap: 6 },
  title: { color: '#f4f6fc', fontFamily: F.display, fontSize: 36, lineHeight: 38 },
  tag: { color: C.muted, fontFamily: F.body, fontSize: 15 },
  help: { backgroundColor: C.panel, borderRadius: 20, padding: 18, gap: 12 },
  helpH: { color: C.gold, fontFamily: F.bold, fontSize: 15 },
  helpB: { color: C.soft, fontFamily: F.body, fontSize: 15, lineHeight: 21 },
});
