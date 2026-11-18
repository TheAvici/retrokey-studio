## Sürüm klasörleri
Her sürüm ayrı klasörde: `dist/v0.1.0` … `dist/v0.5.0`. Her birinde kurulum `.exe`, taşınabilir `.exe` ve o sürümün
kaynak kodu (zip) var. Git'te de her sürümün etiketi var (`git checkout v0.4.0` gibi). Yeni derlemeler kendiliğinden
`dist/v<sürüm>` klasörüne gider. (Ayrıca `surum-yedekleri/v0.2.0` eski yedek olarak duruyor.)

## 19.11.2026 — klavyeye yazma açıldı (0.5.0)
- Senin onayınla ayar bloğu yazmaları serbest; riskli olanlar (tuş tablosu, makro, tuş tuş renk, ekran, fabrika ayarı)
  için yine sorulacak. Firmware hiçbir zaman.
- **Işık → "Klavyeye yaz"**: seçtiğin efekt/renk/parlaklık/hız/yön klavyeye yazılır. **Cihaz → "Klavyeye yaz"**: açık
  profilin ışık ve klavye ayarları ya da bir yedek yazılır. Yalnızca kablo bağlıyken; her seferinde önce yedek, sonra doğrulama.
- Denendi: sabit kırmızı (gördün), Nefes + yeşil, yedekten geri yükleme. Klavye şu an testlerden önceki hâlinde.

## 19.11.2026 — gerçek klavye testleri
- **Fn testleri:** Fn+↑/↓ parlaklık, Fn+←/→ hız, Fn+Insert sonraki mod, Fn+Boşluk renk (gökkuşağı dahil) — ayar baytları
  okumayla doğrulandı. Fn+Delete ışıkları kapatır, Fn+Win Win'i kilitler (ikisi de ayar bloğunda iz bırakmıyor),
  Fn+PgUp/PgDn ekran görüntülerini değiştirir, Fn+\ bir şey yapmaz. Uygulamanın Fn katmanı buna göre düzeltildi.
- **Tuş tablosu okundu (`08`, onayınla, yalnızca okuma):** 68 tuşun klavyedeki yeri bulundu. X68 tuş kodlarında
  diğer VGN modellerinden farklı bir tür baytı (`0x20`) kullanıyor; çevirici düzeltildi.
- **İlk yazma testi başarılı (onayınla, kablolu):** okunan ayar bloğu hiç değiştirilmeden geri yazıldı; klavye 4 paketi de
  onayladı, geri okunan blok birebir aynı. Uygulamanın klavyeye yazma yolu doğru çalışıyor.
  Not: 2.4G üzerinden yazma yapılmamalı (alıcı bloğun bir kısmını eksik veriyor).
- **Sıradaki (açık onay gerekir):** yalnızca rengi değiştirip eski rengi geri yazmak.

# Günaydın! Gece neler oldu?

## 0.3.0 (18.11.2026)
- **Yedek:** 0.2.0 `surum-yedekleri/v0.2.0/` klasöründe (kurulum + taşınabilir .exe + kaynak zip); git'te `v0.2.0` etiketi.
- Klavye görünümü fotoğraflara birebir (simgeli sağ 4 tuş, şeritli space, derin tuşlar, düzgün yazı boyutları).
- Cihaz → Klavyeden oku → **Yeni profil olarak kaydet**.
- Makrolar sayfasında **X68 makro belleği** kullanımı; klavyede karşılığı olmayan adımlar (medya tuşları) için uyarı.
- İlk açılışta hoş geldin penceresi; pencere gizliyken önizleme durur (daha az işlemci).

