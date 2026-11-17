# PLAN

## Faz 0 — Hazırlık
- [x] Kurulu araçları kontrol et (Node 24, Python 3.14, Git var; .NET SDK yok → Electron seçildi)
- [x] Bağlı klavyeyi salt-okunur tanı (VID 320F, PID 5055 "SUBOR X68", PID 5088 alıcı)
- [ ] İnternet araştırması → docs/ARASTIRMA.md
- [x] Alt ajanlar, CLAUDE.md, PLAN.md, git

## Faz 1 — Çalışan basit sürüm
- [ ] package.json, Electron kurulumu
- [ ] Cihaz katmanı: deviceApi, mockDevice, layout, keycodes
- [ ] Ana süreç + preload (güvenli IPC)
- [ ] Arayüz kabuğu: kenar menü, üst durum çubuğu, retro tema, klavye modeli
- [ ] Birim testleri (mock cihaz, düzen)
- [ ] İlk .exe derlemesi

## Faz 2 — Özellikler (mock üzerinde)
- [ ] Aydınlatma: efekt, hız, parlaklık, renk, yön, canlı önizleme
- [ ] Tuş tuş renk boyama (fırça, kova, seçim)
- [ ] Ekran: resim/GIF yükleme, otomatik boyutlandırma, önizleme, saat/tarih modları
- [ ] Tuş atama: Temel + Fn katmanı, tuş/medya/makro/devre dışı eylemleri
- [ ] Makrolar: kaydet, düzenle, gecikme, tekrar modu
- [ ] Profiller: kaydet, yükle, yeniden adlandır, sil, dışa/içe aktar
- [ ] Ayarlar: polling rate, uyku süresi, debounce, Win kilidi, bağlantı modu, pil
- [ ] Cihaz sayfası: gerçek cihazı salt-okunur keşif, HID tanımlayıcı çözümleme

## Faz 3 — Kalite
- [ ] Kod incelemesi ve düzeltmeler
- [ ] Testleri genişlet
- [ ] Final .exe derlemesi (kurulum + taşınabilir)
- [ ] SABAH.md
