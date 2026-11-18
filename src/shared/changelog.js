// Uygulama içi "Yenilikler" listesi (en yeni üstte). Kısa, sade Türkçe.

export const CHANGELOG = [
  {
    version: '0.2.0',
    date: '18.11.2026',
    title: 'Gerçek X68 ile tanışma',
    items: [
      'Klavyeden okuma: ışık ayarları, pil ve diğer ayarlar artık gerçek klavyeden okunabiliyor (Cihaz → Klavyeden oku). Yalnızca okuma yapılır, klavyede hiçbir şey değişmez.',
      'Işık efektleri artık X68\'in kendi 20 modu; her modda yalnızca klavyenin desteklediği ayarlar görünür. Yeni "Renkli mod", Normal/Ters yön, 5 kademe parlaklık.',
      'Klavye modeli gerçek X68\'e göre: sağ üstte Insert / PgUp / Delete / PgDn, ekran Enter\'ın sağında, yüksek tuş başlıkları.',
      'Temalar: Retro ve Back in the Game (X68\'in iki resmi renk düzeni) ile gece hâlleri.',
      'Üst çubukta gerçek klavye: bağlantı modu ve pil (tıklayınca okunur).',
      'Klavyeye yazma planı: profil yazılsaydı klavyede neyin değişeceği ve gönderilecek paketler gösterilir. Yazma şimdilik kilitli.',
      'Tuş atamalarında X68 kodu görünür; Fn katmanı X68\'e göre (F1–F12, Win kilidi, ışık tuşları).',
      "Ekran 160×96 (gerçek boyut), Enter'ın sağında; Durum ekranı gerçek ana ekrana benziyor (bağlantı, pil, saat, tarih, Caps, Win kilidi).",
      'Sistem tepsisi: pencere kapatılınca tepside çalışmaya devam eder.',
    ],
  },
  {
    version: '0.1.0',
    date: '18.11.2026',
    title: 'İlk sürüm',
    items: [
      'Işık, ekran, tuş atama, makro, profil ve ayar sayfaları (sahte cihaz üzerinde).',
      'Gerçek klavyenin salt-okunur algılanması.',
    ],
  },
];

export const LATEST_VERSION = CHANGELOG[0].version;