## En son (18.11.2026, sen okuldayken)
- **Sürüm 0.2.0** ve uygulama içinde **"Yenilikler"** penceresi (yeni sürüm ilk açılınca bir kez çıkar; sol alttaki
  sürüm numarasına ya da Ayar → Hakkında → Yenilikler'e tıklayarak tekrar açılır).
- Klavyesiz yapılabilecek 6 maddenin hepsi bitti. Evde: `npm run dist` ile yeni `.exe` (0.2.0) derlenir.
- **Bağımsız kod incelemesi yapıldı:** klavyeye yazma yapılabilecek **hiçbir yol yok** (her paket okuma kilidinden geçiyor).
  Bulunan 9 küçük/orta sorun düzeltildi (ör. iki okuma aynı anda başlayamıyor; yazma planı klavyede ayarlanmamış uyku
  süresine dokunmuyor; Windows kapanırken uygulama tepside takılı kalmıyor).
- **Üst çubuk artık gerçek klavyeyi gösteriyor:** klavye (ya da alıcı) takılıysa "gerçek klavye · Kablolu/2.4 GHz" yazar;
  çipe tıklayınca pil bir kez okunur (tek okuma komutu) ve yüzde görünür. Takılı değilse "sahte cihaz · klavye bağlı değil".
  Takıp çıkarma 15 saniyede bir yalnızca USB listesine bakılarak fark edilir (klavyeye bir şey gönderilmez).
  Ayar → "Pili kendiliğinden oku" açılırsa 5 dakikada bir pil okunur (varsayılan kapalı).
- **Tuş atama ↔ X68 kodları:** VGN HUB'ın kodundan klavyenin tuş tablosunun biçimi çıktı (tuş başına 3 bayt, 128 yuva;
  temel katman `08`/`09`, Fn katmanı `26`/`27`). Uygulama artık her tuş atamasını bu koda çevirebiliyor; Tuşlar sayfasında
  seçili tuşun **"X68 kodu"** görünüyor (ör. A = 10 00 04). Fare tuşları ve ışık kısayollarının kodu henüz bilinmiyor.
  **Onayın lazım:** tuş tablosunu bir kez okumak (`08`, yalnızca okuma). Böylece 68 tuşun klavyedeki yeri kendiliğinden bulunur.
- **Tema adları:** Retro (krem), Retro Gece, Back in the Game (mor), Back in the Game Gece.
- **Yazmaya hazırlık (kilitli):** Cihaz sayfasında "Klavyeye yazma planı" kartı var. Klavyeden okunan durumu (ya da bir
  yedeği) temel alıp, açık profil yazılsaydı **hangi ayarın neye değişeceğini** tablo hâlinde gösteriyor; "Bir yedeğe dön"
  seçeneği de var. Gönderilecek paketler görülebiliyor ama **"Klavyeye yaz" düğmesi kilitli**, hiçbir şey gönderilmiyor.
  İlk gerçek yazma testi (okunan bloğu hiç değiştirmeden geri yazmak) için onayın lazım.
- **Klavye modeli fotoğraflara göre düzeltildi:** sağ üstte Insert / PgUp / Delete / PgDn, ekran Enter'ın sağında,
  tuşlar artık yüksek (gerçek tuş başlığı gibi). Krem tema beyaz X68'in renklerinde, Salon tema mor X68'in.
- **Fn katmanı:** Fn+sayılar F1–F12, Fn+Win Win kilidi, Fn+sağdaki 4 tuş ışık ayarları.
  Dört tuştan hangisinin tam ne yaptığını bilmiyorum (şimdilik Insert = efekt, Delete = renk, PgUp/PgDn = parlaklık).
- Verdiğin kılavuz sayfasından (genel yazılmış, tam güvenilir değil): Fn+\ mod, Fn+↑/↓ parlaklık, Fn+←/→ hız,
  Fn+Delete renk. Bunlar da Fn katmanına eklendi. Ekran "Durum" modunda artık Caps ve Win kilidi göstergesi de var.
  **Evde denemen gereken:** Fn+\, Fn+oklar, Fn+Insert/PgUp/PgDn gerçekten ne yapıyor? Söylersen kesinleştiririm.
- `.exe` yeniden derlenmedi (istediğin gibi); denemek için proje klasöründe `npm start`.
- **Işık efektleri artık X68'in kendi 20 modu** (VGN HUB'daki sırayla: Sabit, Akış, Renkli Bulutlar, Zirve Dönüşü,
  Işık Yargısı, Nefes, Kar Adımı, Dalgacıklar, Dörtnala, Karanlık Dalga, Çiçekler, Meteor, Kanat, Nehir Akışı,
  Yağmur, Sol-Sağ, Birlik, Hız Tutkusu, Tuş Tuş (Özel), Kapalı). Her modda yalnızca klavyenin gerçekten desteklediği
  ayarlar görünüyor. Yeni "Renkli mod" anahtarı var; yön Normal/Ters; parlaklık 5 kademe.
