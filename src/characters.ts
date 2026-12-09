import type { Side } from './game/types';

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
    name: 'Fener Tüyü',
    side: 'kacak',
    blurb: 'Pirinç fenerini hiç bırakmayan tüy yumağı.',
    sprites: {
      idle: require('../assets/karakter/fener/idle.png'),
      move: require('../assets/karakter/fener/kos.png'),
      scared: require('../assets/karakter/fener/korku.png'),
    },
  },
  {
    id: 'mumkedi',
    name: 'Mum Kedi',
    side: 'kacak',
    blurb: 'Başındaki mum söndü mü, bir daha yanmaz sanır.',
    sprites: {
      idle: require('../assets/karakter/mumkedi/idle.png'),
      move: require('../assets/karakter/mumkedi/kos.png'),
      scared: require('../assets/karakter/mumkedi/korku.png'),
    },
  },
  {
    id: 'bocu',
    name: 'Böcü',
    side: 'kacak',
    blurb: 'Kuyruğu parlar, kanatları vızıldar, durmayı bilmez.',
    sprites: {
      idle: require('../assets/karakter/bocu/idle.png'),
      move: require('../assets/karakter/bocu/kos.png'),
      scared: require('../assets/karakter/bocu/korku.png'),
    },
  },
  {
    id: 'kurbaga',
    name: 'Kavanoz Kurbağa',
    side: 'kacak',
    blurb: 'Kavanozundaki ateşböcekleri onun en iyi arkadaşı.',
    sprites: {
      idle: require('../assets/karakter/kurbaga/idle.png'),
      move: require('../assets/karakter/kurbaga/kos.png'),
      scared: require('../assets/karakter/kurbaga/korku.png'),
    },
  },
  {
    id: 'baykus',
    name: 'Gözlük Baykuş',
    side: 'kacak',
    blurb: 'Kitabının sayfaları parlar; okumadan uyuyamaz.',
    sprites: {
      idle: require('../assets/karakter/baykus/idle.png'),
      move: require('../assets/karakter/baykus/kos.png'),
      scared: require('../assets/karakter/baykus/korku.png'),
    },
  },
  {
    id: 'mantar',
    name: 'Işıl Mantar',
    side: 'kacak',
    blurb: 'Şapkasındaki benekler karanlıkta yol gösterir.',
    sprites: {
      idle: require('../assets/karakter/mantar/idle.png'),
      move: require('../assets/karakter/mantar/kos.png'),
      scared: require('../assets/karakter/mantar/korku.png'),
    },
  },
  {
    id: 'kivilcim',
    name: 'Kıvılcım',
    side: 'kacak',
    blurb: 'Kuyruğundaki alev küçük ama cesareti kocaman.',
    sprites: {
      idle: require('../assets/karakter/kivilcim/idle.png'),
      move: require('../assets/karakter/kivilcim/kos.png'),
      scared: require('../assets/karakter/kivilcim/korku.png'),
    },
  },
  {
    id: 'murekkep',
    name: 'Mürekkep',
    side: 'golge',
    blurb: 'Dumandan bir gölge. Işıktan kaçar, kahkahası kalır.',
    sprites: {
      idle: require('../assets/karakter/murekkep/idle.png'),
      move: require('../assets/karakter/murekkep/atil.png'),
    },
  },
  {
    id: 'perde',
    name: 'Perde Hayaleti',
    side: 'golge',
    blurb: 'Pencere perdesinden süzülür, kıvrımlarında saklanır.',
    sprites: {
      idle: require('../assets/karakter/perde/idle.png'),
      move: require('../assets/karakter/perde/atil.png'),
    },
  },
  {
    id: 'dolap',
    name: 'Dolap Canavarı',
    side: 'golge',
    blurb: 'Kocaman, tüylü ve kahkahası dolabın dibinden gelir.',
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
