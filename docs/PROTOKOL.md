# VGN X68 (SUBOR X68) — Protokol Notları

> **Bu komutlar henüz klavyeye gönderilmedi.**
> Bu belgedeki her paket yalnızca kâğıt üzerinde. Klavyeye tek bir bayt bile yazılmadı,
> feature report gönderilmedi veya okunmadı. Yalnızca cihaz listeleme ve Windows'un zaten
> çözümlediği HID tanımlayıcı bilgisi okundu.

Son güncelleme: 2026-11-18

## 1. Kısa özet

- Klavyede, AEON Striker klavyesinde (aynı `320F:5055`) çözülmüş **Evision yapılandırma
  kanalının birebir aynısı** var: arayüz 1, koleksiyon 4, usage page `0xFF1C`, usage `0x92`,
  rapor ID 4, 64 baytlık giriş/çıkış. Bu **X68 üzerinde doğrulandı** (tanımlayıcıdan).
- Bu kanaldaki paket biçimi ve komutlar başka iki bağımsız kaynakla da uyuşuyor
  (AeonStrikerCLI ve OpenRGB EVision V2). Ama X68'in bu komutlara aynı yanıtı verdiği
  **henüz denenmedi**.
- X68'de Striker'da olmayan iki ek kanal var (rapor ID 5). Ekran (resim/GIF) büyük ihtimalle
  bunlardan birini kullanıyor. Ekran protokolü hakkında kamuya açık bilgi **bulunamadı**.
- Güven düzeyi: Paket çerçevesi **yüksek**, ışık/renk/tuş/makro komutları **orta**,
  ekran/uyku/saat/pil **bilinmiyor**.

## 2. Yerelde okunanlar (salt okuma)

### Nasıl okundu
1. `node-hid` ile `HID.devices()` → VID `0x320F` olan tüm arayüzler listelendi.
2. `new HID.HID(path)` açıldı, sonra `getReportDescriptor()` denendi.
   **Sonuç: projedeki `node-hid` 3.4.0 sürümünde bu fonksiyon YOK** (`getReportDescriptor is
   not a function`). Yani `src/device/realDevice.js` içindeki `readDescriptor()` şu an her
   zaman hata verir. (Düzeltme önerisi en altta.)
3. Bunun yerine Windows'un hazır çözümlediği tanımlayıcı (preparsed data) okundu:
   PowerShell'de `CreateFile(yol, erişim=0)` → `HidD_GetPreparsedData` → `HidP_GetCaps`,
   `HidP_GetButtonCaps`, `HidP_GetValueCaps`. Erişim hakkı 0 ile açıldığı için cihaza okuma
   veya yazma yapılamaz; bilgi Windows'un kendi belleğinden gelir. Hiçbir şey gönderilmedi.

Üretici dizgesi: **"Telink"** (yani USB tarafında büyük ihtimalle bir Telink yonga var;
Evision uyumlu bir yapılandırma katmanı çalıştırıyor). Sürüm (bcdDevice): kablolu `0x0113`,
alıcı `0x0100`.

### Kablolu: `320F:5055` "SUBOR X68"

Uzunluklar Windows'un verdiği değerdir, **rapor ID baytı dahil**.

| Arayüz | Usage page / usage | Rapor ID | Giriş | Çıkış | Feature | Ne olduğu |
|---|---|---|---|---|---|---|
| MI_00 | `0x01` / `0x06` | yok (0) | 9 | 2 | **65** | Ana klavye (boot). Feature: 64 bayt, Consumer sayfası — amacı bilinmiyor |
| MI_01 Col01 | `0x01` / `0x06` | 1 | 16 | – | – | NKRO klavye (bit dizisi) |
| MI_01 Col02 | `0x01` / `0x80` | 2 | 2 | – | – | Sistem kontrol (güç/uyku) |
| MI_01 Col03 | `0x0C` / `0x01` | 3 | 3 | – | – | Medya tuşları. **Uyarı:** Striker'da tuş olay akışı da bu ID ile geliyor (bkz. §6) |
| **MI_01 Col04** | **`0xFF1C` / `0x92`** | **4** | **64** | **64** | – | **Evision yapılandırma kanalı** |
| MI_01 Col05 | `0x01` / `0x00` | 5 | 33 | 33 | – | Bilinmeyen 32 baytlık çift yönlü kanal |
| MI_01 Col06 | `0x01` / `0x02` | 6 | 8 | – | – | Fare (tuş, X/Y 16 bit, tekerlek, yatay tekerlek) |
| **MI_02** | **`0xFFEF` / `0x00`** | **5** | **64** | **64** | **64** | Bilinmeyen vendor kanalı (63 bayt veri). Ekran adayı |

### 2.4G alıcı: `320F:5088` "Wireless Gaming Keyboard"

| Arayüz | Usage page / usage | Rapor ID | Giriş | Çıkış | Feature |
|---|---|---|---|---|---|
| MI_00 | `0x01` / `0x06` | yok | 9 | 2 | 65 |
| MI_01 Col01 | `0x01` / `0x06` | 1 | 16 | – | – |
| MI_01 Col02 | `0x01` / `0x80` | 2 | 2 | – | – |
| MI_01 Col03 | `0x0C` / `0x01` | 3 | 3 | – | – |
| **MI_01 Col04** | **`0xFF1C` / `0x92`** | **4** | **64** | **64** | – |
| MI_01 Col05 | `0xFFEF` / `0x00` | 5 | 64 | 64 | – |
| MI_01 Col06 | `0x01` / `0x02` | 6 | 8 | – | – |
| MI_02 Col01 | `0x01` / `0x02` | 1 | 8 | – | – |
| MI_02 Col02 | `0x01` / `0x06` | 2 | 8 | – | – |

