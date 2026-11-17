// Ekran sayfası (yer tutucu)
export default {
  id: 'display', title: 'Ekran', short: 'Ekran', icon: 'screen', subtitle: 'Klavye ekranı: resim, GIF, saat ve tarih',
  async mount(root) {
    root.innerHTML = '<div class="card placeholder">Bu sayfa hazırlanıyor…</div>';
  },
};
