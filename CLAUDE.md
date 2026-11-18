# RetroKey Studio — VGN X68 yapılandırma uygulaması

VGN X68 klavyesi (Windows'ta "SUBOR X68", USB VID `0x320F`, kablolu PID `0x5055`,
2.4G alıcı PID `0x5088`) için resmi olmayan, retro temalı Windows masaüstü uygulaması.
Electron ile yazılır, electron-builder ile `.exe` (kurulum + taşınabilir) üretilir.

## KESİN GÜVENLİK KURALLARI
1. Klavyeye **ASLA** firmware yükleme, flash, yazma komutu, output report veya
   feature report (set) gönderme. Gerçek cihazla yalnızca **okuma**: cihaz listeleme,
   HID tanımlayıcısı (report descriptor) okuma ve — kullanıcı 2026-11-18'de onayladı —
   `src/device/x68Reader.js` içindeki izin listesinden geçen `05` ayar bloğu okuma paketleri
   ve `1A` pil sorgusu (kullanıcı onayı 2026-11-18) ve `08` temel katman tuş tablosu okuma
   (kullanıcı onayı 2026-11-19).
   Başka bir komut (03/07/1B/26 okumaları dahil) ve HER yazma komutu (01/02/06/09/15/27...) ayrı onay ister.
2. Gerçek cihaz sürücüsündeki (`src/device/realDevice.js`) tüm yazma yöntemleri
   `WriteBlockedError` fırlatır. Bu kilit kullanıcının açık onayı olmadan kaldırılmaz.
3. Yazma gerektiren her özellik **mock (sahte) cihaz** ile geliştirilir; denenmesi
   gereken şeyler `SABAH.md` içinde "denemek için onayın lazım" başlığına yazılır.
4. Yönetici izni isteyen veya sistem ayarı değiştiren hiçbir şey yapılmaz.
5. Bir araç kurulumu takılırsa beklenmez; `SABAH.md`'ye not düşülür, başka işe geçilir.
6. Başka markaların logo, ikon veya görselleri kullanılmaz; her şey özgündür.

## Proje yapısı
```
src/main/        Electron ana süreç (pencere, IPC, dosya diyalogları, profil deposu)
  main.js        Pencere + IPC kayıtları
  preload.cjs    contextBridge ile window.vgn API'si (renderer'ın tek kapısı)
  profileStore.js Profilleri userData/profiles altında JSON olarak saklar
  tray.js        Sistem tepsisi simgesi (kapatınca tepside çalışma)
src/device/      CİHAZ KATMANI (arayüzden bağımsız, node:test ile test edilir)
  deviceApi.js   Ortak arayüz + doğrulama + WriteBlockedError
  mockDevice.js  Sahte cihaz: tüm özellikler bellekte çalışır
  realDevice.js  Gerçek cihaz: SALT-OKUNUR keşif (node-hid), yazma kilitli
  x68Reader.js   Onaylı tek G/Ç: 64 baytlık ayar bloğunu 05 ile okur (izin listeli)
  protocol/      evision.js paket kurucu (gönderilmez), x68Params.js blok çözümleyici,
                 x68Write.js ayar bloğu yazma PLANI, x68Keymap.js tuş tablosu çevirici,
                 x68Macros.js makro bloğu çevirici (hepsi saf, G/Ç yok)
  deviceManager.js Hangi cihazın kullanılacağını seçer
  layout.js      X68 tuş düzeni (konum/genişlik/etiket)
  keycodes.js    Tuş kodları ve eylem tanımları
  effects.js     Işık efektleri listesi + önizleme hesaplayıcısı
  display.js     Ekran çözünürlüğü, RGB565 dönüştürme, kare sınırları
  profile.js     Profil şeması, doğrulama, içe/dışa aktarma
  hidDescriptor.js HID report descriptor çözümleyici (salt okuma)
src/renderer/    Arayüz (saf HTML/CSS/ES modülleri, derleme adımı yok)
  index.html, styles/*.css, app.js, components/*, pages/*
  lib/theme.js   Tema listesi (Retro, Retro Gece, Back in the Game, Back in the Game Gece); renkler styles/theme.css
test/            node:test birim testleri (npm test)
docs/            ARASTIRMA.md, PROTOKOL.md
build/           Uygulama ikonu
```

## Komutlar
- `npm start` — uygulamayı geliştirme modunda aç
- `npm test` — birim testleri
- `npm run dist` — `dist/` altına kurulum ve taşınabilir `.exe` üret

## Çalışma düzeni
- Plan `PLAN.md`'de; biten adımlar `[x]`. Her adımdan sonra `npm test` + commit.
- Renderer yalnızca `window.vgn` üzerinden konuşur; `nodeIntegration: false`,
  `contextIsolation: true`, `sandbox: true`.
- Arayüz metinleri Türkçe. Kod tanımlayıcıları İngilizce.
- Alt ajanlar `.claude/agents/` içinde: arastirmaci, arayuz-tasarimci, gelistirici,
  cihaz-protokol, testci, kod-inceleyici.