Alıcıda da aynı `0xFF1C/0x92` kanalı var, yani ayar kablosuz da yapılabilir olabilir.
Striker belgesi alıcı için ek komutlar (`0xAA` bağlantı yoklama, `0x1A` durum) ve 5 sn zaman
aşımı anlatıyor. Bunlar X68 için denenmedi; ilk testler **kabloyla** yapılmalı.

## 3. Protokol ailesi ve paket biçimi

Kaynaklar:
- **AeonStrikerCLI** — https://codeberg.org/SherLock707/AeonStrikerCLI (`re/spec/`, GPL-2.0).
  Aynı `320F:5055`, aynı `0xFF1C/0x92` koleksiyonu. Resmi Windows uygulamasının statik
  analizi + gerçek klavyede okuma ve birkaç yazma testi. En iyi kaynak.
- **OpenRGB EVisionV2KeyboardController** —
  https://gitlab.com/CalcProgrammer1/OpenRGB/-/tree/master/Controllers/EVisionKeyboardController
  (rapor 4, 64 bayt, komutlar 01/02/03/05/06/0A/0B/12/13; profil ofsetleri 0x01/0x41/0x81).
- OpenRGB EVision V1 (eski Sonix tabanlı Evision): aynı ailede ama farklı parametre düzeni.

Paket (64 bayt, rapor ID dahil):

```
bayt:  0     1      2      3     4     5      6      7     8 ... 63
      [04] [top-d] [top-y] [KMT] [UZN] [ofs-d] [ofs-y] [00] [VERİ, en çok 56 bayt]
```
- `top` = bayt 3..63'ün toplamı, 16 bit, küçük uçlu (önce düşük bayt). En son hesaplanır.
- `UZN` = bu paketteki veri uzunluğu. Okumada istenen bayt sayısı yazılır, veri boş kalır.
- `ofs` = hedef tablo içindeki adres. 56 bayttan uzun işler 56'lık parçalara bölünür.
- Yanıt: bayt 3 komutun aynısı, bayt 7 durum (`00` iyi, `FF`/`FE` hata), veri bayt 8'den.
- Yazmalar `01` (BEGIN) … `02` (END) arasına alınır. END büyük ihtimalle flash'a kaydeder.

