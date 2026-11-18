# VGN X68 Araştırma Notları

Not: Bazı sayfalar (vgnlab.com kılavuz/sürücü sayfaları 404, manuals.plus 403) açılamadı. Bilgilerin çoğu arama özetlerinden geliyor. Kesinlik her yerde belirtildi.

## Özet
- VGN X68, VGN ile Subor ortak üretimi 68 tuşlu (%65) kablosuz mekanik klavye. Üç modlu: USB-C kablolu, 2.4GHz, Bluetooth 5.0. Gasket yapı, hot-swap, küçük renkli ekran (TFT).
- Senin klavyen USB'de VID 0x320F, PID 0x5055 ("SUBOR X68") görünüyor. 0x320F = Evision çip ailesi. Aynı VID:PID başka Evision klavyelerinde de var (AEON Striker, Kreo Hive). Yani protokol büyük ihtimalle Evision protokolü.
- VIA/QMK desteği bulunamadı. Evision firmware'i kapalı kaynak, QMK değil (kesin değil ama güçlü ihtimal).
- Resmi sürücü: VGN'in X68'e özel Windows sürücüsü (vgnlab.com sürücü sayfası). Web sürücüsü (VGN WEB HUB) 2025 Haziran itibarıyla sadece A75'i destekliyor.
- Ekran protokolü hakkında kamuya açık bilgi bulunamadı. Çözünürlük tahmini bile güvenilir değil; cihazdan yakalama gerekir.

## Ürün özellikleri
- Düzen: 68 tuş, %65 (bir Amazon ilanı 61 diyor, büyük ihtimalle hata). Satır satır dizilim kaynaklarda yok. Standart 65% (ANSI/ISO bilinmiyor): üstte Esc-1..0-tire-eşittir-Backspace, ok tuşları sağ altta, sağ sütunda Del/PgUp/PgDn/End benzeri tuşlar. Bu TAHMİN, doğrulanmadı.
- Bağlantı: Kablolu Type-C, 2.4G alıcı, Bluetooth 5.0. Sol yandaki anahtarla mod seçilir. (vgnlab kılavuz özeti, mechkeys)
- Pil: 8000 mAh. Arka ışık kapalıyken ~40 gün, açıkken ~40 saat (mechkeys).
- Anahtarlar: Kailh Ice Cream Pro, Kailh Box çeşitleri (satıcı ilanları). Hot-swap, gasket.
- Tuş kapakları: PBT; Retro sürümde çift renk enjeksiyon + altı tuş dye-sub (kılavuz). Pakette "Back to Game / Retro" ek tuş kapakları var.
- RGB: Tam renk, 18 hazır efekt, parlaklık ve hız ayarı (mechkeys). Tuş başına RGB olup olmadığı doğrulanmadı. Yan ışık yok/bilinmiyor.
- Boyut: 346.8 x 113.8 x 42 mm, 874 g (tek ilan).
- Polling rate: Hiçbir kaynakta bulunamadı. Bilinmiyor. Evision tabanlı klavyelerde genelde 125/250/500/1000 Hz seçilebilir (varsayım).
- Döner düğme (knob): Bulunamadı, muhtemelen yok.
- Ekran: 1.06" renkli TFT (mechkeys). Gösterdiği: bağlantı durumu, pil, saat, Win tuşu kilidi, caps durumu. Özel resim/GIF desteği kaynaklarda belirtilmedi, ama sürücü "mini ekranı kontrol et" diyor.

## Retro renk paleti
Resmi renk adı/hex bulunamadı ("Retro" ve "Back to Game" adları geçiyor; Cyan Blueberry Ice Cream başka bir renk). Aşağıdaki hex'ler ürün fotoğraflarına bakılmadan, tipik retro (Commodore/Apple II benzeri bej-gri) tahminidir, UI için ÖNERİ:
- Arka plan krem/bej: #D8D0BC
- Yüzey açık gri: #B8B4A8
- Koyu gri (modifier tuşlar): #5E5E5E
- Metin koyu: #2B2B2B
- Vurgu turuncu/kırmızı (Esc/Enter): #E0662B
- Ek vurgu mavi-gri: #4C6A7A
Fotoğrafla doğrulanmadı; kullanıcı klavyesine bakıp ayarlamalı.

