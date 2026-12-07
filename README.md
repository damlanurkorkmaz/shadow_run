# Gölge Kovalamaca

Karanlık bir köşkte geçen, telefonda oynanan bir kaçma kovalama oyunu. Her turda kura çekilir: biri **Gölge**, gerisi **Kaçak** olur.

- **Kaçaklar** 3 dakikada takım olarak 12 ışık küresi toplar. Fener Gölge'yi görünür yapar ve yavaşlatır, ama pil harcar ve ışığı Gölge de görür. Uzun süre kıpırdamadan duran Kaçak'ın nefesi duyulur.
- **Gölge** görünmezdir, yalnızca ayak izleri belli olur. Dokunduğu Kaçak küçük bir gölgeye dönüşür ve artık Gölge'ye yardım eder. Bir kez **Karartma** yapabilir (bütün fenerler 5 saniye söner), ayrıca kısa süreli **Atıl** hamlesi var.

Bu sürüm tek kişiliktir: diğer üç oyuncuyu yapay zekâ oynar. Online mod sonraki adım.

İlk açılışta 5 adımlık bir eğitim oynatılır (hareket, fener, Gölge'yi ışıkla yavaşlatma, saklanma, ışık toplama). Menüdeki "Nasıl oynanır" bölümünden tekrar açılabilir. Sesler (kalp atışı, Gölge'nin adımları, fener, ışık, yakalanma, karartma, ortam sesi) menüden kapatılabilir ve telefonun sessiz anahtarına uyar.

## Çalıştırma

```bash
npm install
npx expo start
```

Skia ve Reanimated yerel kod içerdiği için en sağlıklı deneme bir geliştirme derlemesiyle olur:

```bash
npx expo run:ios          # Mac + Xcode
# ya da
npx eas-cli@latest build --profile development --platform ios
```

Kontroller:

```bash
npm run typecheck   # tsc --noEmit
npx expo lint
npm test            # oyun motoru testleri (botlarla tam turlar oynatır)
```

## Codemagic

`codemagic.yaml` iki iş akışı içeriyor. İkisi de `v` ile başlayan bir etiket push'landığında (`git tag v1.0.0 && git push --tags`) ya da Codemagic'ten elle başlatıldığında çalışır:

- **ios-testflight:** `expo prebuild` → `pod install` → imzalı IPA → TestFlight
- **android-play-test:** `expo prebuild` → release imzası → AAB → Google Play iç test kanalı (taslak)

Build numarası her derlemede otomatik artar: mağazadaki son numaranın bir fazlası ile Codemagic sayacından (`$BUILD_NUMBER`) hangisi büyükse o kullanılır (`tools/ci/set-build-number.js`). Mağazaya ulaşılamasa bile numara geri gitmez. Sürüm adı `app.json` içindeki `version` alanından gelir.

İlk kurulumda Codemagic arayüzünde:

1. **Team settings → Integrations → Developer Portal:** App Store Connect API anahtarı `GunNotuASC` adıyla ekli. Uygulamanın Apple ID'si (`6843945468`) ve paket kimliği (`com.damlanurkorkmaz.shadowrun`) `codemagic.yaml` içinde.
2. **Code signing identities → iOS certificates:** Apple Distribution sertifikası yüklü olmalı. Provisioning profili derleme sırasında entegrasyon üzerinden otomatik alınır.
3. **Code signing identities → Android keystores:** yükleme anahtarını `shadowrun_upload` adıyla yükle. Keystore Codemagic'ten geri indirilemez, bir kopyasını sakla.
4. **Environment variables:** `google_play` grubuna Google Play servis hesabı JSON'unu `GCLOUD_SERVICE_ACCOUNT_CREDENTIALS` adıyla, gizli olarak ekle.
5. Google Play'e ilk AAB'yi Play Console'dan elle yükle. API, hiç sürümü olmayan bir uygulamaya yükleme yapamaz.

## Yapı

```
src/app/            Expo Router ekranları
  index.tsx         ana menü
  karakterler.tsx   karakter seçimi (Kaçak ve Gölge için ayrı)
  kura.tsx          rol kurası ve geri sayım
  oyun.tsx          bir tur: maçı kurar, bitince sonucu kaydeder
  egitim.tsx        ilk açılış eğitimi
  sonuc.tsx         tur sonu tablosu
src/game/           React'ten bağımsız oyun mantığı
  engine.ts         tur durumu ve step(): hareket, fener, yakalama, ışıklar, kazanan
  ai.ts             Kaçak, Gölge ve küçük gölge botları
  map.ts            "Eski köşk" haritası: duvarlar, eşyalar, çarpışma kutuları
  tuning.ts         hız, menzil, süre gibi bütün denge sayıları
  GameCanvas.tsx    Skia ile çizim: zemin, eşyalar, karanlık katmanı ve ışık delikleri
  GameView.tsx      oyun döngüsü, dokunmatik joystick, HUD, titreşim ve sesler
src/characters.ts   karakter listesi ve görselleri
src/store.ts        seçili karakterler, toplam ışık, ses ve eğitim tercihi, son tur (AsyncStorage)
src/sound.ts        ses çalma (expo-audio)
assets/             işlenmiş oyun görselleri
tools/process_assets.py  Higgsfield çıktılarını kırpıp küçülten betik
tools/make_icons.py      tek kare görselden iOS ve Android ikonlarını üretir
tools/make_sounds.py     bütün ses efektlerini kodla üretir (assets/ses)
```

### Yeni karakter eklemek

1. Şeffaf arka planlı, sağa bakan pozları üret (Kaçak: ayakta, koşarken, korkmuş. Gölge: süzülürken, atılırken).
2. `tools/process_assets.py` içindeki `CHAR` listesine ekleyip betiği çalıştır:
   `python3 tools/process_assets.py <ham-görsel-klasörü> assets`
3. `src/characters.ts` içine bir kayıt ekle.

### Denge

Bütün sayılar `src/game/tuning.ts` içinde. `npm test` 12 tam bot turu oynatıp kimin kaç kez kazandığını yazar. Şu anki ayarlarla sonuç yaklaşık 5 Kaçak / 7 Gölge.

## Sıradaki işler

- Online mod (oda kur, kodla katıl): Colyseus gibi oda tabanlı bir sunucu
- Müzik
- Game Center skor tablosu ve başarımlar
