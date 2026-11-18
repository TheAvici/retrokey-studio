# Arayüz geliştirici notları

## Sayfa sözleşmesi
Her sayfa `src/renderer/pages/<id>.js` içinde varsayılan dışa aktarımdır:

```js
export default {
  id: 'lighting', title: 'Aydınlatma', short: 'Işık', icon: 'light', subtitle: '...',
  async mount(root, ctx) { /* root'u doldur */ return () => { /* temizlik */ }; },
  onKeyPointer(id, type, ev) {},   // ekrandaki klavyede tuşa basma/sürükleme ('down' | 'enter')
  onKeyHover(id) {},               // fare tuşun üstünde (null = ayrıldı)
  onPhysicalKey(id, ev) {},        // kullanıcı gerçek klavyede tuşa bastı (tarayıcı olayı)
};
```

`ctx`:
- `ctx.store` — `src/renderer/lib/store.js`. `store.profile` çalışma profili.
  Değişiklik: `store.update('lighting', (l) => { l.effect = 'wave'; })` → arayüz yenilenir, cihaza otomatik uygulanır.
  `store.subscribe(fn)` abonelik (fn(what)); mount içinde abone olursan temizlikte aboneliği kaldır.
- `ctx.kb` — `KeyboardView` (`components/keyboard.js`): `setSelected(ids)`, `setLegends(map|null)`,
  `setMode('select'|'paint'|'view')`, `flash(id)`, `screen` (ekran canvas'ı).
- `ctx.setLedOverride(fn|null)` — `fn(t)` 68 renklik dizi döndürür; null = canlı efekt önizlemesi.
- `ctx.api` — `window.vgn` (preload). Tüm çağrılar `{ok,data|error}` döndürür; `call()` ile aç.
- `ctx.navigate(id)` — başka sayfaya geç.

Sayfa değişince uygulama `ledOverride`, seçim, etiketler ve modu sıfırlar.

## Yardımcılar (`components/ui.js`)
`$`, `$$`, `h(html)`, `esc`, `toast(text, 'ok'|'warn'|'error'|'info')`, `call(promise)`,
`modal({title, body, buttons, onOpen})`, `confirmBox`, `promptBox`, `slider({...})`,
`segmented(options, value, onChange)`, `toggle(label, checked, onChange)`, `icon(name)`, `debounce`, `uid`.

## Stil
- Temel sınıflar: `.page-grid` + `.span-N` (12 sütun), `.card` + `h2`, `.btn` (`primary`, `dark`, `danger`, `ghost`, `sm`, `icon`),
  `.input`, `.tiles/.tile`, `.swatches`, `.list/.list-item`, `.badge`, `.label`, `.hint`, `.row`, `.lcd`.
- Renk belirteçleri `styles/theme.css` içinde (`--orange`, `--cream-*`, `--grey-*`, `--panel`, `--line`...).
  Koyu temayla uyumlu kalmak için bileşenlerde sabit krem/mürekkep yerine anlamsal belirteç kullan:
  `--surface/-hover/-ink` (düğme, segment, çip), `--field` (metin kutusu), `--sel-bg/-ink/-muted` (seçili öğe;
  koyu temada krem), `--track`, `--note-bg/-ink`, `--warm-bg`, `--accent-text`, `--danger-text`, `--overlay`.
  `--cream-*` doğrudan yalnızca tuş başlığı gibi "fiziksel" krem parçalarda kullanılır.
- Sayfaya özgü CSS yalnızca `styles/pages/<id>.css` içine yazılır; seçicileri `.pg-<id>` ile başlat.
- İkonlar `components/icons.js` (özgün SVG). Başka markadan ikon/görsel kopyalanmaz.

## Önizleme
Electron olmadan arayüz tarayıcıda açılabilir (sahte API `lib/devShim.js`):
`python -m http.server 5178 --directory <proje>` → http://localhost:5178/src/renderer/index.html