- Önizlemeler yaklaşık: modların klavyede tam nasıl göründüğünü görmedim, isimlerinden ve VGN HUB'daki ayarlarından tahmin ettim.
  Klavyende bir mod önizlemeden çok farklı görünüyorsa söyle, düzeltirim.

## Son gece (18.11.2026) — kısaca
- **Yeni temalar:** Ayar → Tema: **Salon** (fotoğraftaki mor / nane / pembe) ve onun koyu varyasyonu **Gece Salonu**.
  Krem ve Koyu da duruyor. Ekrandaki klavye modeli de temaya göre renkleniyor (pembe Backspace/Shift/Fn, sarı Enter, mavi sağ grup).
- **Tuş düzeni** fotoğraftaki X68'e göre düzeltildi (sağ üstte 2×2 tuş grubu, Enter'ın yanında rozet alanı, ayrık ok tuşları).
- **Sistem tepsisi:** pencereyi kapatınca uygulama saatin yanındaki tepsiye iner, çalışmaya devam eder.
  Simgeye tıklayınca geri gelir; çıkmak için sağ tık → Çıkış. Ayar → "Windows açılınca tepside başlat" (varsayılan kapalı).
- **Okuma artık 2.4G alıcıyla da çalışıyor.** VGN HUB'da ayarladığın mor (#5E01D2) sabit renk doğru okundu.
  Renk, hız, mod, Win kilidi, parlaklık "DOĞRULANDI" olarak işaretlendi.
- **Işık sayfasında "Klavyeden al"** düğmesi: klavyedeki ışık ayarını tek tıkla profile alır (yalnızca okuma).
- **VGN HUB'a Chrome'dan baktım** (hiçbir ayar değiştirmeden). Sitenin kodundan klavyenin ayar bloğunun
  tam haritası çıktı: ışık açık/kapalı, uyku süresi, 6 tuş / tüm tuşlar, WASD↔oklar, Mac modu, yan ışık.
  Bunlar artık Cihaz → "Klavyeden oku" tablosunda **VGN HUB** etiketiyle görünüyor.
  X68'in ışık modu numaraları da çıktı (özel mod 0x13, kapalı 0x14).
- VGN HUB web sürümünde **ekran (resim/GIF) bölümü yok**; tuş çizimi de X68 için boş. Yani ekran
  protokolünü ve sağ üstteki 4 tuşu oradan öğrenemedim.
- **Pil seviyesi** artık okunuyor (onayınla, `0x1A` sorgusu): klavyen **%100** dedi. Cihaz → "Klavyeden oku" tablosunda görünüyor.
- **Ekran ve "virüslü" uygulama:** VGN'nin X68 için sunduğu tek dosya (`X68-V0113固件升级.exe`) bir ekran
  uygulaması değil, **firmware güncelleyici**. Virüs programı yakalıyor; **çalıştırma**, silebilirsin.
  Açık kaynak bir X68 projesi (`fatihacan1/vgn-x68-custom-firmware`) ekranı çözmüş: 160×96, RGB565, en çok 8 kare.
  Ama onlar resim yüklemeyi yalnızca **kendi özel firmware'lerinde** destekliyor; normal (stok) firmware'de
  denememişler ve yükleme komutu klavyenin flaş belleğinde bir bölgeyi siliyor. Bu yüzden ekran yüklemesini
  yapmadım (firmware/flaş yazma kuralın gereği yasak). Ayrıntı: `docs/PROTOKOL.md` §13.
- Klavyeye hiçbir şey **yazılmadı**; yalnızca onayladığın `05` okuma komutu kullanıldı.


## Kısaca
VGN X68 klavyen için **RetroKey Studio** adında retro temalı bir Windows uygulaması yaptım.
Gerçek bir `.exe` (kurulum dosyası + kurulumsuz taşınabilir sürüm). Tüm ekranlar çalışıyor.

