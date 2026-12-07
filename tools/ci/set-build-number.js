#!/usr/bin/env node
// CI'da kullanılır: app.json içindeki iOS buildNumber ve Android versionCode değerini verilen sayıya ayarlar.
// `expo prebuild` bunları yerel projelere taşır. Kullanım: node tools/ci/set-build-number.js 42
const fs = require('fs');
const path = require('path');

const n = Number.parseInt(process.argv[2], 10);
if (!Number.isInteger(n) || n < 1) {
  console.error('Geçerli bir build numarası ver, örnek: node tools/ci/set-build-number.js 42');
  process.exit(1);
}

const file = path.join(__dirname, '..', '..', 'app.json');
const app = JSON.parse(fs.readFileSync(file, 'utf8'));
app.expo.ios = { ...app.expo.ios, buildNumber: String(n) };
app.expo.android = { ...app.expo.android, versionCode: n };
fs.writeFileSync(file, JSON.stringify(app, null, 2) + '\n');
console.log(`Build numarası ${n} (sürüm ${app.expo.version})`);
