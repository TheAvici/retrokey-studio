# PLAN

## Faz 0 â€” HazÄ±rlÄ±k
- [x] Kurulu araÃ§larÄ± kontrol et (Node 24, Python 3.14, Git var; .NET SDK yok â†’ Electron seÃ§ildi)
- [x] BaÄŸlÄ± klavyeyi salt-okunur tanÄ± (VID 320F, PID 5055 "SUBOR X68", PID 5088 alÄ±cÄ±)
- [x] Ä°nternet araÅŸtÄ±rmasÄ± â†’ docs/ARASTIRMA.md
- [x] Alt ajanlar, CLAUDE.md, PLAN.md, git

## Faz 1 â€” Ã‡alÄ±ÅŸan basit sÃ¼rÃ¼m
- [x] package.json, Electron kurulumu
- [x] Cihaz katmanÄ±: deviceApi, mockDevice, layout, keycodes
- [x] Ana sÃ¼reÃ§ + preload (gÃ¼venli IPC)
- [x] ArayÃ¼z kabuÄŸu: kenar menÃ¼, Ã¼st durum Ã§ubuÄŸu, retro tema, klavye modeli
- [x] Birim testleri (mock cihaz, dÃ¼zen)
- [ ] Ä°lk .exe derlemesi

## Faz 2 â€” Ã–zellikler (mock Ã¼zerinde)
- [x] AydÄ±nlatma: efekt, hÄ±z, parlaklÄ±k, renk, yÃ¶n, canlÄ± Ã¶nizleme
- [x] TuÅŸ tuÅŸ renk boyama (fÄ±rÃ§a, seÃ§im, kova, damlalÄ±k, geri al)
- [x] Ekran: resim/GIF yÃ¼kleme, otomatik boyutlandÄ±rma, Ã¶nizleme, saat/tarih modlarÄ±
- [x] TuÅŸ atama: Temel + Fn katmanÄ±, tuÅŸ/medya/makro/devre dÄ±ÅŸÄ± eylemleri
- [x] Makrolar: kaydet, dÃ¼zenle, gecikme, tekrar modu, metinden makro, Ã¶nizleme
- [x] Profiller: kaydet, yÃ¼kle, yeniden adlandÄ±r, sil, Ã§oÄŸalt, dÄ±ÅŸa/iÃ§e aktar
- [x] Ayarlar: polling rate, uyku sÃ¼resi, debounce, Win kilidi, NKRO, tema
- [x] Cihaz sayfasÄ±: gerÃ§ek cihazÄ± salt-okunur keÅŸif, HID yetenek okuma, komut gÃ¼nlÃ¼ÄŸÃ¼
- [x] Protokol araÅŸtÄ±rmasÄ± â†’ docs/PROTOKOL.md + paket Ã¼reticisi (gÃ¶nderilmez)

## Faz 3 â€” Kalite
- [ ] Kod incelemesi ve dÃ¼zeltmeler
- [ ] Final .exe derlemesi (kurulum + taÅŸÄ±nabilir)
- [x] SABAH.md

## Sonra (onay gerektirir)
- [ ] GerÃ§ek klavyeden salt-okuma komutlarÄ± (docs/PROTOKOL.md test planÄ±, adÄ±m adÄ±m onayla)
- [ ] GerÃ§ek cihaz sÃ¼rÃ¼cÃ¼sÃ¼: okunan profili arayÃ¼ze yÃ¼kleme
- [ ] Yazma: Ã¶nce renk, sonra tuÅŸ atama, makro (her biri ayrÄ± onay)
- [ ] Ekran protokolÃ¼ (resmi sÃ¼rÃ¼cÃ¼ trafiÄŸi yakalanmadan Ã§Ã¶zÃ¼lemez)