**Önemli:** Güvenlik kuralın gereği uygulama şu an klavyene **hiçbir şey yazmıyor.**
Bütün ayarlar "sahte cihaz" (mock) üzerinde çalışıyor. Klavyeyi yalnızca **okuyarak** tanıyor
(bağlı mı, hangi modda, hangi HID kanalları var). Gerçek klavyeye ayar göndermek için senin onayın lazım (aşağıda).

## .exe nasıl çalıştırılır?
`dist` klasöründe iki dosya var:

| Dosya | Ne işe yarar |
|---|---|
| `dist\RetroKey-Studio-Kurulum-0.1.0.exe` | Kurulum. Çift tıkla, "İleri" de. Masaüstüne kısayol koyar. Yönetici izni istemez (yalnızca senin kullanıcına kurar). |
| `dist\RetroKey-Studio-Tasinabilir-0.1.0.exe` | Kurmadan direkt açılır. İlk açılış birkaç saniye sürebilir. |

- İmzasız olduğu için Windows "Bilinmeyen yayımcı / SmartScreen" uyarısı verebilir:
  **"Ek bilgi" → "Yine de çalıştır"** de.
- Kaynaktan çalıştırmak istersen: proje klasöründe `npm start`.
- Testler: `npm test` (44 test, hepsi geçiyor).

