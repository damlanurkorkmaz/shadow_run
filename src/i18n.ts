import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import { useSyncExternalStore } from 'react';
import type { MapId } from './game/map';

/*
 * The game speaks Turkish and English. On first start a Turkish phone gets Turkish and every
 * other phone gets English; after that the globe button on the home screen decides, and the
 * choice is kept on the phone.
 */
export type Lang = 'tr' | 'en';

const LANG_KEY = 'golge-ebe/dil';

const phoneLang = (): Lang => {
  try {
    return getLocales()[0]?.languageCode === 'tr' ? 'tr' : 'en';
  } catch {
    return 'en';
  }
};

let lang: Lang = phoneLang();
const langListeners = new Set<() => void>();

export const getLang = () => lang;

/** Reads the language saved by the globe button, if there is one. Call before the first screen. */
export const loadLang = async () => {
  try {
    const saved = await AsyncStorage.getItem(LANG_KEY);
    if (saved === 'tr' || saved === 'en') lang = saved;
  } catch {
    // keep the phone's language
  }
};

export const setLang = (next: Lang) => {
  if (next === lang) return;
  lang = next;
  AsyncStorage.setItem(LANG_KEY, next).catch(() => {});
  langListeners.forEach((l) => l());
};

/** The current language; screens re-render (the root remounts) when it changes. */
export const useLang = () =>
  useSyncExternalStore(
    (l) => {
      langListeners.add(l);
      return () => langListeners.delete(l);
    },
    () => lang,
  );

/** Picks the Turkish or English text; handy inside data tables such as the character list. */
export const L = (tr: string, en: string) => (lang === 'tr' ? tr : en);

/** Formats a count the way the reader expects (1.250 in Turkish, 1,250 in English). */
export const num = (n: number) => n.toLocaleString(lang === 'tr' ? 'tr-TR' : 'en-US');

type MapText = { name: string; blurb: string; feature: string };

