import type { Side } from './game/types';
import { L } from './i18n';

export type CharacterDef = {
  id: string;
  name: string;
  side: Side;
  blurb: string;
  sprites: { idle: number; move: number; scared?: number };
};

/* Sprites face right; the renderer mirrors them when walking left. */
export const CHARACTERS: CharacterDef[] = [
  {
    id: 'fener',
    get name() {
      return L('Fener Tüyü', 'Lantern Fluff');
    },
    side: 'kacak',
    get blurb() {
      return L('Pirinç fenerini hiç bırakmayan tüy yumağı.', 'A ball of fluff that never lets go of its brass lantern.');
    },
    sprites: {
      idle: require('../assets/karakter/fener/idle.png'),
      move: require('../assets/karakter/fener/kos.png'),
      scared: require('../assets/karakter/fener/korku.png'),
    },
  },
  {
    id: 'mumkedi',
    get name() {
      return L('Mum Kedi', 'Candle Cat');
    },
    side: 'kacak',
    get blurb() {
      return L('Başındaki mum söndü mü, bir daha yanmaz sanır.', 'Worries that if the candle on its head goes out, it will never light again.');
    },
    sprites: {
      idle: require('../assets/karakter/mumkedi/idle.png'),
      move: require('../assets/karakter/mumkedi/kos.png'),
      scared: require('../assets/karakter/mumkedi/korku.png'),
    },
  },
  {
    id: 'bocu',
    get name() {
      return L('Böcü', 'Buzz');
    },
    side: 'kacak',
    get blurb() {
      return L('Kuyruğu parlar, kanatları vızıldar, durmayı bilmez.', 'Glowing tail, buzzing wings, never stops moving.');
    },
    sprites: {
      idle: require('../assets/karakter/bocu/idle.png'),
      move: require('../assets/karakter/bocu/kos.png'),
      scared: require('../assets/karakter/bocu/korku.png'),
    },
  },
  {
    id: 'kurbaga',
    get name() {
      return L('Kavanoz Kurbağa', 'Jar Frog');
    },
    side: 'kacak',
    get blurb() {
      return L('Kavanozundaki ateşböcekleri onun en iyi arkadaşı.', 'The fireflies in its jar are its best friends.');
    },
    sprites: {
      idle: require('../assets/karakter/kurbaga/idle.png'),
      move: require('../assets/karakter/kurbaga/kos.png'),
      scared: require('../assets/karakter/kurbaga/korku.png'),
    },
  },
  {
    id: 'baykus',
    get name() {
      return L('Gözlük Baykuş', 'Specs Owl');
    },
    side: 'kacak',
    get blurb() {
      return L('Kitabının sayfaları parlar; okumadan uyuyamaz.', 'The pages of its book glow; it can’t sleep without reading.');
    },
    sprites: {
      idle: require('../assets/karakter/baykus/idle.png'),
      move: require('../assets/karakter/baykus/kos.png'),
      scared: require('../assets/karakter/baykus/korku.png'),
    },
  },
  {
    id: 'mantar',
    get name() {
      return L('Işıl Mantar', 'Glow Shroom');
    },
    side: 'kacak',
    get blurb() {
      return L('Şapkasındaki benekler karanlıkta yol gösterir.', 'The spots on its cap light the way in the dark.');
    },
    sprites: {
      idle: require('../assets/karakter/mantar/idle.png'),
      move: require('../assets/karakter/mantar/kos.png'),
      scared: require('../assets/karakter/mantar/korku.png'),
    },
  },
  {
    id: 'kivilcim',
    get name() {
      return L('Kıvılcım', 'Sparky');
    },
    side: 'kacak',
    get blurb() {
      return L('Kuyruğundaki alev küçük ama cesareti kocaman.', 'The flame on its tail is small, but its courage is huge.');
    },
    sprites: {
      idle: require('../assets/karakter/kivilcim/idle.png'),
      move: require('../assets/karakter/kivilcim/kos.png'),
      scared: require('../assets/karakter/kivilcim/korku.png'),
    },
  },
  {
    id: 'murekkep',
    get name() {
      return L('Mürekkep', 'Inky');
    },
    side: 'golge',
    get blurb() {
      return L('Dumandan bir gölge. Işıktan kaçar, kahkahası kalır.', 'A shadow made of smoke. It flees the light, but its laugh lingers.');
    },
    sprites: {
      idle: require('../assets/karakter/murekkep/idle.png'),
      move: require('../assets/karakter/murekkep/atil.png'),
    },
  },
  {
    id: 'perde',
    get name() {
      return L('Perde Hayaleti', 'Curtain Ghost');
    },
    side: 'golge',
    get blurb() {
      return L('Pencere perdesinden süzülür, kıvrımlarında saklanır.', 'Drifts out of the window curtain and hides in its folds.');
    },
    sprites: {
      idle: require('../assets/karakter/perde/idle.png'),
      move: require('../assets/karakter/perde/atil.png'),
    },
  },
  {
    id: 'dolap',
    get name() {
      return L('Dolap Canavarı', 'Closet Monster');
    },
    side: 'golge',
    get blurb() {
      return L('Kocaman, tüylü ve kahkahası dolabın dibinden gelir.', 'Huge and furry; its laugh comes from the back of the closet.');
    },
    sprites: {
      idle: require('../assets/karakter/dolap/idle.png'),
      move: require('../assets/karakter/dolap/atil.png'),
    },
  },
];

export const charById = (id: string) => CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];
export const charsOf = (side: Side) => CHARACTERS.filter((c) => c.side === side);

export const PROP_SPRITES = {
  koltuk: require('../assets/harita/koltuk.png'),
  kitaplik: require('../assets/harita/kitaplik.png'),
  masa: require('../assets/harita/masa.png'),
  kutu: require('../assets/harita/kutu.png'),
  lamba: require('../assets/harita/lamba.png'),
  bitki: require('../assets/harita/bitki.png'),
  cesme: require('../assets/harita/sera/cesme.png'),
  bank: require('../assets/harita/sera/bank.png'),
  palmiye: require('../assets/harita/sera/palmiye.png'),
  monstera: require('../assets/harita/sera/monstera.png'),
  raf: require('../assets/harita/sera/raf.png'),
  fener_direk: require('../assets/harita/sera/fener_direk.png'),
  el_arabasi: require('../assets/harita/sera/el_arabasi.png'),
  raf_uzun: require('../assets/harita/kutuphane/raf_uzun.png'),
  okuma_masasi: require('../assets/harita/kutuphane/okuma_masasi.png'),
  merdiven: require('../assets/harita/kutuphane/merdiven.png'),
  kure: require('../assets/harita/kutuphane/kure.png'),
  kitap_yigini: require('../assets/harita/kutuphane/kitap_yigini.png'),
  samdan: require('../assets/harita/kutuphane/samdan.png'),
} as const;

export const FX_SPRITES = {
  zemin: require('../assets/harita/zemin.png'),
  hali: require('../assets/harita/hali.png'),
  zemin_sera: require('../assets/harita/sera/zemin_sera.png'),
  yosun: require('../assets/harita/sera/yosun.png'),
  zemin_kutuphane: require('../assets/harita/kutuphane/zemin_kutuphane.png'),
  hali_kutuphane: require('../assets/harita/kutuphane/hali_kutuphane.png'),
  isik: require('../assets/efekt/isik.png'),
  iz: require('../assets/efekt/iz.png'),
  kucuk: require('../assets/efekt/kucuk_golge.png'),
} as const;