## Resmi sürücü
- X68'e özel sürücü: "VGN X68 Keyboard Driver Usage" https://vgnlab.com/blogs/news/vgn-x68-keyboard-driver-usage (açılamadı, arama özeti). İndirme VGN sürücü sayfasından (URL doğrulanamadı: vgnlab.com altında "Driver Download").
- Yapabildikleri (özet): aydınlatma efektleri, tuş atama, makro, klavye ayarları, mini ekran kontrolü. Efekt isimleri, profil sayısı, GIF yükleme sınırları bulunamadı.
- Uyarı: Antivirüs/Windows Güvenliği kurulum dosyasını karantinaya alabiliyor.
- VGN HUB 3.0 (S99, V98Pro, Dragonfly F1Pro için) ve VGN WEB HUB (sadece A75) ayrı ürünler; X68'i desteklediği doğrulanmadı.
- Daha önceki kullanıcı sürümleri: Windows, Mac/iOS, Linux uyumlu denmiş (yalnızca temel kullanım).

## VIA/QMK durumu
- VIA JSON, QMK veya Vial portu X68 için bulunamadı. Kesin ifade: "bulamadım", "yok" demek değil. Evision çipleri normalde özel firmware çalıştırır.
- Linux çekirdeğinde hid-evision sürücüsü var, sadece hatalı consumer raporlarını yok sayıyor. Çekirdek yaması, sürücünün özelleştirme yapılırken gerektiğini söylüyor.

## USB VID/PID ve protokol ipuçları
Yerel gerçek (senin makinen, koordinatörden):
- 0x320F:0x5055 "SUBOR X68" (kablolu). Arayüzler: MI_00 klavye; MI_01 (COL01-05: klavye, sistem kontrol, consumer, 2 vendor-defined); MI_02 vendor-defined.
- 0x320F:0x5088 "Wireless Gaming Keyboard" (muhtemelen 2.4G alıcı).
- Konfigürasyon büyük ihtimalle vendor-defined arayüzlerden (MI_02 veya MI_01 vendor koleksiyonları) yapılır; usage page/ID'leri HID descriptor'dan okunmalı.

Akraba projeler (VID 0x320F, Evision):
- AeonStrikerCLI (Rust, Codeberg): AEON Striker 75% için 320f:5055, EVision firmware. Aydınlatma 20 mod, tuş başına renk (4 banka), parlaklık/hız 0-4, polling rate, tuş atama, makro, profil. `re/` klasöründe protokol spec'i ve ham dump'lar var. Bu EN İYİ protokol kaynağı; içeriği okuyamadım. https://codeberg.org/SherLock707/AeonStrikerCLI
  - Önemli not: yazılım komutundan sonra klavye tuş basışlarını ikinci kanaldan bildiriyor (udev hwdb ile çözülmüş).
- OpenRGB PR #91: Evision Phoenix MK1 Elite (320f:5078), resmi yazılımın USB yakalamasından çıkarılmış HID protokolü. OpenRGB'nin Evision denetleyicisi buradan başlar. Protokol ayrıntıları okunamadı.
- OpenRGB issue 4831: "Evision Kreo Hive RGB" 320f:5055 (aynı PID).
- Rapor ID/paket formatı: DOĞRULANMADI. Önerim: AeonStrikerCLI re/ notlarını oku, ardından Wireshark+USBPcap ile resmi sürücü trafiğini yakala.
- Aynı marka ailesinde Rongyuan/Sinowealth/Compx iddiası: doğrulanmadı; 0x320F Evision gösteriyor.

## Ekran (display) bilgileri
- 1.06" TFT renkli (mechkeys, Subor sürümü). Çözünürlük: kaynaklarda YOK. (Bu boyutta yaygın panel 160x80 olabilir, TAHMİN.)
- Resim formatı (RGB565?), GIF kare sınırı: BULUNAMADI. Yakalama gerekir.

