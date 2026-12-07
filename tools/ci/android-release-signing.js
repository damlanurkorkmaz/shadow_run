#!/usr/bin/env node
// CI'da `expo prebuild` sonrası çalışır. Üretilen android/app/build.gradle varsayılan olarak
// release derlemesini debug anahtarıyla imzalar; bu betik Codemagic'in yüklediği keystore'u
// (CM_KEYSTORE_PATH, CM_KEYSTORE_PASSWORD, CM_KEY_ALIAS, CM_KEY_PASSWORD) kullanan bir
// release imzası ekler.
const fs = require('fs');
const path = require('path');

const required = ['CM_KEYSTORE_PATH', 'CM_KEYSTORE_PASSWORD', 'CM_KEY_ALIAS', 'CM_KEY_PASSWORD'];
const missing = required.filter((k) => !process.env[k]);
if (missing.length) {
  console.error(`Eksik ortam değişkenleri: ${missing.join(', ')}. Codemagic'te android_signing ayarlı mı?`);
  process.exit(1);
}

const file = path.join(__dirname, '..', '..', 'android', 'app', 'build.gradle');
let gradle = fs.readFileSync(file, 'utf8');

if (!gradle.includes('signingConfigs.release')) {
  const releaseConfig = `
        release {
            storeFile file(System.getenv("CM_KEYSTORE_PATH"))
            storePassword System.getenv("CM_KEYSTORE_PASSWORD")
            keyAlias System.getenv("CM_KEY_ALIAS")
            keyPassword System.getenv("CM_KEY_PASSWORD")
        }`;
  const withConfig = gradle.replace(/signingConfigs\s*\{/, (m) => m + releaseConfig);
  const releaseBlock = /(release\s*\{[^}]*?)signingConfig signingConfigs\.debug/;
  if (withConfig === gradle || !releaseBlock.test(withConfig)) {
    console.error('build.gradle beklenen biçimde değil, imza ayarı eklenemedi.');
    process.exit(1);
  }
  gradle = withConfig.replace(releaseBlock, '$1signingConfig signingConfigs.release');
  fs.writeFileSync(file, gradle);
}
console.log('Android release imzası ayarlandı.');