const tr = {
  brand: 'Gölge Ebe',
  language: 'Dil',
  botNames: ['Deniz', 'Ali', 'Selin', 'Mert', 'Ece', 'Kerem'],
  logo1: 'GÖLGE',
  logo2: 'EBE',
  tagline: 'Fenerini yak. Ama dikkat, o da seni görür.',

  back: 'Geri',
  close: 'Kapat',
  continue: 'Devam',
  ok: 'Tamam',
  backToMenu: 'Menüye dön',
  leaveRoom: 'Odadan çık',
  you: 'Sen',
  youTag: ' (sen)',
  sound: 'Ses',
  somethingWrong: 'Bir şeyler ters gitti.',
  noServer: 'Sunucuya ulaşılamadı. İnternet bağlantını kontrol et.',

  // home
  profile: 'Profil',
  howToPlay: 'Nasıl oynanır',
  play: 'Oyna',
  learnToPlay: 'Oynamayı öğren',
  playWithFriends: 'Arkadaşlarla oyna',
  characters: 'Karakterler',
  roundsPlayed: (n: number) => `${n} tur`,
  lightsCount: (n: number) => `${num(n)} ışık`,

  // help
  help: [
    { title: 'Kura', body: 'Her turda biri Gölge, diğerleri Kaçak olur.' },
    { title: 'Kaçaklar', body: 'Takımca ışık topla. Fener Gölge’yi görünür yapar ve yavaşlatır, ama pili biter. Fener düğmesini basılı tutarsan ışık sabit kalır, geri geri kaçabilirsin.' },
    { title: 'Gölge', body: 'Görünmezsin, yalnızca izlerin belli. Kaçaklara dokun. Atıl ile hızlan, Karartma ile fenerleri söndür.' },
    { title: 'Saklanmak', body: 'Kıpırdamadan duranın nefesi duyulur. Kalp atışın hızlanıyorsa Gölge yakında.' },
    { title: 'Bulaşma modu', body: 'Yakalanan Kaçak Gölge olur. Birini yakalarsa laneti ona geçirir ve yeniden Kaçak olur. En çok bulaştıran Salgın unvanını alır. Modu ve bot zorluğunu harita ekranından seçersin.' },
  ],
  playTutorial: 'Eğitimi oyna',
  gotIt: 'Anladım',

  // roles
  kacak: 'Kaçak',
  kacaklar: 'Kaçaklar',
  golge: 'Gölge',

  // characters screen
  charactersHint: 'Kurada hangi rol çıkarsa o rolün karakteriyle oynarsın.',
  selected: 'Seçili',
  select: 'Seç',

  // map picker
  pickMap: 'Harita seç',
  maps: {
    kosk: { name: 'Eski Köşk', blurb: 'Üç oda, dar kapılar, karanlık köşeler.', feature: 'Dar kapılar' },
    sera: { name: 'Kış Bahçesi', blurb: 'Ay ışığında açık bir sera. Uzağı görürsün ama saklanmak zor.', feature: 'Geniş görüş' },
    kutuphane: { name: 'Kütüphane', blurb: 'Raf raf koridorlar. Şamdan ışığına basan Gölge görünür.', feature: 'Işık halkaları' },
  } satisfies Record<MapId, MapText>,

  // draw
  drawInfo: (map: string, players: number, online: boolean) => `${map} · ${players} oyuncu${online ? ' · online' : ''}`,
  drawing: 'Kura çekiliyor',
  drawn: 'Kura çekildi',
  thisRoundsShadow: 'Bu turun Gölge’si',
  itsYou: 'Sensin',
  youAreShadow: 'Görünmezsin. Fener ışığından uzak dur, Kaçakları yakala.',
  youAreRunner: (char: string, goal: number) => `Sen ${char} ile Kaçak’sın. Takımınla ${goal} ışık topla.`,
  whoIsShadow: 'Işık kimde durursa Gölge o…',
  startsIn: (n: number) => `Başlıyor · ${n}`,

  // tutorial
  tutorialSteps: [
    { title: 'Hareket et', body: 'Ekranın herhangi bir yerine dokun ve sürükle. Parlayan ışık küresine git.' },
    { title: 'Fenerini yak', body: 'Sağ alttaki Fener butonuna bas. Fener önünü aydınlatır ama pil harcar.' },
    {
      title: 'Gölge geliyor',
      body: 'Mavi ayak izlerini ve kalp atışını takip et. Gölge’ye dön ve fenerini ona tut: ışıkta görünür olur ve yavaşlar. Fener düğmesini basılı tutarsan ışık sabit kalır, geri geri kaçabilirsin.',
    },
    { title: 'Saklan', body: 'Feneri söndür ve Gölge’den uzaklaş. Fener açıkken Gölge seni uzaktan görür.' },
    { title: 'Işıkları topla', body: 'Son olarak 2 ışık daha topla. Gerçek turda takımınla birlikte ışık toplayacaksın.' },
  ],
  ready: 'Hazırsın',
  readyBody:
    'Kurada Gölge çıkarsa görünmez olursun. Kaçaklara dokunarak onları yakalarsın. Atıl ile kısa süre hızlanır, Karartma ile bütün fenerleri 5 saniye söndürürsün.',
  playFirstRound: 'İlk turu oyna',

  // in game
  dragHint: 'Ekranın herhangi bir yerine dokunup sürükle',
  caughtLabel: 'Avlanan',
  lightProgress: (n: number, goal: number) => `Işık ${n}/${goal}`,
  pause: 'Duraklat',
  blackoutWarn: 'Karartma! Fenerler yanmıyor',
  shadowNear: 'Gölge çok yakın',
  lanternSeesYou: 'Fener seni görüyor, yavaşladın',
  invisible: 'Görünmezsin',
  youWereCaught: 'Yakalandın. Kaçaklara dokunup onları yavaşlat',
  lantern: 'Fener',
  lanternOff: 'Söndür',
  lanternLocked: 'Sabit',
  used: 'Kullanıldı',
  blackout: 'Karartma',
  dash: 'Atıl',
  pauseTitle: 'Mola',
  pauseOnline: 'Oyun diğerleri için devam ediyor.',
  pauseOffline: 'Gölge de bekliyor.',
  soundOn: 'Ses açık',
  soundOff: 'Ses kapalı',
  quitRound: 'Turu bırak',

  // results
  kacakWon: 'Kaçaklar kazandı',
  golgeWon: 'Gölge kazandı',
  yourTeamWon: 'Senin takımın kazandı.',
  caughtButOver: 'Yakalandın, ama tur bitti.',
  notThisTime: 'Bu sefer olmadı.',
  backToLobby: 'Lobiye dön',
  nextRound: 'Sonraki tur',
  scores: 'Skorlar',
  mostLight: 'En çok ışık: ',
  timeAndLights: (time: string, n: number, goal: number) => `${time} · ${n}/${goal} ışık`,
  rowGolge: (n: number) => `Gölge · ${n} av`,
  rowCaught: (n: number) => `Avlandı · ${n} ışık`,
  rowTurned: (n: number) => `Gölgeye döndü · ${n} av`,
  youTurned: 'Gölgeye döndün! Birini yakala, kurtul.',
  youFreed: 'Kurtuldun! Yine Kaçaksın.',
  salgin: 'Salgın',
  salginHint: 'En çok bulaştıran',
  modeLabel: 'Mod',
  botsLabel: 'Botlar',
  modes: {
    klasik: { name: 'Klasik', hint: 'Klasik: yakalanan Kaçak küçük bir gölge olur ve diğerlerini yavaşlatır.' },
    bulasma: { name: 'Bulaşma', hint: 'Bulaşma: yakalanan Kaçak Gölge olur. O da birini yakalarsa kurtulup yeniden Kaçak olur.' },
  } as Record<string, { name: string; hint: string }>,
  difficulties: { kolay: 'Kolay', normal: 'Normal', zor: 'Zor' } as Record<string, string>,
  hardHint: 'Zor botlara karşı %25 fazla ışık',
  hardBonus: 'Zor bonusu',
  rowKacak: (n: number) => `Kaçak · ${n} ışık`,

  // online
  connected: 'Bağlı',
  connecting: 'Bağlanıyor…',
  offline: 'Bağlantı yok, deneniyor',
  nickname: 'Takma adın',
  nicknameBody: 'Arkadaşların seni bu adla görecek. Şifre gerekmez, hesabın bu telefona kaydedilir.',
  nicknamePlaceholder: 'Örn. Gece Kuşu',
  nicknameLabel: 'Takma ad',
  createRoom: 'Oda kur',
  createRoomBody: 'Bir kod alırsın, arkadaşlarına gönderirsin. Eksik koltukları istersen botlar doldurur.',
  joinRoom: 'Odaya katıl',
  codePlaceholder: 'KOD',
  roomCode: 'Oda kodu',
  roomCodeSpoken: (code: string) => `Oda kodu ${code}`,
  join: 'Katıl',
  codeLength: 'Oda kodu 4 karakter olmalı.',
  badInvite: 'Bu davet linki geçersiz.',

  // lobby
  invite: (code: string, link: string) => `Gölge Ebe'de odama gel! Kod: ${code}\n${link}`,
  inviteFriends: 'Arkadaşlarını çağır',
  mapSpoken: (map: string, host: boolean) => `Harita: ${map}. ${host ? 'Değiştirmek için dokun.' : 'Haritayı ev sahibi seçer.'}`,
  change: 'Değiştir',
  hostPicks: 'Ev sahibi seçer',
  startRound: 'Turu başlat',
  roundRunning: 'Tur sürüyor…',
  waitingHost: 'Ev sahibinin turu başlatması bekleniyor.',
  players: 'Oyuncular',
  reconnecting: 'Bağlantı koptu, yeniden bağlanılıyor…',
  talking: 'Konuşuyor',
  host: 'Ev sahibi',
  readyState: 'Hazır',
  disconnected: 'Bağlantı koptu',
  hearPlayer: (name: string) => `${name} sesini duy`,
  friendsAppear: 'Arkadaşların katıldıkça burada görünecek.',
  fillBots: 'Botlarla tamamla',
  fillBotsHost: 'Eksik Kaçakları botlar oynar.',
  fillBotsGuest: 'Bunu ev sahibi seçer.',

  // radio
  radio: 'Takım telsizi',
  micOn: 'Mikrofonun açık.',
  listening: 'Dinliyorsun. Konuşmak için mikrofonu aç.',
  radioRule: 'Turda yalnızca Kaçaklar konuşur.',
  mic: 'Mikrofon',
  leaveRadio: 'Telsizden çık',
  radioQuiet: 'Telsiz sustu',
  micDenied: 'Mikrofona izin verilmedi. Ayarlar’dan açabilirsin.',
  radioFailed: 'Telsize bağlanılamadı. Biraz sonra tekrar dene.',

  // profile
  saved: 'Kaydedildi.',
  saveFailed: 'Kaydedilemedi.',
  deleteTitle: 'Hesabın silinsin mi?',
  deleteBody: 'Takma adın, ışıkların ve istatistiklerin sunucudan kalıcı olarak silinir. Bu geri alınamaz.',
  cancel: 'Vazgeç',
  delete: 'Sil',
  deleteFailed: 'Silinemedi, tekrar dene.',
  statLights: 'Işık',
  statRounds: 'Online tur',
  statWins: 'Galibiyet',
  save: 'Kaydet',
  deleteAccount: 'Hesabı sil',
  deleteAccountBody: 'Sunucudaki her şey silinir. Bu telefondaki çevrimdışı ilerlemen kalır.',
  deleteMyAccount: 'Hesabımı sil',
  noAccount: (rounds: number, lights: number) =>
    `Henüz online hesabın yok. Bu telefonda ${rounds} tur oynadın, ${num(lights)} ışık topladın.`,
  pickNickname: 'Takma ad seç',
  needNickname: 'Önce bir takma ad seçmelisin.',

  // progress: wallet, unlocks, quests, badges
  wallet: 'Cüzdan',
  unlockFor: (n: number) => `Aç · ${num(n)}`,
  locked: 'Kilitli',
  needMore: (n: number) => `${num(n)} ışık daha lazım`,
  unlocked: 'Açıldı!',
  lanternTab: 'Fener',
  lanternHint: 'Kaçak olduğunda fenerin bu renkte yanar. Online maçlarda herkes görür.',
  glows: { sicak: 'Sıcak', buz: 'Buz', zumrut: 'Zümrüt', gul: 'Gül', mor: 'Mor' } as Record<string, string>,
  quests: 'Görevler',
  badges: 'Rozetler',
  dailyQuests: 'Günlük görevler',
  questsRenew: 'Görevler her gün yenilenir.',
  allQuestsBonus: (n: number) => `Üçünü de bitir: +${num(n)} ışık`,
  streakDays: (n: number) => `${n} günlük seri`,
  streakHint: (pct: number) => `Her gün en az bir görev bitir. Seri ödülleri büyütür: şu an +%${pct}.`,
  noStreak: 'Bugün bir görev bitir, seri başlasın.',
  questText: {
    play: (n: number) => `${n} tur oyna`,
    lights: (n: number) => `${n} ışık topla`,
    winRunner: () => 'Kaçak olarak kazan',
    survive: () => 'Yakalanmadan bir turu bitir',
    lightTime: (n: number) => `Gölge’yi ${n} saniye fenerinde tut`,
    catch: (n: number) => `Gölge olarak ${n} Kaçak yakala`,
    online: () => 'Arkadaşlarınla online bir tur oyna',
    sera: () => 'Kış Bahçesi’nde bir tur oyna',
    kutuphane: () => 'Kütüphane’de bir tur oyna',
    infect: () => 'Bulaşma’da Gölge’ye dönünce bir Kaçak yakala',
  } as Record<string, (n: number) => string>,
  badgeText: {
    first: ['İlk Adım', 'İlk turunu oyna'],
    lights100: ['Işık Avcısı', 'Toplam 100 ışık topla'],
    lights1000: ['Işık Ustası', 'Toplam 1.000 ışık topla'],
    untouched: ['Dokunulmaz', 'Hiç yakalanmadan Kaçak olarak kazan'],
    lastSecond: ['Son Saniye', 'Son 10 saniyede kazan'],
    hunter: ['Avcı', 'Bir turda 3 Kaçak yakala'],
    allCaught: ['Tam Av', 'Bütün Kaçakları yakala'],
    lantern20: ['Fener Ustası', 'Gölge’yi bir turda 20 saniye fenerinde tut'],
    blackout: ['Karanlığa Rağmen', 'Karartmadan sonra yakalanmadan kazan'],
    explorer: ['Kâşif', 'Üç haritada da kazan'],
    social: ['Takım Oyuncusu', '5 online tur oyna'],
    streak7: ['Bir Hafta', '7 günlük seriye ulaş'],
    collector: ['Koleksiyoncu', 'Bütün karakterleri aç'],
    bulasici: ['Bulaşıcı', 'Gölge’ye döndükten sonra bir turda 2 Kaçak yakala'],
  } as Record<string, [string, string]>,
  rewardsTitle: 'Kazandıkların',
  roundLights: 'Tur',
  questDone: 'Görev',
  dailyBonus: 'Günlük bonus',
  newBadge: 'Yeni rozet',
  questsDone: (done: number, total: number) => `${done}/${total}`,

  // reporting and blocking
  playerMenu: (name: string) => `${name} için seçenekler`,
  report: 'Şikayet et',
  block: 'Engelle',
  unblock: 'Engeli kaldır',
  blocked: 'Engellenen',
  noBlocked: 'Engellediğin kimse yok.',
  reportWhy: 'Neden şikayet ediyorsun?',
  reasons: {
    name: 'Uygunsuz takma ad',
    voice: 'Telsizde taciz ya da küfür',
    behavior: 'Oyunda kötü davranış',
    other: 'Başka bir sebep',
  } as Record<string, string>,
  reportThanks: 'Teşekkürler, şikayetin bize ulaştı. 24 saat içinde inceleriz.',
  alsoBlock: 'Bu oyuncuyu da engelle',
  blockTitle: (name: string) => `${name} engellensin mi?`,
  blockBody: 'Seni davet edemez, odana giremez; sesini ve hızlı mesajlarını duymazsın. Arkadaşlığınız da biter.',
  removeFriendShort: 'Arkadaşlıktan çıkar',

  // rematch, friends, quick messages
  rematch: 'Rövanş',
  lobbyShort: 'Lobi',
  waitingOthers: 'Bekleniyor',
  wantsAgain: 'Rövanş istiyor',
  leave: 'Çık',
  callFriends: 'Arkadaşları çağır',
  addFriendNamed: (name: string) => `${name} arkadaş olarak ekle`,
  invitedBy: (name: string) => `${name} seni odasına çağırıyor`,
  friends: 'Arkadaşlar',
  recentPlayers: 'Oynadıkların',
  online: 'Çevrimiçi',
  inGame: 'Oyunda',
  offlineState: 'Çevrimdışı',
  inviteBtn: 'Davet et',
  invited: 'Gönderildi',
  add: 'Ekle',
  added: 'Arkadaşın',
  removeFriend: (name: string) => `${name} arkadaşlardan çıkar`,
  noFriends: 'Henüz arkadaşın yok. Birlikte oynadığın kişileri “Oynadıkların” sekmesinden ekleyebilirsin.',
  noRecent: 'Online bir tur oynadığında birlikte oynadıkların burada görünür.',
  inviteNeedsRoom: 'Davet etmek için önce bir oda kur.',
  needAccount: 'Arkadaşlar için önce online bir takma ad seç.',
  agoMinutes: (n: number) => (n < 1 ? 'az önce' : n < 60 ? `${n} dk önce` : n < 1440 ? `${Math.floor(n / 60)} sa önce` : `${Math.floor(n / 1440)} gün önce`),
  quickChat: 'Hızlı mesaj',
  says: {
    buraya: 'Buraya!',
    kac: 'Kaç!',
    golge: 'Gölge burada!',
    isik: 'Işık burada',
    yardim: 'Yardım!',
    tamam: 'Tamam',
  } as Record<string, string>,

  // server answers, by their code
  errors: {
    version: 'Uygulamayı güncellemen gerekiyor.',
    auth: 'Hesap bulunamadı.',
    'no-room': 'Bu kodla bir oda yok.',
    started: 'Bu odada tur başladı. Bitince tekrar dene.',
    full: 'Oda dolu.',
    'no-voice': 'Telsiz şu an kullanılamıyor.',
    few: 'Başlamak için en az 2 oyuncu ya da botlar gerekiyor.',
    rate: 'Çok fazla deneme. Biraz sonra tekrar dene.',
    name: 'Takma ad 2-16 karakter olmalı; harf, rakam, boşluk, _ . - kullanılabilir.',
    'name-bad': 'Bu takma ad kullanılamaz. Başka bir ad dene.',
    blocked: 'Bu odaya giremezsin.',
    removed: 'Oda sahibi seni odadan çıkardı.',
    friend: 'Arkadaş eklenemedi.',
    server: 'Sunucu hatası.',
  } as Record<string, string>,
};

