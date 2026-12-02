# RetroKey Studio

VGN X68 (Windows'ta "SUBOR X68") klavyesi için resmi olmayan, retro temalı Windows masaüstü uygulaması.
Electron + saf HTML/CSS/JS. Son sürüm: **0.6.0** (19.11.2026). Proje şimdilik rafta.

## Neler yapıyor
- **Işık:** X68'in kendi 20 modu (VGN HUB adlarıyla), renk, renkli mod, parlaklık, hız, yön; kablo bağlıyken seçince klavyeye yazılır.
- **Klavyeden okuma:** ayar bloğu, pil, tuş tablosu (68 tuşun yeri).
- **Saat:** tek tıkla ya da kablo bağlanınca klavye saatini eşitleme.
- **Görünüm:** fotoğraflardaki X68'e benzeyen 3B klavye modeli; Retro ve Back in the Game temaları (+ gece hâlleri).
- Tuş atama, makro, ekran (160×96 resim/GIF), profiller — uygulamada çalışıyor; tuş atama/makro/ekran **klavyeye yazılmıyor**.
- Sistem tepsisi, Yenilikler penceresi.

## Güvenlik
- Firmware'e hiçbir zaman dokunulmaz.
- Klavyeye yalnızca 64 baytlık ayar bloğu yazılır (`01 → 06 × 2 → 02`), yalnızca kablolu bağlantıda,
  önce yedek alınıp sonra geri okunarak doğrulanır. Ayrıntılar: [CLAUDE.md](CLAUDE.md), [docs/PROTOKOL.md](docs/PROTOKOL.md).

## Çalıştırma
```
npm install      # Electron indirmesi uzun sürebilir
npm start        # geliştirme modu
npm test         # birim testleri
npm run dist     # dist/v<sürüm>/ altına kurulum + taşınabilir .exe
```

## Belgeler
- [docs/PROTOKOL.md](docs/PROTOKOL.md) — X68 USB/HID protokolü: ayar bloğu haritası, tuş tablosu, makro, saat, yazma testleri.
- [docs/ARASTIRMA.md](docs/ARASTIRMA.md) — klavye hakkında araştırma notları.
- [PLAN.md](PLAN.md) — yapılanlar ve kalanlar. [SABAH.md](SABAH.md) — gün gün notlar.

## Kalanlar (rafa kalkarken)
- Tuş tablosu yazma (`09`), makro yazma (`15`), tuş tuş renk (`0B`), ekran yükleme — riskli, denenmedi.
- Mod önizlemelerini klavyedeki gerçek görünümle eşleştirmek.

VGN veya SUBOR ile bağlantısı yoktur.