Örnek (Striker'da donanımda yakalanmış): aktif profil baytını oku =
`04 06 00 05 01 00 00 00 00 …` (toplam 6).

## 4. Komut tablosu

DOĞRULANMIŞ = başka bir `320F:5055` klavyede donanımda denenmiş. **X68'de hiçbiri denenmedi.**

| Komut | Ad | Yön | Ne yapar | Striker'da | X68'de |
|---|---|---|---|---|---|
| `01` | BEGIN | – | Ayar oturumu başlat | DOĞRULANMIŞ | DOĞRULANMADI |
| `02` | END | – | Oturumu bitir / kaydet | DOĞRULANMIŞ | DOĞRULANMADI |
| `03` | READ_INFO | okuma | 34 bayt bilgi: bayt 5 = slot sayısı N, bayt 6 = makro kapasitesi (x128) | DOĞRULANMIŞ | DOĞRULANMADI |
| `05` | READ_CONFIG | okuma | Ayar belleği: ofset 0 = aktif profil, P*25 = 26 baytlık profil kaydı | DOĞRULANMIŞ (oturumsuz da çalışıyor) | DOĞRULANMADI |
| `06` | WRITE_CONFIG | **yazma** | Profil kaydını yaz (mod, renk, hız, Win kilidi, polling) | DOĞRULANMIŞ (renk/mod/parlaklık/hız) | DOĞRULANMADI |
| `07` | READ_KEY_TABLE | okuma | Slot başına 3 bayt tuş ataması (N*3) | DOĞRULANMIŞ | DOĞRULANMADI |
| `09` | WRITE_KEYMAP | **yazma** | Tüm tuş tablosunu yaz | denenmemiş | DOĞRULANMADI |
| `0A` | READ_CUSTOM_COLORS | okuma | Tuş başına renk bankasını oku (yalnızca OpenRGB V2) | denenmemiş | DOĞRULANMADI |
| `0B` | WRITE_CUSTOM_COLORS | **yazma** | Tuş başına renk bankası, ofset grup*0x200 | denenmemiş | DOĞRULANMADI |
| `12` | STREAM | **yazma (geçici)** | Canlı renk karesi (mod 0xFE iken), kaydedilmez | denenmemiş | DOĞRULANMADI |
| `13` | END_STREAM | – | Canlı modu bitir (yalnızca OpenRGB V2) | denenmemiş | DOĞRULANMADI |
| `15` | WRITE_MACROS | **yazma** | Makro bloğu (`AA 55` ile başlar) | denenmemiş | DOĞRULANMADI |
| `1B` | READ_LED_TABLE | okuma | Slot → LED dizini (N bayt) | DOĞRULANMIŞ | DOĞRULANMADI |
| `1C` | LIGHTING_RESUME | – | Işıkları yeniden başlat | DOĞRULANMIŞ | DOĞRULANMADI |
| `1A`, `AA` | alıcı durumu / yoklama | – | Yalnızca 2.4G | denenmemiş | DOĞRULANMADI |

Profil kaydı (26 bayt, `05`/`06`):

| Bayt | Alan | Değer |
|---|---|---|
| 0 | profil no | 0.. |
| 1 | mod | aşağıdaki tablo |
| 2 | parlaklık | 0–4 |
| 3 | hız | **ters**: kayıttaki değer = 4 − hız |
| 4 | yön | 0/1 |
| 5 | çok renk | 0/1 |
| 6–8 | R, G, B | 0–255 |
| 9 | bilinmiyor | Striker'da `06`; dokunma |
| 18 | "Surmount" rengi | mod 0x11 için |
| 19 | W bayrağı | bilinmiyor (WASD↔oklar?) |
| 20 | 6KRO bayrağı | Striker'da `FF`; dokunma |
| 21 | Win tuşu kilidi | 0/1 |
| 22 | polling | 0 = 1000 Hz, 1 = 500, 2 = 250, 3 = 125 (Striker). **OpenRGB V1 tersini kullanıyor** — X68'de okuyup bakmak şart |
| 25 | özel renk grubu | mod 0x14 hangi bankayı gösterir |

Kural: **Her zaman önce oku, sadece değişecek alanı değiştir, geri yaz.** Bilinmeyen baytlar korunmalı.

Mod baytları: `01` Dalga, `02` Bulut, `03` Girdap, `04` Spektrum, `05` Nefes, `06` Sabit,
`07` Tepki, `08` Halka, `09` Geçiş, `0A` Yıldız, `0B` Çiçek, `0C` Yuvarlanma, `0D` Dalga çubuğu,
`0E` Çizgi film, `0F` Yağmur, `10` Tarama, `11` Surmount, `12` Hız, `14` Tuş tuş (özel),
`FE` bilgisayar kontrollü (canlı). X68'in "18 hazır efekti" ile birebir eşleşme doğrulanmadı.

## 5. Uygulama özellikleri → komutlar

| Özellik | Komut(lar) | Durum |
|---|---|---|
| Işık modu, parlaklık, hız, yön, renk | `05` oku → kaydı değiştir → `01, 06, 02` | Muhtemel |
| Efekt eşlemesi | `evision.js` → `EFFECT_TO_MODE`. Bizim `pulse, cross, spiral, fire, aurora, gradient` efektlerinin donanım karşılığı yok (yalnızca canlı modla yapılabilir) | Tahmin |
| Tuş başına RGB (kalıcı) | mod `14` + `01, 0B×parça, 02` (grup*0x200) | Muhtemel |
| Tuş başına RGB (canlı) | mod `FE` yaz, sonra her kare `12×parça` | Muhtemel |
| Tuş atama | `07` oku → değiştir → `01, 03, 09×parça, 02` | Muhtemel. X68'in slot numaraları bilinmiyor; `07` okunup bulunmalı |
| Fn katmanı | Bu protokolde yazılabilir Fn tablosu görülmedi | Bilinmiyor |
| Makrolar | `01, 03, 15×parça, 02`, tuşa `70 idx kip` ataması | Muhtemel |
| Polling rate | kayıt bayt 22 | Muhtemel, değer sırası doğrulanmalı |
| Win kilidi | kayıt bayt 21 | Muhtemel |
| Uyku süresi | Striker kaydında yok | **Bilinmiyor** |
| Ekran (resim/GIF), saat | `0xFF1C` kanalında komut yok. Aday: MI_02 (`0xFFEF`, ID 5) veya Col05 (ID 5, 32 bayt) | **Bilinmiyor** |
| Pil seviyesi | Muhtemelen alıcı komutu `1A` | **Bilinmiyor** |
| Fabrika ayarı | Ayrı komut yok; resmi uygulama varsayılanları yeniden yazıyor | Muhtemel |

Ekran için benzer bir örnek (farklı yonga, yalnızca fikir vermesi için): AJAZZ AKS075
(Sonix, `0C45:8009`) 128x128 ekrana RGB565 küçük uçlu, 256 baytlık GIF başlığı + 4096 baytlık
parçalarla yüklüyor (https://github.com/aar-rafi/aks075-linux). X68'in yöntemi farklı olabilir.
Ekranı çözmenin iki yolu var: (a) resmi VGN sürücüsünün trafiğini USBPcap+Wireshark ile
yakalamak (USBPcap kurulumu yönetici izni ister — karar kullanıcının), (b) resmi sürücü
dosyasını hiç çalıştırmadan statik incelemek (Striker'da böyle yapılmış).

## 6. Bilinen yan etki (Striker'da görülmüş)

Klavyeye **herhangi bir** vendor paketi gittikten sonra (salt okuma `05` dahil), klavye her
tuş basışında rapor ID 3 üzerinden ek bir çerçeve göndermeye başlıyor (`03 slot 05` basış,
`03 slot 06` bırakma) ve bu **klavyenin kablosu çıkarılıp takılana kadar** sürüyor. Linux'ta
bu "takılı kalan bilinmeyen tuş" sorununa yol açmış. Windows'ta etkisi bilinmiyor
(büyük ihtimalle tanınmayan medya tuşu olarak yok sayılır). Çözüm: kabloyu çıkar-tak.
Kalıcı bir değişiklik değil.

## 7. Güvenli test planı (her adım ayrı onay ister)

Kurallar: Resmi VGN yazılımı kapalı olsun. Klavye **kabloyla** bağlı olsun. Sadece
MI_01 Col04 (`0xFF1C/0x92`) yoluna yazılır. Gönderilecek her paket önce ekranda onaltılık
olarak gösterilir. Bir adım beklenmeyen yanıt verirse durulur. Kodda yalnızca onaylanan komut
baytlarına izin veren bir "izin listesi" olur.

| Adım | Ne gönderilir | Tür | Beklenen | Risk |
|---|---|---|---|---|
| 0 | Hiçbir şey (listeleme + tanımlayıcı) | — | Yapıldı (§2) | Yok |
| 1 | `05` oku: 1 bayt @0 (aktif profil). BEGIN/END **yok** | Okuma | Yanıt bayt 3 = `05`, bayt 7 = `00` | **YAPILDI 2026-11-18, başarılı** (§10) |
| 2 | `05` oku: 64 bayt @0 (56 + 8, ayar bloğu) | Okuma | Klavyedeki mevcut mod/renk ile uyumlu değerler | **YAPILDI 2026-11-18, başarılı** (§10) |
| 3 | `03` oku: 34 bayt bilgi — önce oturumsuz; hata verirse `01, 03, 02` | Okuma (+ boş oturum) | `AA 55`, bayt 5 = slot sayısı | Düşük. END'in boş oturumda bir şey kaydetmesi beklenmez |
| 4 | `07` (N*3) ve `1B` (N) oku | Okuma | Tuş ve LED tabloları; 68 tuşun yeri çıkarılır | Düşük |
| 5 | `05` ile 0..0xC0 arası oku | Okuma | Profil 1/2'nin yeri (P*25 mi, P*0x40+1 mi?) | Düşük |
| 6 | **İlk yazma:** okunan kaydı **hiç değiştirmeden** geri yaz (`01, 06, 02`) | Yazma | Her yanıt `00`, tekrar okuyunca aynı | Düşük-orta (flash'a aynı veri yazılır) |
| 7 | Yalnızca rengi değiştir, sonra eski rengi geri yaz | Yazma | Işık rengi değişir ve geri döner | Orta |
| 8 | Tek bir tuşu değiştir (`09`), sonra geri al | Yazma | Tuş yeni işlevi yapar | Orta (yanlış tabloda tuş kaybolabilir; önce yedek) |
| 9 | Makro, tuş başına renk, canlı mod | Yazma | — | Orta |
| — | Ekran, firmware, flash | **YAPILMAYACAK** (protokol bilinmiyor) | — | — |

Her adımdan önce okunan her şey dosyaya yedeklenir, böylece geri yazılabilir.

## 8. Koddaki karşılığı

- `src/device/protocol/evision.js`: yalnızca paket **kurar** (Uint8Array döndürür). G/Ç yok,
  `realDevice.js`'e bağlı değil. Başlıkta "UNVERIFIED — never sent" uyarısı var.
- `test/protocol.test.js`: uzunluk, sağlama toplamı, parçalama, Striker donanım yakalamalarıyla
  karşılaştırma ve modülde G/Ç olmadığını kontrol eden testler.
- `src/device/x68Reader.js` (2026-11-18, onaylı): uygulamadaki **tek** gerçek G/Ç. Yalnızca
  ayar bloğu içindeki verisiz `05` paketlerini kabul eden izin listesi, yankı eşleşmesi,
  2 sn zaman aşımı, yeniden gönderme yok. Cihaz sayfasındaki "Klavyeden oku" düğmesi kullanır;
  her okuma `%APPDATA%\RetroKey Studio\yedekler` altına yedeklenir.
- `src/device/protocol/x68Params.js`: 64 baytlık bloğun saf çözümleyicisi + profile aktarım.
- `test/x68.test.js`: gerçek blokla çözümleme, izin listesi, sahte HID ile okuyucu testleri.

## 9. Düzeltme önerisi (salt okuma)

`realDevice.readDescriptor()` `node-hid` 3.4.0'da olmayan `getReportDescriptor()`'ı çağırıyor.
Seçenekler: (a) bu fonksiyonu sunan bir `node-hid` sürümü varsa ona geçmek (böyle bir sürüm
olduğu doğrulanmadı; sürüm notlarına bakılmalı), (b) Windows'ta yukarıdaki gibi erişim hakkı 0 ile `HidP_GetCaps` bilgisini okumak,
(c) şimdilik `HID.devices()`'tan gelen usage page/usage ile yetinmek ve bu tabloyu sabit
bilgi olarak göstermek.

## 10. X68 üzerinde sonuçlar

### Adım 1 — `05` oku, 1 bayt @0 (2026-11-18, kullanıcı onayıyla)

Kablolu `320F:5055`, MI_01 Col04 (`0xFF1C/0x92`). Tek paket, tekrar gönderilmedi.

```
TX: 04 06 00 05 01 00 00 00 | 00 × 56
RX: 04 06 00 05 01 00 00 00 | 00 × 56    (1 ms içinde)
```

- Klavye ilk 8 baytı **aynen geri yansıtıyor**, veri bayt 8'den başlıyor. Aktif profil = `0`.
- Başka rapor gelmedi. X68'de paket biçimi ve sağlama toplamı **DOĞRULANDI**.

### Aynı bilgisayarda bulunan ek kaynak: X68Saat

Kullanıcının bilgisayarında (`Downloads\X68Saat`, Go kaynak koduyla birlikte) X68 ekran saatini
eşitleyen bir araç var. Bu araç 2026-11-17 23:59 – 2026-11-18 00:05 arasında aynı kanala
`05` okuma ve `01/06/02` yazma göndermiş (kendi kayıt dosyasına göre), son iki eşitleme başarılı.
Kaynakları: `fatihacan1/vgn-x68-custom-firmware` (MIT), VGN HUB web istemcisi, stock V0113
firmware statik incelemesi. Ondan öğrenilenler (X68 için gerçek yazma/geri okuma kanıtı var):

- **Bayt 7 durum değil, ofsetin 3. baytı** (ofset 24 bit: bayt 5..7). Yanıtta başlık aynen döner;
  eşleşme kontrolü "ilk 8 bayt aynı mı" ile yapılmalı.
- `05`/`06` ile **64 baytlık ayar bloğu** okunur/yazılır (iki parça: 56 + 8). Yazma `01 … 02` arasında.
- **Saat:** blok ofset `0x23..0x28` = saniye, dakika, saat, haftanın günü (Pazar=0), gün, ay — BCD.
  Firmware RTC'yi yalnızca saniye ya da dakika baytı değişince günceller; yıl sabit 2022.
  Ofset `0x29` firmware'in RTC bayrağı (yazmadan sonra değişebilir).
- X68Saat yedeğindeki gerçek blok (00:05, kablolu):
  ```
  00 01 04 02 00 ff ff ff ff 00 00 00 00 00 00 00   ← 0x00
  00 00 00 00 ff 00 00 00 00 00 00 00 00 00 00 00   ← 0x10
  00 00 00 21 00 00 03 18 11 00 64 00 00 00 00 00   ← 0x20  (son yazılan saat 00:00:21, gün kodu 3, 18.11; 0x2A = 0x64 = 100 bilinmiyor)
  00 … 00                                            ← 0x30
  ```
  Striker düzeniyle uyumlu görünüyor: profil 0, mod `01` (dalga), parlaklık 4, hız kaydı 2,
  yön 0, bayt 5..8 `ff`, bayt 20 `ff` (6KRO bayrağı), bayt 21 Win kilidi 0, bayt 22 polling 0.
  (Tahmin; adım 2'deki okumayla klavyedeki gerçek ışık ayarıyla karşılaştırılacak.)

### Adım 2 — 64 baytlık ayar bloğunu oku (2026-11-18, kullanıcı onayıyla)

İki paket, her biri bir kez; ikisi de 2 ms içinde, başlığı aynen yansıtarak yanıtlandı.

```
TX: 04 3d 00 05 38 00 00 00 | 00 × 56     (56 bayt @0x00)
TX: 04 45 00 05 08 38 00 00 | 00 × 56     ( 8 bayt @0x38)

0x00  00 01 04 02 00 ff ff ff ff 00 00 00 00 00 00 00
0x10  00 00 00 00 ff 00 00 00 00 00 00 00 00 00 00 00
0x20  00 00 00 16 05 00 03 18 11 00 64 00 00 00 00 00
0x30  00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00
```

- Yedek: `docs/yedekler/x68-ayar-blogu-2026-11-18T03-23-48-059Z.json` (adım 6'daki "değiştirmeden geri yaz" testi bununla yapılır).
- X68Saat'in 00:05 yedeğiyle karşılaştırma: yalnızca `0x23–0x24` farklı (X68Saat o sırada saati
  `00:05:16` olarak yazmıştı: `16 05 00 03 18 11`). Yani blok kararlı; başka bir şey değişmemiş.
- Striker düzenine göre çözüm. Kullanıcı klavyede **gökkuşağı dalgası, en yüksek parlaklık**
  gördüğünü doğruladı → `0x01` mod, `0x02` parlaklık, `0x05` çok renk **DOĞRULANDI**. Diğerleri tahmin:

| Ofset | Değer | Anlam (tahmin) |
|---|---|---|
| 0x00 | `00` | aktif profil 0 |
| 0x01 | `01` | mod: dalga |
| 0x02 | `04` | parlaklık 4/4 (en yüksek) |
| 0x03 | `02` | hız kaydı 2 → hız 2 (orta) |
| 0x04 | `00` | yön 0 |
| 0x05 | `ff` | çok renk açık (Striker'da 0/1; X68'de `ff`) |
| 0x06–0x08 | `ff ff ff` | renk beyaz |
| 0x14 | `ff` | 6KRO bayrağı (Striker'la aynı) |
| 0x15 | `00` | Win kilidi kapalı |
| 0x16 | `00` | polling 1000 Hz (sıra doğrulanmadı) |
| 0x23–0x28 | `16 05 00 03 18 11` | son yazılan saat (BCD) |
| 0x2A | `64` | bilinmiyor (100: belki ekran/ışık parlaklığı ya da uyku) |

### 2.4G alıcı üzerinden okuma (2026-11-18)

Alıcıda (`320F:5088`) da MI_01 Col04 = `0xFF1C/0x92` var; aynı iki `05` paketi yanıtlandı.
Kullanıcı o sırada VGN HUB web'de mor sabit renk ayarlamıştı:

```
0x00  00 06 04 01 00 00 5e 01 d2 00 00 00 00 00 00 00
0x10  00 00 00 00 ff 00 00 00 00 00 00 00 00 00 00 00
0x20  00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00
0x30  00 00 00 00 00 00 00 00 ff ff ff ff ff ff ff ff
```

- Mod `06` Sabit, çok renk `00`, renk `5E 01 D2` → kullanıcının ayarladığı renk. **Renk baytları 6–8 DOĞRULANDI.**
- Kullanıcı hız, mod ve Win kilidinin de doğru okunduğunu söyledi → `0x03` (ters hız) ve `0x15` **DOĞRULANDI**.
- Alıcı üzerinden okumada saat alanları (`0x23–0x28`) ve `0x2A` sıfır, `0x38–0x3F` ise `ff` geldi
  (kabloda `00`). Alıcının bu bölgeleri farklı tuttuğu ya da hiç iletmediği düşünülüyor; ışık alanları aynı.
- Yön (`0x04`) ve yoklama hızı (`0x16`) hâlâ doğrulanmadı.

## 11. VGN HUB web sürücüsünden çıkan bayt haritası (2026-11-18)

Kullanıcının Chrome'unda açık olan VGN HUB web sürücüsü (`drive.vgnlab.com.cn`) X68'i
"VGN Keyboard" olarak tanıyor (aynı `320F:5055/5088`, `0xFF1C/0x92`, rapor 4). Sitenin kendi
JavaScript kodu bu 64 baytlık bloğu ("function information") okuyup yazıyor. Kod kopyalanmadı;
yalnızca hangi baytın ne anlama geldiği okundu. Sitede hiçbir ayar değiştirilmedi.

| Ofset | Anlam | Değerler |
|---|---|---|
| 0x01 | ışık modu | aşağıdaki tablo |
| 0x02 | parlaklık | 0–4 |
| 0x03 | hız | ters: 4→0, 3→1, 2→2, 1→3, 0→4 |
| 0x04 | yön | 0 normal, ≠0 ters |
| 0x05 | çok renk ("renkli mod") | 0/≠0 |
| 0x06–0x08 | renk R, G, B | |
| 0x09 | renk dizini (hazır renkler) | |
| 0x0D–0x0E | uyku süresi, küçük uçlu saniye | `FFFF` kapalı, 60 = 1 dk, 180 = 3, 300 = 5, 600 = 10, 1800 = 30 |
| 0x12 | renk tetik modu | |
| 0x13 | WASD ↔ ok tuşları | 0/1 |
| 0x14 | tuş geçişi | **0 = 6 tuş**, ≠0 tüm tuşlar |
| 0x15 | Win kilidi | 0/1 |
| 0x16 | yoklama hızı | 0 = 1000, 1 = 500, 2 = 250, 3 = 125 Hz |
| 0x17–0x18 | "impact rate / delay" | |
| 0x19 | özel renk grubu | |
| 0x1A | yan ışık modu | |
| 0x1B | işletim sistemi modu (Mac) | 0/1 |
| 0x1C | **ışık kapalı** bayrağı | 0 = açık |
| 0x1D–0x20 | yan ışık parlaklık, hız, çok renk, renk dizini | |
| 0x21 | tuş tarama gecikmesi | |
| 0x22 | düşük tuş gecikmesi | |
| 0x23–0x28 | saat (BCD; bkz. §10) | |

X68 ışık modları (VGN HUB'daki sırayla): `06` Sabit, `01` Akış (dalga), `02` Renkli bulutlar,
`03` Zirve dönüşü, `04` Işık yargısı, `05` Nefes, `07` Kar adımı (tepkili), `08` Dalgacıklar,
`09` Dörtnala, `0A` Karanlık dalga, `0B` Çiçekler, `0C` Meteor, `0D` Kanat, `0E` Nehir akışı,
`0F` Yağmur, `10` Sol-sağ, `11` Birlik, `12` Hız tutkusu, **`13` Özel (tuş tuş)**, **`14` Kapalı**.
Not: Striker'da `14` "özel" idi; X68'de `13` özel, `14` kapalı.

Diğer bulgular:
- **Pil:** VGN HUB pili ayrı bir komutla (`0x1A`) soruyor; yanıtın ilk veri baytı yüzde (§12).
- **Ekran (resim/GIF):** VGN HUB web sürümünde ekran bölümü **yok**. Ekran protokolü hâlâ bilinmiyor.
- **Tuş düzeni:** VGN HUB X68'in tuş çizimini göstermiyor (genel cihaz olarak açılıyor); sağ üstteki
  4 tuşun işlevi buradan öğrenilemedi.

## 12. Pil sorgusu `1A` (2026-11-18, kullanıcı onayıyla)

2.4G alıcı üzerinden, tek paket:

```
TX: 04 1a 00 1a 00 00 00 00 | 00 × 56
RX: 04 1a 00 1a 00 00 00 00 | 64 01 00 …      (39 ms)
```

- Başlık aynen yansıtılıyor; veri baytı 8 = `0x64` = **%100** (VGN HUB da %100 gösteriyordu). **DOĞRULANDI.**
- Veri baytı 9 = `01`: anlamı bilinmiyor (şarj ya da bağlantı durumu olabilir).
- Kablolu okumada ayar bloğunun `0x2A` baytı da `0x64` idi; bu pil değil, ekran kare süresi (100 ms) çıktı (§13).
- Uygulama: "Klavyeden oku" ayar bloğundan sonra bir kez `1A` gönderir; yanıt gelmezse pil "okunamadı" görünür, okuma yine başarılı sayılır.

## 13. Ekran (LCD) — açık kaynak X68 projesinden (2026-11-18)

Kaynak: `github.com/fatihacan1/vgn-x68-custom-firmware` (MIT). Kod kopyalanmadı; yalnızca bilgi alındı.

- VGN'nin X68 için sunduğu tek dosya `X68-V0113固件升级.exe` bir **firmware güncelleyicidir** (ayar/ekran
  uygulaması değil). Antivirüsler işaretliyor; bu projede de hiç çalıştırılmamış. **Bizde de çalıştırılmayacak.**
- LCD: **160×96**, RGB565 **büyük uçlu**, satır satır; en çok **8 kare**, kare süresi 50–5000 ms.
- Ayar bloğu: `0x21` ekran modu (`0` masaüstü/saat, `4` özel görüntü), `0x22` kare sayısı,
  `0x2A–0x2B` kare süresi (ms, küçük uçlu). Bizim okumada `0x2A = 0x64` → 100 ms (pil değil; §12'deki tahmin yanlıştı).
  VGN HUB'ın genel kodunda `0x21` "tarama gecikmesi" diye geçiyor; X68'e özgü kaynak öncelikli.
- Yükleme: komut `0x21`, 56 baytlık parçalar, oturum (`01 … 02`) içinde. **İlk paket flaşta `A2000–DE000`
  bölgesini siliyor.** Proje yüklemeyi yalnızca kendi özel firmware'iyle (CRC kontrolüyle) yapıyor; stok firmware'deki
  zamanlamayı varsaymıyor. Yani stok X68'de ekran yüklemesi **doğrulanmamış** ve flaş yazması içeriyor.
- Karar: Kullanıcının güvenlik kuralı (firmware/flaş yok) gereği uygulama ekrana görüntü göndermez. Önizleme ve
  dönüştürme 160×96'ya göre çalışır. İleride denenecekse ayrı ve açık onay gerekir; risk: ekran bölgesi silinir.

## 14. Tuş tablosu (VGN HUB kodundan, 2026-11-18) — X68'de DENENMEDİ

VGN HUB'ın bu klavye ailesi için kullandığı tuş tablosu biçimi (kod kopyalanmadı):

| Komut | İş |
|---|---|
| `08` | Temel katman tuş tablosunu oku |
| `09` | Temel katman tuş tablosunu yaz |
| `26` | Fn katmanı tuş tablosunu oku |
| `27` | Fn katmanı tuş tablosunu yaz |

- Tablo **128 yuva × 3 bayt = 384 bayt**. Kablolu yazma: `01`, 7 parça (`56@0x000`, `56@0x038`, `56@0x070`,
  `56@0x0A8`, `56@0x0E0`, `56@0x118`, `48@0x150`), `02`. Alıcıda 24'lük parçalar, oturumsuz.
- Not: Striker belgesindeki `07` okuma burada geçmiyor; X68 ailesinde okuma `08`.

Tuş kodu (3 bayt):

| Tür | Biçim | Örnek |
|---|---|---|
| Klavye tuşu | `10 değiştirici-bitleri HID-kodu` | A = `10 00 04`, Esc = `10 00 29`, Sağ Shift = `10 20 00` |
| Medya | `30 kullanım-düşük kullanım-yüksek` | Sessiz = `30 E2 00`, Bilgisayarım = `30 94 01` |
| Fn | `F0 FF 01` | |
| Makro | `70 sıra tekrar` (aynı ailede; X68'de doğrulanmadı) | |
| Boş | `00 00 00` | |

Değiştirici bitleri: Sol Ctrl 01, Sol Shift 02, Sol Alt 04, Sol Win 08, Sağ Ctrl 10, Sağ Shift 20, Sağ Alt 40, Sağ Win 80.

- **Hangi yuvanın hangi tuş olduğu X68 için bilinmiyor** (VGN HUB'da X68 haritası yok). Fabrika tablosunda her yuva kendi
  tuşunun kodunu taşıdığı için tek bir `08` okumasıyla eşleme kendiliğinden çıkarılabilir (`slotMapFromTable`).
- Makro bloğu (`15`, `AA 55` başlıklı) VGN HUB'daki biçimle evision.js'deki biçim aynı.
- Fare tuşlarının ve klavye işlevlerinin (parlaklık, efekt) kodları bulunamadı.

Kodda: `src/device/protocol/x68Keymap.js` (saf; G/Ç yok). Okuma `08` bile henüz onaylı değil; okuyucunun izin listesi reddeder.

## 15. Makro bloğu (VGN HUB ile aynı biçim) — X68'de DENENMEDİ

`src/device/protocol/x68Macros.js` (saf): `[AA 55][toplam][adet][10 bayt 0][adresler]`, her makro `[olay sayısı][0]` +
olaylar `gecikme u16, tür|0x80 (basış), kod` (tür 10 klavye/HID kodu, tür 1 fare/düğme biti). Yazma `15` ile 56'lık
parçalar (oturum içinde). Tuşa atama `70 sıra tekrar` (tekrar: 0 bir kez, 1–254 sayı, 255 basılı tut/aç-kapa — tahmin).
Bilinmeyen: gecikmenin olaydan önce mi sonra mı beklendiği, bellek boyutu (aynı ailede 6144 bayt).

## 16. Fn kısayolları gerçek X68'de (2026-11-19, kullanıcı bastı, uygulama yalnızca okudu — 2.4G)

| Kısayol | Klavyede | Ayar bloğunda |
|---|---|---|
| Fn + \ | hiçbir şey | değişiklik yok |
| Fn + Boşluk | renk döngüsü (bir adımı gökkuşağı) | 0x06–0x08 renk; gökkuşağında 0x05 = `ff` |
| Fn + ↓ | parlaklık bir kademe azalır | 0x02: 04 → 03 |
| Fn + → | hız artar | 0x03: 01 → 00 (ters saklanır, 0 = en hızlı) |
| Fn + Insert | sonraki ışık modu | 0x01: 06 → 07 (numara sırasıyla) |
| Fn + Delete | ışıklar tamamen kapanır/açılır | **değişiklik yok** (durum bu blokta tutulmuyor) |
| Fn + Win | Win tuşu kilitlenir | **değişiklik yok** (0x15 bu kısayolla değişmiyor; anlık durum) |
| Fn + PgUp / PgDn | ekran görüntüleri arasında geçiş (tarih-saat, logo...) | 2.4G'de 0x20–0x2F sıfır geldiği için görülemedi |

Sonuç: 0x01, 0x02, 0x03, 0x05, 0x06–0x08 klavyede doğrulandı. Sabit renk "beyazımsı" görünürken renk baytları
`28 28 28` idi; klavye bu değeri kendi paletine göre yorumluyor olabilir (renk yazma testinde netleşecek).

## 17. Gerçek X68 tuş tablosu (2026-11-19, kullanıcı onayıyla `08` okundu, 2.4G, 15 × 24 bayt)

- Okuma oturumsuz (01/02 yok) çalıştı; 360 bayt = 120 yuva. Yedek: `docs/yedekler/x68-tus-tablosu-*.json`.
- **X68'de klavye tuşu türü `0x20`** (VGN HUB'daki diğer modellerde `0x10`): Esc = `20 00 29`, A = `20 00 04`,
  Sol Shift = `20 02 00`, Sağ Ctrl = `20 10 00`. **Fn = `A0 01 00`** (diğerlerinde `F0 FF 01`).
- Yuvalar satır satır: 16 Esc … 29 Backspace, 30 Insert, 32 Tab … 45 \, 46 Delete, 48 Caps … 61 Enter,
  62 PgUp, 63 PgDn, 64 Sol Shift … 77 Sağ Shift, 78 ↑, 80 Sol Ctrl, 81 Win, 82 Sol Alt, 85 Boşluk, 89 Sağ Alt,
  90 Fn, 92 Sağ Ctrl, 93 ←, 94 ↓, 95 →. Yuva 0–15, 31, 47, 76, 79, 91, 96–119 boş (`20 00 00`).
- Fazladan kodlar (fiziksel tuşu yok): 60 `32` (ISO #), 65 `64` (ISO \), 83 `91`, 84 `8B`, 86 `8A`, 87 `88`, 88 `90`
  (Japonca/Korece dil tuşları).
- Uygulama: `X68_FACTORY_TABLE` + `slotMapFromTable` ile 68 tuşun hepsi eşleniyor (test var).
- Medya tuşlarının X68 kodu (`0x30`?) hâlâ doğrulanmadı; tabloda medya tuşu yok.

## 18. İLK YAZMA TESTİ — değiştirmeden geri yazma (2026-11-19, kullanıcının açık onayıyla, kablolu)

Önce iki okuma (aynı), yedek `docs/yedekler/x68-ayar-blogu-yazma-oncesi-*.json`. Gönderilen tam olarak:

```
TX 04 01 00 01 00 00 00 00 | 0…            → YANIT aynı başlık (1 ms)   BAŞLA
TX 04 f4 0c 06 38 00 00 00 | blok[0..55]   → YANIT aynı başlık (3 ms)   AYAR YAZ 56 @0
TX 04 3e 08 06 08 38 00 00 | blok[56..63]  → YANIT aynı başlık (2 ms)   AYAR YAZ 8 @0x38
TX 04 02 00 02 00 00 00 00 | 0…            → YANIT aynı başlık (1 ms)   BİTİR
```

- Geri okuma (iki kez) önceki blokla **birebir aynı**. Yazma yolu (01 → 06 × 2 → 02, kablolu) X68'de **DOĞRULANDI**.
- 2.4G üzerinden yazma YAPILMAMALI: alıcıdan okunan blokta 0x20–0x3F gerçek değerleri vermiyor (saat/ekran alanları
  sıfır/ff geliyor); bu bloğu geri yazmak o alanları bozar. Yazma yalnızca kablolu okunan blokla yapılmalı.
- Sıradaki (ayrı onay): yalnızca rengi değiştirip geri almak.

## 19. Uygulamadan klavyeye yazma (2026-11-19, kullanıcı onayı: ayar bloğu yazmaları serbest)

- `src/device/x68Writer.js`: yalnızca boş 01/02 ve blok içi 06 paketleri (izin listesi + test). Yalnızca kablolu.
  İki okuma (aynı) → hedef blok (değişen alanlar) → yedek → 01, 06×2, 02 → geri okuma; 0x29 hariç birebir aynı olmalı.
- Gerçek klavyede denendi: sabit kırmızı (kullanıcı ışığı kırmızı gördü), Nefes + yeşil, ardından yedekten geri yükleme —
  hepsi doğrulandı.
- 2.4G yedeklerinden geri yüklemede yalnızca 0x00–0x1F yazılır (alıcı 0x20–0x3F'yi doğru vermiyor).
- Hâlâ YAZILMAYANLAR (ayrıca onay gerekir): tuş tablosu (09/27), makrolar (15), tuş tuş renkler (0B), ekran (21).

## 20. Saat eşitleme (2026-11-19, kablolu, doğrulandı)
`applyClock` ayar bloğunda 0x23–0x28'e BCD saniye/dakika/saat/gün kodu (Pazar=0)/gün/ay yazar; saniye ve dakika
klavyedekiyle aynıysa 1,1 sn beklenir (firmware RTC'yi yalnızca bunlar değişince günceller). Gerçek klavyede yazıldı,
geri okuma doğrulandı. Uygulama: üst çubukta "Saati eşitle"; kablo bağlanınca otomatik (Ayar).
