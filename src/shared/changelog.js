// Uygulama içi "Yenilikler" listesi (en yeni üstte). Kısa, sade Türkçe.

export const CHANGELOG = [
  {
    version: '0.6.0',
    date: '19.11.2026',
    title: 'Seçince klavyede',
    items: [
      'Kablo bağlıyken ışık ve klavye ayarları seçtiğin anda klavyeye yazılır (Ayar → "Hemen klavyeye uygula").',
      'Üst çubukta "Saati eşitle" düğmesi; klavye kabloyla bağlanınca saat kendiliğinden eşitlenir.',
      "Işık modları VGN HUB'daki resmi adlarıyla.",
      'Profil değiştirince ışık ve klavye ayarları klavyeye de uygulanır.',
    ],
  },
  {
    version: '0.5.0',
    date: '19.11.2026',
    title: 'Klavyeye yazma',
    items: [
      'Işık sayfasında "Klavyeye yaz": seçtiğin mod, renk, parlaklık, hız ve yön gerçek klavyeye yazılır.',
      'Cihaz sayfasında "Klavyeye yaz": açık profilin ışık ve klavye ayarları ya da kayıtlı bir yedek klavyeye yazılır.',
      'Her yazmadan önce yedek alınır, sonra klavyeden geri okunup doğrulanır. Yazma yalnızca kablo bağlıyken açıktır.',
      "Tuş tablosu klavyeden okundu: 68 tuşun yeri ve X68'in gerçek tuş kodları biliniyor.",
      'Fn kısayolları gerçek klavyede denendi ve uygulamadaki Fn katmanı düzeltildi.',
    ],
  },
  {
    version: '0.4.0',
    date: '19.11.2026',
    title: 'Sade, yeni arayüz',
    items: [
      'Arayüz baştan düzenlendi: düz paneller, yumuşak gölgeler, sakin başlıklar ve daha az açıklama metni.',
      'Yan menü ve başlık çubuğu sadeleşti; "Güvenli mod — yalnızca okuma" küçük bir not olarak üstte.',
      'Düğmeler, kaydırıcılar, anahtarlar ve seçim kutuları modern, tutarlı görünümde; dört temada da.',
      'Klavye modeli ve renkleri aynen korundu.',
    ],
  },
  {
    version: '0.3.0',
    date: '18.11.2026',
    title: 'Fotoğraftaki X68',
    items: [
      'Klavye modeli fotoğraflara birebir: tuş grupları arasında kasa rengi, Enter yanında çerçeveli ekran, biraz aşağıda ok tuşları.',
      'Back in the Game temasında sağ üst 4 tuşta simgeler ve space tuşunda renkli şeritler; Retro temada beyaz \\ tuşu.',
      'Daha yüksek, gölgeli tuş başlıkları; tuş yazıları tuş genişliğine göre boyutlanıyor.',
      'Ekranın Durum modu gerçek ana ekrana benziyor ve yeni profillerde varsayılan.',
      'Cihaz → Klavyeden oku: okunan ayarlar tek tıkla yeni profil olarak kaydedilebiliyor.',
      "Makrolar sayfasında X68 makro belleği kullanımı ve X68'de karşılığı olmayan adımlar için uyarı.",
      'İlk açılışta kısa bir hoş geldin penceresi; pencere gizliyken önizleme durur, işlemci daha az yorulur.',
    ],
  },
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
