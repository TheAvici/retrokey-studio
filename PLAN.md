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
- [ ] Koyu tema ve görsel cila
- [ ] Profil değişiminde yarım kalan makro kaydı / resim yüklemesinin yanlış profile yazılmasını önle

## Sonra (onay gerektirir)
- [ ] Gerçek klavyeden salt-okuma komutları (docs/PROTOKOL.md test planı, adım adım onayla)
- [ ] Gerçek cihaz sürücüsü: okunan profili arayüze yükleme
- [ ] Yazma: önce renk, sonra tuş atama, makro (her biri ayrı onay)
- [ ] Ekran protokolü (resmi sürücü trafiği yakalanmadan çözülemez)
