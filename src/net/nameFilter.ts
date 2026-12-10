/*
 * Keeps slurs and swear words out of nicknames (Turkish and English). Shared by the app (instant
 * feedback) and the server (the check that counts). It is a short list on purpose: names are
 * public in rooms, and anything it misses can be reported from the player's card.
 */

/** Lowercase, Turkish letters folded, common digit/symbol swaps undone. */
const fold = (s: string) =>
  s
    .toLocaleLowerCase('tr')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ı/g, 'i')
    .replace(/[0@4$5317]/g, (c) => ({ '0': 'o', '@': 'a', '4': 'a', $: 's', '5': 's', '3': 'e', '1': 'i', '7': 't' })[c] ?? c)
    // repeated letters ("siiiktir") count once
    .replace(/([a-z])\1+/g, '$1');

/** Bad anywhere in the name, even with spaces or dots between the letters. */
const ANYWHERE = [
  'orospu',
  'orspu',
  'yarrak',
  'yarak',
  'amcik',
  'aminakoy',
  'siktir',
  'sikerim',
  'sikik',
  'sikis',
  'pezevenk',
  'kahpe',
  'gavat',
  'ibne',
  'kaltak',
  'serefsiz',
  'gotveren',
  'yavsak',
  'fuck',
  'shit',
  'bitch',
  'cunt',
  'niger',
  'fagot',
  'whore',
  'slut',
  'pusy',
  'ashole',
  'bastard',
  'penis',
  'vagina',
  'porn',
  'hitler',
  'nazi',
];

/** Bad only as a whole word (as a part of other words they are harmless, e.g. "kayarak"). */
const WORDS = new Set(['amk', 'aq', 'mk', 'sik', 'pic', 'oc', 'got', 'dick', 'cock', 'sex', 'seks', 'rape', 'fag', 'kys', 'niga']);

/** Words that contain a listed part but are fine. */
const FINE = ['kayarak', 'ayarak', 'bayarak', 'sayarak', 'oyarak'];

export const isOffensive = (name: string) => {
  const folded = fold(name);
  const words = folded.split(/[^a-z]+/).filter(Boolean);
  if (words.some((w) => WORDS.has(w))) return true;
  const joined = words.filter((w) => !FINE.some((f) => w.endsWith(f))).join('');
  return ANYWHERE.some((bad) => joined.includes(bad));
};