type Dict = typeof tr;

const en: Dict = {
  brand: 'Hide & Glow',
  language: 'Language',
  botNames: ['Sam', 'Max', 'Lily', 'Ben', 'Zoe', 'Leo'],
  logo1: 'HIDE &',
  logo2: 'GLOW',
  tagline: 'Light your lantern. But careful: it sees you too.',

  back: 'Back',
  close: 'Close',
  continue: 'Continue',
  ok: 'Done',
  backToMenu: 'Back to menu',
  leaveRoom: 'Leave room',
  you: 'You',
  youTag: ' (you)',
  sound: 'Sound',
  somethingWrong: 'Something went wrong.',
  noServer: 'Can’t reach the server. Check your internet connection.',

  profile: 'Profile',
  howToPlay: 'How to play',
  play: 'Play',
  learnToPlay: 'Learn to play',
  playWithFriends: 'Play with friends',
  characters: 'Characters',
  roundsPlayed: (n) => `${n} ${n === 1 ? 'round' : 'rounds'}`,
  lightsCount: (n) => `${num(n)} ${n === 1 ? 'light' : 'lights'}`,

  help: [
    { title: 'The draw', body: 'Each round one player becomes the Shadow, the rest are Runners.' },
    { title: 'Runners', body: 'Collect lights as a team. Your lantern reveals and slows the Shadow, but its battery runs out. Hold the lantern button to keep the light where it points and back away.' },
    { title: 'Shadow', body: 'You’re invisible; only your footprints show. Touch the Runners to catch them. Dash for a burst of speed, Blackout to put out every lantern.' },
    { title: 'Hiding', body: 'Stand still too long and your breathing gives you away. If your heartbeat speeds up, the Shadow is close.' },
    { title: 'Infection mode', body: 'A caught Runner turns into a Shadow. Catch someone to pass the curse on and run again. Whoever spreads it most earns the Outbreak title. Pick the mode and bot difficulty on the map screen.' },
  ],
  playTutorial: 'Play the tutorial',
  gotIt: 'Got it',

  kacak: 'Runner',
  kacaklar: 'Runners',
  golge: 'Shadow',

  charactersHint: 'Pick one character for each role. The draw decides which one you play.',
  selected: 'Selected',
  select: 'Select',

  pickMap: 'Choose a map',
  maps: {
    kosk: { name: 'Old Mansion', blurb: 'Three rooms, narrow doors, dark corners.', feature: 'Narrow doors' },
    sera: { name: 'Winter Garden', blurb: 'An open greenhouse under the moon. You see far, but hiding is hard.', feature: 'Wide view' },
    kutuphane: { name: 'Library', blurb: 'Row after row of shelves. A Shadow that steps into candlelight is revealed.', feature: 'Pools of light' },
  },

  drawInfo: (map, players, online) => `${map} · ${players} players${online ? ' · online' : ''}`,
  drawing: 'Drawing roles',
  drawn: 'Roles drawn',
  thisRoundsShadow: 'This round’s Shadow',
  itsYou: 'It’s you',
  youAreShadow: 'You’re invisible. Keep out of lantern light and catch the Runners.',
  youAreRunner: (char, goal) => `You’re a Runner, playing as ${char}. Collect ${goal} lights with your team.`,
  whoIsShadow: 'Whoever the light stops on is the Shadow…',
  startsIn: (n) => `Starting · ${n}`,

  tutorialSteps: [
    { title: 'Move', body: 'Touch anywhere on the screen and drag. Head for the glowing orb.' },
    { title: 'Light your lantern', body: 'Tap the Lantern button at the bottom right. It lights the way ahead but drains its battery.' },
    {
      title: 'The Shadow is coming',
      body: 'Follow the blue footprints and listen to your heartbeat. Turn toward the Shadow and shine your lantern on it: in the light it shows up and slows down. Hold the lantern button to keep the light on it while you back away.',
    },
    { title: 'Hide', body: 'Turn off your lantern and get away from the Shadow. While your lantern is on, the Shadow can see you from far away.' },
    { title: 'Collect the lights', body: 'Finally, collect 2 more lights. In a real round, you and your team collect lights together.' },
  ],
  ready: 'You’re ready',
  readyBody:
    'If the draw makes you the Shadow, you’re invisible. Touch the Runners to catch them. Dash gives you a short burst of speed, and Blackout puts out every lantern for 5 seconds.',
  playFirstRound: 'Play your first round',

  dragHint: 'Touch anywhere on the screen and drag',
  caughtLabel: 'Caught',
  lightProgress: (n, goal) => `Lights ${n}/${goal}`,
  pause: 'Pause',
  blackoutWarn: 'Blackout! The lanterns are out',
  shadowNear: 'The Shadow is very close',
  lanternSeesYou: 'A lantern has spotted you. You’re slowed down',
  invisible: 'You’re invisible',
  youWereCaught: 'You’ve been caught. Touch the Runners to slow them down',
  lantern: 'Lantern',
  lanternOff: 'Turn off',
  lanternLocked: 'Locked',
  used: 'Used',
  blackout: 'Blackout',
  dash: 'Dash',
  pauseTitle: 'Paused',
  pauseOnline: 'The game goes on for everyone else.',
  pauseOffline: 'The Shadow is waiting too.',
  soundOn: 'Sound on',
  soundOff: 'Sound off',
  quitRound: 'Quit round',

  kacakWon: 'The Runners win',
  golgeWon: 'The Shadow wins',
  yourTeamWon: 'Your team won.',
  caughtButOver: 'You got caught, but the round is over.',
  notThisTime: 'Not this time.',
  backToLobby: 'Back to lobby',
  nextRound: 'Next round',
  scores: 'Scores',
  mostLight: 'Most lights: ',
  timeAndLights: (time, n, goal) => `${time} · ${n}/${goal} lights`,
  rowGolge: (n) => `Shadow · ${n} caught`,
  rowCaught: (n) => `Caught · ${n} ${n === 1 ? 'light' : 'lights'}`,
  rowTurned: (n) => `Turned · ${n} caught`,
  youTurned: 'You turned into a Shadow! Catch someone to break free.',
  youFreed: 'You broke free! You’re a Runner again.',
  salgin: 'Outbreak',
  salginHint: 'Spread it the most',
  modeLabel: 'Mode',
  botsLabel: 'Bots',
  modes: {
    klasik: { name: 'Classic', hint: 'Classic: a caught Runner becomes a little shadow that slows the others.' },
    bulasma: { name: 'Infection', hint: 'Infection: a caught Runner turns into a Shadow, and breaks free by catching someone else.' },
  },
  difficulties: { kolay: 'Easy', normal: 'Normal', zor: 'Hard' },
  hardHint: '25% more lights against hard bots',
  hardBonus: 'Hard bonus',
  rowKacak: (n) => `Runner · ${n} ${n === 1 ? 'light' : 'lights'}`,

  connected: 'Connected',
  connecting: 'Connecting…',
  offline: 'No connection, retrying',
  nickname: 'Your nickname',
  nicknameBody: 'Your friends will see you by this name. No password needed; your account is saved on this phone.',
  nicknamePlaceholder: 'e.g. Night Owl',
  nicknameLabel: 'Nickname',
  createRoom: 'Create a room',
  createRoomBody: 'You get a code to send to your friends. If you like, bots fill any empty seats.',
  joinRoom: 'Join a room',
  codePlaceholder: 'CODE',
  roomCode: 'Room code',
  roomCodeSpoken: (code) => `Room code ${code}`,
  join: 'Join',
  codeLength: 'The room code has 4 characters.',
  badInvite: 'This invite link isn’t valid.',

  invite: (code, link) => `Come to my room in Hide & Glow! Code: ${code}\n${link}`,
  inviteFriends: 'Invite your friends',
  mapSpoken: (map, host) => `Map: ${map}. ${host ? 'Tap to change.' : 'The host picks the map.'}`,
  change: 'Change',
  hostPicks: 'Host picks',
  startRound: 'Start round',
  roundRunning: 'Round in progress…',
  waitingHost: 'Waiting for the host to start the round.',
  players: 'Players',
  reconnecting: 'Connection lost, reconnecting…',
  talking: 'Talking',
  host: 'Host',
  readyState: 'Ready',
  disconnected: 'Disconnected',
  hearPlayer: (name) => `Hear ${name}`,
  friendsAppear: 'Your friends show up here as they join.',
  fillBots: 'Fill with bots',
  fillBotsHost: 'Bots play the missing Runners.',
  fillBotsGuest: 'The host decides this.',

  radio: 'Team radio',
  micOn: 'Your mic is on.',
  listening: 'You’re listening. Turn on the mic to talk.',
  radioRule: 'During a round, only Runners can talk.',
  mic: 'Microphone',
  leaveRadio: 'Leave the radio',
  radioQuiet: 'Radio off',
  micDenied: 'No microphone permission. You can turn it on in Settings.',
  radioFailed: 'Couldn’t connect to the radio. Try again in a moment.',

  saved: 'Saved.',
  saveFailed: 'Couldn’t save.',
  deleteTitle: 'Delete your account?',
  deleteBody: 'Your nickname, lights and stats are permanently deleted from the server. This can’t be undone.',
  cancel: 'Cancel',
  delete: 'Delete',
  deleteFailed: 'Couldn’t delete, try again.',
  statLights: 'Lights',
  statRounds: 'Online rounds',
  statWins: 'Wins',
  save: 'Save',
  deleteAccount: 'Delete account',
  deleteAccountBody: 'Everything on the server is deleted. Your offline progress stays on this phone.',
  deleteMyAccount: 'Delete my account',
  noAccount: (rounds, lights) =>
    `You don’t have an online account yet. On this phone you’ve played ${rounds} ${rounds === 1 ? 'round' : 'rounds'} and collected ${num(lights)} ${lights === 1 ? 'light' : 'lights'}.`,
  pickNickname: 'Choose a nickname',
  needNickname: 'Choose a nickname first.',

  // reporting and blocking
  playerMenu: (name) => `Options for ${name}`,
  report: 'Report',
  block: 'Block',
  unblock: 'Unblock',
  blocked: 'Blocked',
  noBlocked: 'You haven’t blocked anyone.',
  reportWhy: 'Why are you reporting them?',
  reasons: {
    name: 'Offensive nickname',
    voice: 'Harassment or swearing on the radio',
    behavior: 'Bad behaviour in the game',
    other: 'Something else',
  },
  reportThanks: 'Thanks, we got your report and will look at it within 24 hours.',
  alsoBlock: 'Block this player too',
  blockTitle: (name) => `Block ${name}?`,
  blockBody: 'They can’t invite you or join your room, and you won’t hear their voice or quick messages. Your friendship ends too.',
  removeFriendShort: 'Remove friend',

  // rematch, friends, quick messages
  rematch: 'Rematch',
  lobbyShort: 'Lobby',
  waitingOthers: 'Waiting',
  wantsAgain: 'Wants a rematch',
  leave: 'Leave',
  callFriends: 'Call friends',
  addFriendNamed: (name) => `Add ${name} as a friend`,
  invitedBy: (name) => `${name} is calling you to their room`,
  friends: 'Friends',
  recentPlayers: 'Played with',
  online: 'Online',
  inGame: 'In a round',
  offlineState: 'Offline',
  inviteBtn: 'Invite',
  invited: 'Sent',
  add: 'Add',
  added: 'Friend',
  removeFriend: (name) => `Remove ${name} from friends`,
  noFriends: 'No friends yet. Add people you played with from “Played with”.',
  noRecent: 'People you play online rounds with show up here.',
  inviteNeedsRoom: 'Create a room first to invite friends.',
  needAccount: 'Pick an online nickname first to have friends.',
  agoMinutes: (n) => (n < 1 ? 'just now' : n < 60 ? `${n} min ago` : n < 1440 ? `${Math.floor(n / 60)} h ago` : `${Math.floor(n / 1440)} d ago`),
  quickChat: 'Quick message',
  says: {
    buraya: 'Over here!',
    kac: 'Run!',
    golge: 'Shadow here!',
    isik: 'Light here',
    yardim: 'Help!',
    tamam: 'OK',
  },

  // progress: wallet, unlocks, quests, badges
  wallet: 'Wallet',
  unlockFor: (n) => `Unlock · ${num(n)}`,
  locked: 'Locked',
  needMore: (n) => `${num(n)} more lights needed`,
  unlocked: 'Unlocked!',
  lanternTab: 'Lantern',
  lanternHint: 'Your lantern glows in this colour when you’re a Runner. Everyone sees it online.',
  glows: { sicak: 'Warm', buz: 'Ice', zumrut: 'Emerald', gul: 'Rose', mor: 'Violet' },
  quests: 'Quests',
  badges: 'Badges',
  dailyQuests: 'Daily quests',
  questsRenew: 'New quests every day.',
  allQuestsBonus: (n) => `Finish all three: +${num(n)} lights`,
  streakDays: (n) => `${n}-day streak`,
  streakHint: (pct) => `Finish at least one quest every day. Your streak boosts rewards: +${pct}% now.`,
  noStreak: 'Finish a quest today to start a streak.',
  questText: {
    play: (n) => `Play ${n} rounds`,
    lights: (n) => `Collect ${n} lights`,
    winRunner: () => 'Win as a Runner',
    survive: () => 'Finish a round without getting caught',
    lightTime: (n) => `Keep the Shadow in your light for ${n} seconds`,
    catch: (n) => `Catch ${n} Runners as the Shadow`,
    online: () => 'Play an online round with friends',
    sera: () => 'Play a round in the Winter Garden',
    kutuphane: () => 'Play a round in the Library',
    infect: () => 'In Infection, catch a Runner after you turn',
  },
  badgeText: {
    first: ['First Steps', 'Play your first round'],
    lights100: ['Light Hunter', 'Collect 100 lights in total'],
    lights1000: ['Light Master', 'Collect 1,000 lights in total'],
    untouched: ['Untouchable', 'Win as a Runner without getting caught'],
    lastSecond: ['Last Second', 'Win with 10 seconds or less to go'],
    hunter: ['Hunter', 'Catch 3 Runners in one round'],
    allCaught: ['Clean Sweep', 'Catch every Runner'],
    lantern20: ['Lantern Master', 'Keep the Shadow in your light for 20 seconds in one round'],
    blackout: ['Through the Dark', 'Win after a Blackout without getting caught'],
    explorer: ['Explorer', 'Win on all three maps'],
    social: ['Team Player', 'Play 5 online rounds'],
    streak7: ['One Week', 'Reach a 7-day streak'],
    collector: ['Collector', 'Unlock every character'],
    bulasici: ['Contagious', 'Catch 2 Runners in one round after you turn'],
  },
  rewardsTitle: 'You earned',
  roundLights: 'Round',
  questDone: 'Quest',
  dailyBonus: 'Daily bonus',
  newBadge: 'New badge',
  questsDone: (done, total) => `${done}/${total}`,

  errors: {
    version: 'Please update the app.',
    auth: 'Account not found.',
    'no-room': 'There’s no room with this code.',
    started: 'A round has started in this room. Try again when it ends.',
    full: 'The room is full.',
    'no-voice': 'The radio isn’t available right now.',
    few: 'You need at least 2 players, or bots, to start.',
    rate: 'Too many attempts. Try again in a moment.',
    name: 'Nicknames are 2–16 characters: letters, numbers, spaces, _ . -',
    'name-bad': 'That nickname can’t be used. Try another one.',
    blocked: 'You can’t join this room.',
    removed: 'The host removed you from the room.',
    friend: 'Couldn’t add that friend.',
    server: 'Server error.',
  },
};

/** Always the current language's texts: `t.play`, `t.startsIn(3)` and so on. */
export const t: Dict = new Proxy({} as Dict, { get: (_, key) => (lang === 'tr' ? tr : en)[key as keyof Dict] });

/** The message for an error code from the server, or the server's own text for codes we don't know. */
export const serverError = (code: string | undefined, fallback?: string) =>
  (code && t.errors[code]) || fallback || t.somethingWrong;
