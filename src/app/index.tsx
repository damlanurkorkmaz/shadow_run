import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Animated, Easing, Image, ImageBackground, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HelpModal } from '../components/HelpModal';
import { Btn } from '../components/ui';
import { charById } from '../characters';
import { drawMatch, setStore, useStore } from '../store';
import { C, F } from '../theme';

/** A slow up-and-down drift, so the menu feels alive. */
const useFloat = (distance: number, ms: number, delay = 0) => {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: ms, delay, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(v, { toValue: 0, duration: ms, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [v, ms, delay]);
  return v.interpolate({ inputRange: [0, 1], outputRange: [0, -distance] });
};

export default function Menu() {
  const insets = useSafeAreaInsets();
  const { kacakChar, golgeChar, lights, rounds, sound, tutorialDone, profile } = useStore();
  const [help, setHelp] = useState(false);
  const kacak = charById(kacakChar);
  const golge = charById(golgeChar);
  const golgeY = useFloat(14, 2200);
  const kacakY = useFloat(5, 900, 300);
  const glow = useFloat(1, 1600);

  const play = () => {
    if (!tutorialDone) {
      router.push('/egitim');
      return;
    }
    setStore({ match: drawMatch(), online: false });
    router.push('/kura');
  };

  return (
    <ImageBackground source={require('../../assets/menu_arka.jpg')} resizeMode="cover" style={styles.root} imageStyle={styles.roomImage}>
      <LinearGradient
        colors={['rgba(5,7,13,0)', 'rgba(5,7,13,0)', 'rgba(5,7,13,0.78)']}
        locations={[0, 0.55, 0.85]}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={StyleSheet.absoluteFill}
      />
      {/* a soft dark corner behind the logo keeps it readable over the busy wall */}
      <LinearGradient
        colors={['rgba(5,7,13,0.75)', 'rgba(5,7,13,0)']}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.55, y: 0.6 }}
        style={StyleSheet.absoluteFill}
      />
      <LinearGradient colors={['transparent', 'rgba(5,7,13,0.45)']} style={styles.floorShade} />

      {/* the scene: a runner with a lantern, the shadow behind */}
      <View style={[styles.scene, { left: insets.left + 24 }]} pointerEvents="none">
        <Animated.Image
          source={require('../../assets/efekt/hale.png')}
          style={[styles.lanternGlow, { opacity: glow.interpolate({ inputRange: [-1, 0], outputRange: [0.95, 0.6] }) }]}
        />
        <Animated.Image source={golge.sprites.idle} style={[styles.golge, { transform: [{ translateY: golgeY }] }]} resizeMode="contain" />
        <Animated.Image source={kacak.sprites.idle} style={[styles.kacak, { transform: [{ translateY: kacakY }] }]} resizeMode="contain" />
      </View>

      <View style={[styles.logoWrap, { top: insets.top + 18, left: insets.left + 30 }]} pointerEvents="none">
        <Text style={styles.logo}>SHADOW</Text>
        <Text style={[styles.logo, styles.logo2]}>RUN</Text>
        <Text style={styles.tag}>Fenerini yak. Ama dikkat, o da seni görür.</Text>
      </View>

      <View style={[styles.panel, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16, paddingRight: insets.right + 22 }]}>
        <View style={styles.topRow}>
          <Pressable accessibilityRole="button" accessibilityLabel="Profil" onPress={() => router.push('/profil')} style={styles.profile}>
            <Image source={kacak.sprites.idle} style={styles.avatar} resizeMode="contain" />
            <View style={{ flex: 1 }}>
              <Text style={styles.profileName} numberOfLines={1}>
                {profile ? profile.name : `${rounds} tur`}
              </Text>
              <Text style={styles.profileLights}>{(profile?.lights ?? lights).toLocaleString('tr-TR')} ışık</Text>
            </View>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Nasıl oynanır" onPress={() => setHelp(true)} style={styles.iconBtn}>
            <Text style={styles.helpMark}>?</Text>
          </Pressable>
          <Pressable
            accessibilityRole="switch"
            accessibilityLabel="Ses"
            accessibilityState={{ checked: sound }}
            onPress={() => setStore({ sound: !sound })}
            style={styles.iconBtn}
          >
            <Ionicons name={sound ? 'volume-high' : 'volume-mute'} size={24} color={sound ? C.gold : C.muted} />
          </Pressable>
        </View>

        <View style={styles.buttons}>
          <Btn kind="gold" icon="play" label={tutorialDone ? 'Oyna' : 'Oynamayı öğren'} onPress={play} style={{ minHeight: 64 }} />
          <Btn icon="people" label="Arkadaşlarla oyna" onPress={() => router.push('/cevrimici')} style={styles.glass} />
          <Btn
            label="Karakterler"
            onPress={() => router.push('/karakterler')}
            style={styles.glass}
            leading={
              <View style={styles.duo}>
                <Image source={kacak.sprites.idle} style={styles.duoImg} resizeMode="contain" />
                <Image source={golge.sprites.idle} style={[styles.duoImg, styles.duoBack]} resizeMode="contain" />
              </View>
            }
          />
        </View>
      </View>

      <HelpModal
        visible={help}
        onClose={() => setHelp(false)}
        onTutorial={() => {
          setHelp(false);
          router.push('/egitim');
        }}
      />
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.night },
  roomImage: { opacity: 1 },
  duo: { width: 44, height: 34 },
  duoImg: { position: 'absolute', left: 0, bottom: 0, width: 28, height: 30, zIndex: 2 },
  duoBack: { left: 18, bottom: 4, zIndex: 1, opacity: 0.9 },
  floorShade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '35%' },
  logoWrap: { position: 'absolute' },
  logo: {
    color: C.gold,
    fontFamily: F.logo,
    fontSize: 58,
    lineHeight: 60,
    textShadowColor: 'rgba(255,170,60,0.55)',
    textShadowRadius: 18,
    textShadowOffset: { width: 0, height: 0 },
  },
  logo2: { color: '#f4f6fc', textShadowColor: 'rgba(127,211,255,0.45)', marginLeft: 6 },
  tag: { color: C.soft, fontFamily: F.medium, fontSize: 14, marginTop: 8 },
  scene: { position: 'absolute', bottom: 0, width: 360, height: 230 },
  lanternGlow: {
    position: 'absolute',
    left: -40,
    bottom: -90,
    width: 300,
    height: 300,
  },
  golge: { position: 'absolute', left: 138, bottom: 16, width: 196, height: 210, opacity: 0.94 },
  kacak: { position: 'absolute', left: 46, bottom: 10, width: 116, height: 124 },
  panel: { position: 'absolute', right: 0, top: 0, bottom: 0, width: 330, justifyContent: 'space-between' },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  profile: {
    flex: 1,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(20,28,46,0.72)',
    borderRadius: 16,
    paddingHorizontal: 10,
  },
  avatar: { width: 34, height: 34 },
  profileName: { color: C.ink, fontFamily: F.medium, fontSize: 14 },
  profileLights: { color: C.gold, fontFamily: F.bold, fontSize: 13 },
  iconBtn: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: 'rgba(20,28,46,0.85)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttons: { gap: 12 },
  helpMark: { color: C.gold, fontFamily: F.display, fontSize: 28, lineHeight: 32, marginTop: 2 },
  glass: { backgroundColor: 'rgba(24,33,54,0.78)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)' },
});
