import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Animated, Easing, Image, Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HelpModal } from '../components/HelpModal';
import { Btn } from '../components/ui';
import { charById, charsOf } from '../characters';
import { dayKey } from '../progress';
import { refreshDay, setStore, useStore } from '../store';
import { C, F } from '../theme';
import { getLang, type Lang, setLang, t } from '../i18n';

const LANGS: { id: Lang; label: string }[] = [
  { id: 'tr', label: 'Türkçe' },
  { id: 'en', label: 'English' },
];

const SCENE_W = 440;
/** Right panel width (including its 22pt right padding) and the gap kept between it and the scene. */
const PANEL_MIN = 284;
const PANEL_MAX = 368;
const SCENE_GAP = 12;

/** menu_arka.jpg is 752x1344; the rug sits at about 44% of its height. */
const ROOM_ASPECT = 1344 / 752;
const ROOM_FOCUS = 0.44;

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
  const { width, height } = useWindowDimensions();
  // the buttons take only the room the chase scene leaves them (never under PANEL_MIN wide);
  // on the narrowest phones the scene shrinks a little instead
  const sceneLeft = insets.left + 24;
  const panelW = Math.min(PANEL_MAX, Math.max(PANEL_MIN, width - insets.right - sceneLeft - SCENE_W - SCENE_GAP));
  const iconW = panelW < 300 ? 38 : panelW < 340 ? 40 : 46;
  const sceneScale = Math.max(0.6, Math.min(1, (width - panelW - insets.right - sceneLeft - SCENE_GAP) / SCENE_W));
  const roomH = width * ROOM_ASPECT;
  const roomTop = Math.min(0, Math.max(height - roomH, height / 2 - roomH * ROOM_FOCUS));
  const { kacakChar, golgeChar, rounds, sound, tutorialDone, profile, progress } = useStore();
  useEffect(refreshDay, []);
  const questsDone = progress.day === dayKey() ? progress.qdone.filter(Boolean).length : 0;
  const [help, setHelp] = useState(false);
  const [langMenu, setLangMenu] = useState(false);
  const kacak = charById(kacakChar);
  const golge = charById(golgeChar);
  // a second runner on the Characters button, so it reads as "a cast to choose from"
  const extra = charsOf('kacak').find((c) => c.id !== kacakChar) ?? kacak;
  // the shadow surges forward and back, the runner hops along in front of it
  const golgeY = useFloat(10, 1800);
  const golgeX = useFloat(-18, 1400);
  const kacakY = useFloat(9, 260);
  const glow = useFloat(1, 1600);

  const play = () => {
    if (!tutorialDone) {
      router.push('/egitim');
      return;
    }
    router.push('/harita');
  };

  return (
    <View style={styles.root}>
      {/* the room picture is tall: show its middle (rug, armchair, lamp) instead of the dark wall at the top */}
      <Image
        source={require('../../assets/menu_arka.jpg')}
        style={{ position: 'absolute', left: 0, width, height: roomH, top: roomTop }}
        resizeMode="cover"
      />
      <LinearGradient
        colors={['rgba(5,7,13,0)', 'rgba(5,7,13,0)', 'rgba(5,7,13,0.82)']}
        locations={[0, 0.5, 0.72]}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={StyleSheet.absoluteFill}
      />
      {/* a soft dark corner behind the logo keeps it readable over the room */}
      <LinearGradient
        colors={['rgba(5,7,13,0.6)', 'rgba(5,7,13,0)']}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.45, y: 0.55 }}
        style={StyleSheet.absoluteFill}
      />
      <LinearGradient colors={['transparent', 'rgba(5,7,13,0.35)']} style={styles.floorShade} />

      {/* the scene: the runner flees with its lantern, the shadow lunges after it */}
      <View
        style={[styles.scene, { left: sceneLeft, transformOrigin: 'left bottom', transform: [{ scale: sceneScale }] }]}
        pointerEvents="none"
      >
        <Animated.Image
          source={require('../../assets/efekt/hale.png')}
          style={[styles.lanternGlow, { opacity: glow.interpolate({ inputRange: [-1, 0], outputRange: [0.95, 0.6] }) }]}
        />
        <Animated.Image
          source={golge.sprites.move}
          style={[styles.golge, { transform: [{ translateY: golgeY }, { translateX: golgeX }] }]}
          resizeMode="contain"
        />
        <Animated.Image source={kacak.sprites.move} style={[styles.kacak, { transform: [{ translateY: kacakY }] }]} resizeMode="contain" />
      </View>

      <View style={[styles.logoWrap, { top: insets.top + 6, left: insets.left + 30 }]} pointerEvents="none">
        <Text style={styles.logo}>{t.logo1}</Text>
        <Text style={[styles.logo, styles.logo2]}>{t.logo2}</Text>
        <Text style={styles.tag}>{t.tagline}</Text>
      </View>

      <View
        style={[
          styles.panel,
          { width: panelW + insets.right, paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16, paddingRight: insets.right + 22 },
        ]}
      >
        <View style={styles.topRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.profile}
            onPress={() => router.push('/profil')}
            style={styles.profile}
          >
            <Image source={kacak.sprites.idle} style={styles.avatar} resizeMode="contain" />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.profileName} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1.2}>
                {profile ? profile.name : t.roundsPlayed(rounds)}
              </Text>
              <Text style={styles.profileLights} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={1.2}>
                {t.lightsCount(progress.wallet)}
              </Text>
            </View>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.howToPlay}
            onPress={() => setHelp(true)}
            style={[styles.iconBtn, { width: iconW }]}
          >
            <Text style={styles.helpMark}>?</Text>
          </Pressable>
          <Pressable
            accessibilityRole="switch"
            accessibilityLabel={t.sound}
            accessibilityState={{ checked: sound }}
            onPress={() => setStore({ sound: !sound })}
            style={[styles.iconBtn, { width: iconW }]}
          >
            <Ionicons name={sound ? 'volume-high' : 'volume-mute'} size={24} color={sound ? C.gold : C.muted} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${t.language}: ${getLang() === 'tr' ? 'Türkçe' : 'English'}`}
            onPress={() => setLangMenu(true)}
            style={[styles.iconBtn, { width: iconW }]}
          >
            <Ionicons name="globe-outline" size={22} color={C.gold} style={{ marginTop: -8 }} />
            <Text style={styles.langCode}>{getLang().toUpperCase()}</Text>
          </Pressable>
        </View>

        <View style={styles.buttons}>
          <Btn
            kind="gold"
            icon="play"
            align="left"
            label={t.play}
            onPress={play}
            style={{ minHeight: 64 }}
          />
          <Btn icon="people" align="left" label={t.playWithFriends} onPress={() => router.push('/cevrimici')} style={styles.glass} />
          <View style={styles.pair}>
            <Btn
              align="left"
              label={t.characters}
              onPress={() => router.push('/karakterler')}
              style={{ ...styles.glass, flex: 1, paddingRight: 10 }}
              leading={
                <View style={styles.trio}>
                  <Image source={extra.sprites.idle} style={[styles.trioImg, styles.trioLeft]} resizeMode="contain" />
                  <Image source={golge.sprites.idle} style={[styles.trioImg, styles.trioRight]} resizeMode="contain" />
                  <Image source={kacak.sprites.idle} style={[styles.trioImg, styles.trioFront]} resizeMode="contain" />
                </View>
              }
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${t.quests} ${t.questsDone(questsDone, 3)}`}
              onPress={() => router.push('/gorevler')}
              style={({ pressed }) => [
                styles.glass,
                styles.questBtn,
                panelW < 330 && { width: 72 },
                pressed && { transform: [{ scale: 0.97 }] },
              ]}
            >
              <Ionicons name="ribbon" size={22} color={C.gold} />
              <Text style={styles.questTxt} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2}>
                {t.quests}
              </Text>
              <View style={[styles.questCount, questsDone === 3 && { backgroundColor: C.gold }]}>
                <Text style={[styles.questCountTxt, questsDone === 3 && { color: C.goldInk }]}>{t.questsDone(questsDone, 3)}</Text>
              </View>
            </Pressable>
          </View>
        </View>
      </View>

      <Modal
        visible={langMenu}
        transparent
        animationType="fade"
        supportedOrientations={['landscape']}
        onRequestClose={() => setLangMenu(false)}
      >
        <Pressable style={styles.langBackdrop} onPress={() => setLangMenu(false)} accessibilityLabel={t.close}>
          <View style={[styles.langCard, { top: insets.top + 76, right: insets.right + 22 }]}>
            {LANGS.map((l) => {
              const on = getLang() === l.id;
              return (
                <Pressable
                  key={l.id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  onPress={() => {
                    setLangMenu(false);
                    setLang(l.id);
                  }}
                  style={({ pressed }) => [styles.langRow, on && styles.langRowOn, pressed && { opacity: 0.8 }]}
                >
                  <Text style={[styles.langTxt, on && { color: C.gold }]}>{l.label}</Text>
                  {on && <Ionicons name="checkmark" size={20} color={C.gold} />}
                </Pressable>
              );
            })}
          </View>
        </Pressable>
      </Modal>
      <HelpModal
        visible={help}
        onClose={() => setHelp(false)}
        onTutorial={() => {
          setHelp(false);
          router.push('/egitim');
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.night },
  trio: { width: 58, height: 36 },
  trioImg: { position: 'absolute', bottom: 0, width: 28, height: 30 },
  trioLeft: { left: 0, bottom: 4, opacity: 0.9 },
  trioRight: { left: 30, bottom: 4, opacity: 0.9 },
  trioFront: { left: 14, bottom: -2, width: 30, height: 32 },
  floorShade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '35%' },
  logoWrap: { position: 'absolute' },
  logo: {
    color: C.gold,
    fontFamily: F.logo,
    fontSize: 60,
    // the font's own line height (1.38 em); anything less clips the dots of Ö and Ü on iOS
    lineHeight: 84,
    textShadowColor: 'rgba(255,170,60,0.55)',
    textShadowRadius: 18,
    textShadowOffset: { width: 0, height: 0 },
  },
  logo2: { color: '#f4f6fc', textShadowColor: 'rgba(127,211,255,0.45)', marginLeft: 6, marginTop: -22 },
  tag: { color: C.soft, fontFamily: F.medium, fontSize: 14, marginTop: -6 },
  scene: { position: 'absolute', bottom: 0, width: SCENE_W, height: 270 },
  lanternGlow: {
    position: 'absolute',
    left: 150,
    bottom: -110,
    width: 340,
    height: 340,
  },
  golge: { position: 'absolute', left: 0, bottom: 10, width: 268, height: 244, opacity: 0.94 },
  kacak: { position: 'absolute', left: 236, bottom: 4, width: 168, height: 168 },
  panel: { position: 'absolute', right: 0, top: 0, bottom: 0 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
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
  avatar: { width: 32, height: 32 },
  profileName: { color: C.ink, fontFamily: F.medium, fontSize: 14, lineHeight: 16 },
  profileLights: { color: C.gold, fontFamily: F.bold, fontSize: 13 },
  iconBtn: {
    height: 48,
    borderRadius: 16,
    backgroundColor: 'rgba(20,28,46,0.85)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  // the buttons sit low, their bottom edge level with the runner's feet on the left
  buttons: { flex: 1, justifyContent: 'flex-end', gap: 12, paddingBottom: 20 },
  langCode: { position: 'absolute', bottom: 3, color: C.soft, fontFamily: F.bold, fontSize: 9, letterSpacing: 0.5 },
  langBackdrop: { flex: 1, backgroundColor: 'rgba(3,5,10,0.45)' },
  langCard: {
    position: 'absolute',
    width: 200,
    backgroundColor: C.panel,
    borderRadius: 16,
    padding: 6,
    borderWidth: 1,
    borderColor: C.line,
  },
  langRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    minHeight: 48,
    borderRadius: 12,
  },
  langRowOn: { backgroundColor: 'rgba(255,207,107,0.1)' },
  langTxt: { color: C.ink, fontFamily: F.bold, fontSize: 16 },
  helpMark: { color: C.gold, fontFamily: F.logo, fontSize: 28, lineHeight: 32, marginTop: 2 },
  pair: { flexDirection: 'row', gap: 10 },
  questBtn: { width: 84, minHeight: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center', gap: 1, paddingTop: 4 },
  questTxt: { color: C.ink, fontFamily: F.bold, fontSize: 12, maxWidth: 76 },
  questCount: { position: 'absolute', top: -7, right: -5, minWidth: 30, height: 20, borderRadius: 10, paddingHorizontal: 6, backgroundColor: C.panel2, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  questCountTxt: { color: C.soft, fontFamily: F.bold, fontSize: 11, fontVariant: ['tabular-nums'] },
  glass: { backgroundColor: 'rgba(24,33,54,0.78)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)' },
});
