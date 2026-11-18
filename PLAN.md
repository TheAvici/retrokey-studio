# PLAN

## Faz 0 — Hazırlık
- [x] Kurulu araçları kontrol et (Node 24, Python 3.14, Git var; .NET SDK yok → Electron seçildi)
- [x] Bağlı klavyeyi salt-okunur tanı (VID 320F, PID 5055 "SUBOR X68", PID 5088 alıcı)
- [x] İnternet araştırması → docs/ARASTIRMA.md
- [x] Alt ajanlar, CLAUDE.md, PLAN.md, git

## Faz 1 — Çalışan basit sürüm
- [x] package.json, Electron kurulumu
- [x] Cihaz katmanı: deviceApi, mockDevice, layout, keycodes
- [x] Ana süreç + preload (güvenli IPC)
- [x] Arayüz kabuğu: kenar menü, üst durum çubuğu, retro tema, klavye modeli
- [x] Birim testleri (mock cihaz, düzen)
- [x] İlk .exe derlemesi

## Faz 2 — Özellikler (mock üzerinde)
- [x] Aydınlatma: efekt, hız, parlaklık, renk, yön, canlı önizleme
- [x] Tuş tuş renk boyama (fırça, seçim, kova, damlalık, geri al)
- [x] Ekran: resim/GIF yükleme, otomatik boyutlandırma, önizleme, saat/tarih modları
- [x] Tuş atama: Temel + Fn katmanı, tuş/medya/makro/devre dışı eylemleri
- [x] Makrolar: kaydet, düzenle, gecikme, tekrar modu, metinden makro, önizleme
- [x] Profiller: kaydet, yükle, yeniden adlandır, sil, çoğalt, dışa/içe aktar
- [x] Ayarlar: polling rate, uyku süresi, debounce, Win kilidi, NKRO, tema
- [x] Cihaz sayfası: gerçek cihazı salt-okunur keşif, HID yetenek okuma, komut günlüğü
- [x] Protokol araştırması → docs/PROTOKOL.md + paket üreticisi (gönderilmez)

## Faz 3 — Kalite
- [x] Kod incelemesi ve düzeltmeler
- [x] Final .exe derlemesi (kurulum + taşınabilir), paketli sürüm doğrulandı
- [x] SABAH.md
- [x] Koyu tema ve görsel cila
- [x] Profil değişiminde yarım kalan makro kaydı / resim yüklemesinin yanlış profile yazılmasını önle

## Sonra (onay gerektirir)
- [ ] Gerçek klavyeden salt-okuma komutları (docs/PROTOKOL.md test planı, adım adım onayla)
  - [x] Adım 1: `05` oku 1 bayt @0 → başarılı, aktif profil 0 (2026-11-18)
  - [x] Adım 2: 64 baytlık ayar bloğunu oku (`05` × 2 parça) → başarılı, yedek docs/yedekler/
  - [ ] Adım 3: `03` cihaz bilgisi oku