## Belirsizlikler
- Tam tuş düzeni, polling seçenekleri, efekt isimleri, retro renk hex'leri, ekran çözünürlüğü/formatı, VGN sürücü URL'si.
- X68 ile "SUBOR X68" aynı donanım mı: PID 0x5055'in aynı olması AEON Striker/Kreo Hive ile ortak Evision platformuna işaret ediyor, ama aynı protokol olduğu garanti değil.
- Web sürücü X68'i desteklemiyor görünüyor.

## Kaynaklar
- https://vgnlab.com/blogs/guides/x68-series-keyboard-user-manual (açılamadı, arama özeti)
- https://vgnlab.com/blogs/news/introduction-of-vgn-x68-keyboard
- https://vgnlab.com/blogs/news/vgn-x68-keyboard-driver-usage
- https://vgnlab.com/blogs/guides/how-to-use-vgn-web-hub-vgn-a75
- https://vgnlab.com/blogs/guides/vgn-hub-3-0-user-guide-step-by-step-tutorial
- https://mechkeys.com/blogs/news/vgn-x-subor-x68-three-mode-gaming-mechanical-keyboard-news
- https://ecommerce.datablitz.com.ph/products/vgn-x68-wireless-mechanical-gaming-keyboard-retro-ice-cream-pro-switch
- https://manuals.plus/asin/B0CPHPBNKM
- https://codeberg.org/SherLock707/AeonStrikerCLI
- https://gitlab.com/CalcProgrammer1/OpenRGB/-/issues/4831
- https://skwrus.duckdns.org/CalcProgrammer1/OpenRGB/pull/91
- https://lore.kernel.org/lkml/20230125211511.12266-1-lephilousophe@gmail.com/T/

## Ek: manuals.plus X68 kılavuz sayfası (2026-11-18, kullanıcının verdiği bağlantı)

https://manuals.plus/asin/B0CPHPBNKM — Genel/otomatik yazılmış görünüyor (68 tuşlu klavyeye "61 tuş" diyor,
marka "Generic", "Fn + R ya da benzeri" gibi belirsiz ifadeler). Güvenilirliği düşük; yalnızca ipucu olarak kullanıldı:
- Fn + \| ışık modu, Fn + ↑/↓ parlaklık, Fn + ←/→ hız ya da yön, Fn + Delete renk (sabit modlarda).
- Ekranın gösterdikleri: saat, pil, bağlantı türü (kablolu/2.4G/BT), büyük harf (Caps) durumu, Win kilidi.
- Kullanıcının bildikleri: Fn + sayılar F1–F12, Fn + Win Win kilidi, Fn + sağdaki 4 tuş ışık/renk.

## Ek: manuals.plus VGN X68 kılavuzu (2026-11-18, kullanıcının verdiği ikinci bağlantı)

https://manuals.plus/ae/1005007413345229 — Marka VGN, "68 tuş + ekran"; ilk sayfadan daha güvenilir.
- **Fn + Boşluk** arka ışık rengini değiştirir.
- Ekran: saat, pil, bağlantı (2.4G/kablolu/BT), büyük-küçük harf durumu, Win kilidi.
- Bağlantı anahtarı klavyenin **sol yanında**; Windows / macOS / Linux.
- Pil 8000 mAh: ışık kapalı ~40 gün, açık ~40 saat (günde 8 saat). **Hızlı şarj adaptörü kullanılmamalı.**
- Gasket yapı, tüm tuşlar hot-swap (3/5 pin), Kailh yuvası; anahtarlar "Ice Cream Pro" (lineer, 45 gf) ve
  "Blueberry Ice Cream Pro" (lineer, 40 gf).
- Tuş başlıkları PBT, orijinal yükseklik (satır yükseklikleri R4 9.2, R3 6.8, R2 5.5, R1 6.1 mm).
  "Retro" sürüm çift renk enjeksiyon, "Back in the game" beş yüzey süblimasyon.
- Boyut 346.8 × 113.8 × 42 mm, ağırlık 874 g.