## Neler yapıldı?
- **Araştırma** → `docs/ARASTIRMA.md`: X68 özellikleri (68 tuş, 3 mod bağlantı, 8000 mAh, 1.06" renkli ekran, 18 ışık efekti).
  VIA/QMK desteği **yok**; klavye üreticiye özel (Evision/Telink) bir protokol kullanıyor.
- **Bilgisayarındaki klavye tanındı:** Windows'ta adı "SUBOR X68", USB kimliği `320F:5055` (kablolu) ve `320F:5088` (2.4G alıcı).
- **Protokol araştırması** → `docs/PROTOKOL.md`: Aynı çipi kullanan başka bir klavye için yazılmış açık kaynak bir
  proje bulundu. X68'in ayar kanalı (64 baytlık rapor #4, sayfa 0xFF1C) birebir aynı. Paket biçimi büyük ihtimalle aynı
  ama **henüz denenmedi**. Paketleri oluşturan kod hazır (`src/device/protocol/evision.js`) ama hiçbir yere bağlı değil, gönderilmiyor.
- **Uygulama ekranları** (hepsi klavyenin renklerinde: krem, gri, turuncu):
  - **Işık:** 19 efekt, parlaklık, hız, yön, renk seçici, yan ışık, canlı önizleme.
    **Tuş tuş boyama:** fırça, seçim, kova, damlalık, hazır desenler, geri al/yinele.
  - **Ekran:** resim ve GIF yükleme (sürükle-bırak, otomatik boyutlandırma, kırpma/sığdırma, döndürme,
    parlaklık/kontrast, cihaz renklerinde önizleme, kare listesi), saat / tarih / durum modları, saati eşitle.
  - **Tuşlar:** temel katman + Fn katmanı, her tuşa tuş/medya/fare/makro/devre dışı atama, iki tuşu değiştirme.
  - **Makro:** kaydet (gerçek tuş basışlarını zamanlamasıyla), adım adım düzenle, metinden makro, tekrar modu, önizleme, tuşa ata.
  - **Profil:** kaydet, yükle, çoğalt, yeniden adlandır, sil, dışa/içe aktar (`.json`).
  - **Ayar:** yoklama hızı (125–1000 Hz), uyku süresi, debounce, Win kilidi, NKRO, açık/koyu tema.
  - **Cihaz:** gerçek klavyeyi salt-okunur tarar, HID kanallarını gösterir, "komut günlüğü"nde gönderilecek komutları listeler.
- Ekranda klavyenin tıklanabilir bir modeli var; seçilen efekt üzerinde canlı oynuyor. Gerçek klavyende tuşa basınca modelde de yanıyor.
- Bağımsız bir kod incelemesi yapıldı; bulunan hatalar düzeltildi (kaydetme, profil dosya çakışmaları, performans).
- Açık ve koyu tema var (Ayar → Tema).
- Paketlenmiş `.exe` bilgisayarında açılıp 7 ekranın hepsi hatasız test edildi.

## Senden ne lazım?

### 1) Denemek için onayın lazım (klavyeye komut gönderme)
Hiçbirini yapmadım. İstersen sırayla, **her adım için ayrı onay** vererek ilerleriz.
Hepsinde: klavye **kabloyla** bağlı, **resmi VGN yazılımı kapalı** olmalı.

1. ~~**Tek bir okuma komutu** (`05`, aktif profil numarasını okur).~~ **YAPILDI (18.11.2026), başarılı:**
   klavye doğru yanıt verdi, aktif profil 0. Ayrıntı: `docs/PROTOKOL.md` §10.
2. ~~Ayar bloğunu okuma (X68'de 64 bayt, iki paket).~~ **YAPILDI (18.11.2026), başarılı.**
   Yedeği: `docs/yedekler/`. Okunan: gökkuşağı dalgası, en yüksek parlaklık (**klavyede doğrulandı**), orta hız (tahmin).
   Uygulamada artık **Cihaz → "Klavyeden oku"** düğmesi var: ayarları okur, tabloda gösterir, "Profile aktar" ile
   profile kopyalar. Yalnızca okuma yapar.
3. Cihaz bilgisi okuma (`03`).
4. Tuş tablosu ve LED tablosunu okuma → 68 tuşun gerçek sırası bulunur.
5. **İlk yazma:** okunan profil kaydını **hiç değiştirmeden** geri yazma (güvenli test).
6. Sadece rengi değiştirip sonra eski rengi geri yazma.
7. Sonra sırayla: tuş atama, makrolar, tuş tuş renk (her biri ayrı onay).

Ayrıntılar ve paketlerin tam baytları: `docs/PROTOKOL.md`.

### 2) Klavye ekranı (resim/GIF) için
Ekran protokolü internette hiç yok. Çözmek için iki yol:
- **USBPcap + Wireshark** kurup resmi VGN sürücüsü resim yüklerken trafiği kaydetmek (kurulum **yönetici izni** ister → senin kararın).
- Ya da resmi sürücü dosyasını çalıştırmadan incelemek (daha yavaş).
Ekran çözünürlüğü artık biliniyor: **160×96** (açık kaynak X68 projesinden); uygulama buna göre ayarlandı.
Klavye ekranının gerçek çözünürlüğünü biliyorsan söyle.

### 3) Senin bakman gerekenler
- Uygulamayı aç, bak: renkler ve görünüm hoşuna gidiyor mu?
- Tuş düzeni: gönderdiğin fotoğrafa göre düzelttim (sağ üstte 2×2 tuş grubu, Enter'ın yanında tuş yok).
  O 4 tuşun ne yaptığını bilmiyorum; şimdilik \` / PgUp / Del / PgDn varsaydım. Uygulamada Tuşlar sayfası
  açıkken o tuşlara basarsan modelde hangisinin yandığını görürsün; gerçek işlevlerini söylersen düzeltirim.
- Fn kısayolları (Fn+1 = F1 vb.) tahmin; gerçek Fn katmanını okuma onayından sonra klavyeden alacağım.

### 4) Kurulacak araç
- Zorunlu bir şey yok. (Visual Studio Build Tools **gerekmiyor**; node-hid hazır derlenmiş geliyor.)

## Sıradaki adımlar
1. ~~Salt-okuma komutları → gerçek ayarları uygulamada göstermek.~~ Yapıldı (Cihaz → Klavyeden oku, Işık → Klavyeden al).
2. "Gerçek cihaz" sürücüsünü yazmak (sahte cihazla aynı arayüz; yazma kilidi adım adım açılır).
3. Ekran protokolü (trafik kaydı gerekiyor).
4. 2.4G alıcı ve Bluetooth modunda pil seviyesini okumak.

## Teknik notlar
- Teknoloji: Electron 45 + saf HTML/CSS/JS (derleme adımı yok), node-hid (yalnızca listeleme).
- Proje yapısı ve kurallar: `CLAUDE.md`. Plan: `PLAN.md`. Her adım git'e commit edildi (`git log`).
- Profiller şurada saklanıyor: `%APPDATA%\RetroKey Studio\profiles`
- Ekran görüntüsü almak için (geliştirici): `npx electron . --capture <klasör>`