- [x] Gerçek cihaz sürücüsü: okunan ayarları arayüzde gösterme + profile aktarma (Cihaz → "Klavyeden oku")
  - [x] Mod, çok renk, parlaklık kullanıcı tarafından klavyede doğrulandı
  - [x] Hız, renk, Win kilidi kullanıcı tarafından doğrulandı (renk: VGN HUB'da ayarlanan #5E01D2)
  - [x] 2.4G alıcı üzerinden okuma (alıcıda da MI_01 Col04 0xFF1C/0x92 var)
  - [x] Tüm bayt haritası VGN HUB web sürücüsünün kodundan çıkarıldı (PROTOKOL §11): ışık kapalı, uyku, NKRO, WASD, Mac, yan ışık
  - [ ] Yön ve yoklama hızı: kullanıcı klavyede değiştirip tekrar okuyarak doğrulasın
  - [ ] Sağ üstteki 2×2 tuş grubunun gerçek işlevleri (` / PgUp / Del / PgDn varsayıldı)
- [ ] Yazma: önce renk, sonra tuş atama, makro (her biri ayrı onay)
- [ ] Ekran protokolü (resmi sürücü trafiği yakalanmadan çözülemez)

## Faz 4 — Kullanıcı istekleri (2026-11-18)
- [x] Tuş düzeni ürün fotoğrafına göre düzeltildi: 15u ana blok + sağ üstte 2×2 grup, Enter yanı rozet, ayrık oklar
- [x] Renk düzeni temaları: "Salon" (fotoğraftaki mor/nane/pembe) ve varyasyonu "Gece Salonu"; Krem/Koyu duruyor
- [x] Klavye modeli renkleri temaya bağlandı (tuş tonları: pembe, sarı Enter, mavi sağ grup)
- [x] Sistem tepsisi: kapatınca tepside çalış, ikinci açılışta pencereyi geri getir, isteğe bağlı Windows açılışında başlat
- [x] Işık sayfasına "Klavyeden al" (okuma), durum yazısı sahte cihazda "Sahte cihaza uygulandı"
- [x] VGN HUB (Chrome) incelendi: X68 mod numaraları (özel 0x13, kapalı 0x14), pil komutu 0x1A, ekran bölümü yok
- [x] Pil seviyesi okuma (`1A`, onaylı): %100 okundu; Cihaz → Klavyeden oku tablosunda
- [x] Ekran: 160×96, RGB565 büyük uçlu, 8 kare (açık kaynak X68 projesi); önizleme buna göre. Yükleme YAPILMADI (flaş silme içeriyor, stokta doğrulanmamış)

## Faz 5 — Klavyesiz geliştirme (2026-11-18, kullanıcı okulda)
- [x] 1. Efekt listesi X68'in kendi 20 moduna göre yeniden kuruldu (mod numaraları ve her modun hız/renk/renkli mod/yön desteği VGN HUB ile aynı); her mod için yeni önizleme
  - [x] "Renkli mod" anahtarı, yön Normal/Ters, parlaklık 5 kademe (%25 adım)
  - [x] Eski profillerin efektleri en yakın X68 moduna otomatik çevriliyor (ör. Gökkuşağı Dalgası → Akış + renkli)
- [x] Klavye modeli ürün fotoğraflarına göre: sağ üst Insert/PgUp/Delete/PgDn, ekran Enter'ın sağında, yüksek 3B tuş başlıkları
- [x] Krem tema beyaz X68 renk düzeninde (beyaz harf, bej yan tuş, yeşil Enter, pembe Esc/oklar); Salon mor X68
- [x] Fn katmanı kullanıcının bildiği davranışa göre: Fn+sayılar F1–F12, Fn+Win Win kilidi, Fn+sağdaki 4 tuş ışık ayarları (hangi tuşun ne yaptığı tahmin)
- [x] 2. Yazmaya hazırlık (kilit kapalı): Cihaz → "Klavyeye yazma planı" kartı; açık profil ya da bir yedek için hangi baytların değişeceğini ve gönderilecek paketleri gösterir (x68Write.js, saf, G/Ç yok). Gönder düğmesi kilitli
- [x] 3. Tuş atama verisini X68 biçimine çevirme (x68Keymap.js: 3 baytlık kodlar, 128 yuvalık tablo, 08/09 ve Fn 26/27 paket planı; Tuşlar sayfasında "X68 kodu")
  - [ ] Onay gerekir: tabloyu bir kez `08` ile okumak → 68 tuşun yuvası kendiliğinden bulunur
- [x] 4. Üst çubukta gerçek klavye: takılıysa mod + gerçek pil (çipe tıklayınca tek 1A okuma), 15 sn'de bir yalnızca USB listesi taraması, isteğe bağlı 5 dk'da bir pil okuma (Ayar, varsayılan kapalı)
- [x] 5. Bağımsız kod incelemesi (kod-inceleyici): klavyeye yazma yolu YOK (doğrulandı). Düzeltilenler: aynı anda iki okuma yarışı,
  yazma planında ayarsız uyku baytlarına dokunma, bayrakla kapalı ışıklarda kayıtlı modu koruma, pil uyarısının takılı kalması,
  yedek seçiminin listeyle kayması, yeniden takınca eski arabirim listesi, taşınabilir sürümde açılışta başlatma yolu,
  Windows kapanırken tepsiye saklanma, paketli sürümde --capture tek kopya istisnası, ayar dosyası doğrulama, yedek dosya boyut sınırı
- [x] 6. Sürüm 0.2.0; "Yenilikler" penceresi (yeni sürümde bir kez kendiliğinden, sonra sol alttaki sürüm numarası ya da Ayar → Hakkında); Hakkında'daki güvenli mod metni güncellendi
- [x] Tema adları resmi sürümlere göre: Retro (krem), Back in the Game (mor), ve Gece hâlleri
- [x] İkinci kılavuz (VGN): Fn+Boşluk renk, pil süresi, hızlı şarj uyarısı → ARASTIRMA.md
- [x] Klavye modeli fotoğraflarla birebir: tuş grupları arasında kasa rengi, küçük çerçeveli ekran, aşağı kaydırılmış ok tuşları, Back in the Game space şeritleri, sol yandaki mod anahtarı, Retro'da beyaz \ tuşu; ekran Durum modu gerçek ana ekrana benzer ve yeni profillerde varsayılan
- [x] Tuş görünümü: sağ 4 tuşta özgün simgeler (Back in the Game: küp, sayfa, çöp kutusu, not), daha derin 3B tuş başlıkları, sade space, yazı boyutları tuş genişliğine göre

## Faz 6 — 0.3.0 (2026-11-18)
- [x] 0.2.0 yedeği: git etiketi v0.2.0, surum-yedekleri/v0.2.0 (kaynak zip + iki .exe)
- [x] Tüm sayfalar en küçük pencerede (1180×760) kontrol edildi; --capture için --size seçeneği
- [x] Klavyeden okunan ayarlarla tek tıkla yeni profil
- [x] Makrolar → X68 makro bloğu (x68Macros.js, saf); Makrolar sayfasında bellek kullanımı ve desteklenmeyen adım uyarısı; tuşa atamada tekrar baytı
- [x] İlk açılışta hoş geldin penceresi; ışık önizlemesi ~30 kare/sn, pencere gizliyken çizim yok
- [x] Sürüm 0.3.0 ve Yenilikler
- [x] 0.4.0: arayüz yeniden düzenlendi (düz paneller, sade tipografi, LCD şeritler ve kaba gölgeler kaldırıldı, az açıklama); klavye modeli korundu
- [x] 08 tuş tablosu okundu (onaylı): X68 tuş türü 0x20, Fn A0 01 00; 68 tuşun yuvası bulundu (X68_FACTORY_TABLE)
- [x] Fn testleri gerçek klavyede (PROTOKOL §16)
- [x] İLK YAZMA TESTİ (onaylı, kablolu): okunan blok değiştirmeden geri yazıldı, geri okuma birebir aynı (PROTOKOL §18)
- [ ] Renk değiştirip geri alma testi (ayrı onay)
- [x] Renk değiştirme testi (sabit kırmızı, kullanıcı gördü) ve geri yükleme
- [x] 0.5.0: Uygulamada "Klavyeye yaz" (Işık sayfası + Cihaz sayfası), yalnızca kablolu, yedek + doğrulama; yedekten geri yükleme
- [x] 0.6.0: seçince klavyeye yaz (canlı, kablolu), üst çubukta Saati eşitle + bağlanınca otomatik, resmi mod adları
- [ ] Modların önizlemelerini klavyedeki gerçek görünümle eşleştir (kullanıcı modlara tıklayıp tarif edecek)
