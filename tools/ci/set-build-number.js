#!/usr/bin/env node
// CI'da depo kökünden çalıştırılır: app.json içindeki iOS buildNumber ve Android versionCode değerini ayarlar.
// `expo prebuild` bunları yerel projelere taşır.
//
//   node tools/ci/set-build-number.js 42                       → tam olarak 42
//   node tools/ci/set-build-number.js --after 41 --min 7       → max(41 + 1, 7) = 42
//
// --after: mağazadaki son build numarası (boş ya da sayı değilse yok sayılır)
// --min:   en az bu kadar olsun (Codemagic'in her derlemede artan $BUILD_NUMBER sayacı)
const fs = require('fs');
const path = require('path');

const toInt = (v) => {
  const n = Number.parseInt(String(v ?? '').trim(), 10);
  return Number.isInteger(n) && n >= 0 ? n : null;
};

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  return i === -1 ? undefined : args[i + 1];
};

let next;
if (args.includes('--after') || args.includes('--min')) {
  const after = toInt(flag('--after'));
  const min = toInt(flag('--min'));
  next = Math.max(after === null ? 1 : after + 1, min ?? 1);
} else {
  next = toInt(args[0]);
}

if (!next || next < 1) {
  console.error('Geçerli bir build numarası çıkmadı. Kullanım: set-build-number.js 42 | --after <n> --min <n>');
  process.exit(1);
}

const file = path.join(process.cwd(), 'app.json');
const app = JSON.parse(fs.readFileSync(file, 'utf8'));
app.expo.ios = { ...app.expo.ios, buildNumber: String(next) };
app.expo.android = { ...app.expo.android, versionCode: next };
fs.writeFileSync(file, JSON.stringify(app, null, 2) + '\n');
console.log(`Build numarası ${next} (sürüm ${app.expo.version})`);
