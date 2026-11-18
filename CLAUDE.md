# RetroKey Studio — VGN X68 yapılandırma uygulaması

VGN X68 klavyesi (Windows'ta "SUBOR X68", USB VID `0x320F`, kablolu PID `0x5055`,
2.4G alıcı PID `0x5088`) için resmi olmayan, retro temalı Windows masaüstü uygulaması.
Electron ile yazılır, electron-builder ile `.exe` (kurulum + taşınabilir) üretilir.

## KESİN GÜVENLİK KURALLARI
1. Klavyeye **ASLA** firmware yükleme / firmware güncelleme / bootloader komutu gönderme.
2. **İzinli G/Ç (kullanıcı onayları 2026-11-18/19):**
   - Okuma: cihaz listeleme, HID tanımlayıcısı, `05` ayar bloğu, `1A` pil, `08` temel tuş tablosu
     (`src/device/x68Reader.js` izin listesi).
   - Yazma: **yalnızca 64 baytlık ayar bloğu** (`01` → `06` × 2 → `02`), **yalnızca kablolu bağlantıda**,
     önce iki okuma + yedek, sonra geri okuma doğrulaması (`src/device/x68Writer.js` izin listesi).
     Kullanıcı 2026-11-19'da "her şeye onay, en riskliler için sor" dedi: ayar bloğu yazmaları onaysız yapılabilir.
   - **Her seferinde AYRICA SOR (riskli):** tuş tablosu yazma (`09`/`27`), makro belleği (`15`),
     tuş tuş renk tablosu (`0B`), ekran/flash (`21`), fabrika ayarı (`0D`), 2.4G üzerinden herhangi bir yazma,
     izin listesinde olmayan her yeni komut.
   - Gerçek cihaz sürücüsünün (`realDevice.js`) `apply*` yöntemleri `WriteBlockedError` fırlatmaya devam eder;
     yazma yalnızca `x68Writer.js` üzerinden ve kullanıcı tıklamasıyla yapılır.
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
  x68Reader.js   Okuma G/Ç'si: 05 ayar bloğu, 1A pil, 08 tuş tablosu (izin listeli, ortak kilit)
  x68Writer.js   Yazma G/Ç'si: YALNIZCA ayar bloğu (01/06/02), kablolu, yedek + geri okuma doğrulaması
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
- `npm run dist` — `dist/v<sürüm>/` altına kurulum ve taşınabilir `.exe` üret (her sürüm kendi klasöründe;
  sürüm numarası `package.json` ve `src/shared/changelog.js`'te birlikte artırılır, git'e `v<sürüm>` etiketi konur)

## Çalışma düzeni
- Plan `PLAN.md`'de; biten adımlar `[x]`. Her adımdan sonra `npm test` + commit.
- Renderer yalnızca `window.vgn` üzerinden konuşur; `nodeIntegration: false`,
  `contextIsolation: true`, `sandbox: true`.
- Arayüz metinleri Türkçe. Kod tanımlayıcıları İngilizce.
- Alt ajanlar `.claude/agents/` içinde: arastirmaci, arayuz-tasarimci, gelistirici,
  cihaz-protokol, testci, kod-inceleyici.
