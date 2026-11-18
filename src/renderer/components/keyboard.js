// Ekrandaki klavye modeli: tıklanabilir tuşlar, LED renkleri, etiketler, ekran modülü.
import { KEYS, LAYOUT_WIDTH, DRAW_HEIGHT, SCREEN_SLOT } from '../../shared/layout.js';

/**
 * Sağ üstteki 4 tuşun özgün simgeleri (Back in the Game temasında yazı yerine görünür).
 * Ürün fotoğrafındaki fikirle aynı: küp, sayfa, çöp kutusu, not kâğıdı. Çizimler bu uygulamaya aittir.
 */
const NAV_ICONS = {
  ins: '<svg viewBox="0 0 24 24"><path d="M12 3.2l7.6 4.2v8.9L12 20.6l-7.6-4.3V7.4z" fill="#ff8fbf" stroke="#2a1b55" stroke-width="1.4" stroke-linejoin="round"/><path d="M4.4 7.4L12 11.7l7.6-4.3M12 11.7v8.9" fill="none" stroke="#2a1b55" stroke-width="1.4" stroke-linejoin="round"/><path d="M12 3.2l7.6 4.2L12 11.7 4.4 7.4z" fill="#fff4fa" stroke="#2a1b55" stroke-width="1.4" stroke-linejoin="round"/></svg>',
  pgup: '<svg viewBox="0 0 24 24"><path d="M6 3.5h8.5l4 4v13H6z" fill="#ff8fbf" stroke="#2a1b55" stroke-width="1.4" stroke-linejoin="round"/><path d="M14.5 3.5v4h4" fill="#fff4fa" stroke="#2a1b55" stroke-width="1.4" stroke-linejoin="round"/><path d="M9 12.5h6M9 15.5h6M9 18h4" stroke="#2a1b55" stroke-width="1.3" stroke-linecap="round"/></svg>',
  del: '<svg viewBox="0 0 24 24"><path d="M5 6.5h14" stroke="#2a1b55" stroke-width="1.5" stroke-linecap="round"/><path d="M9.5 6.5V4.2h5v2.3" fill="none" stroke="#2a1b55" stroke-width="1.4" stroke-linejoin="round"/><path d="M6.5 6.5l1 14h9l1-14z" fill="#fff4fa" stroke="#2a1b55" stroke-width="1.4" stroke-linejoin="round"/><path d="M10 9.5v8M12 9.5v8M14 9.5v8" stroke="#ff6fae" stroke-width="1.4" stroke-linecap="round"/></svg>',
  pgdn: '<svg viewBox="0 0 24 24"><path d="M4.5 4.5h15v10.5l-4.5 4.5H4.5z" fill="#ff8fbf" stroke="#2a1b55" stroke-width="1.4" stroke-linejoin="round"/><path d="M19.5 15h-4.5v4.5" fill="#fff4fa" stroke="#2a1b55" stroke-width="1.4" stroke-linejoin="round"/><circle cx="9" cy="9.5" r="1.2" fill="#2a1b55"/><path d="M8 13.5h5" stroke="#2a1b55" stroke-width="1.3" stroke-linecap="round"/></svg>',
};

/** Etiketin tuşa sığacak yazı boyutu (u cinsinden). Tek karakter büyük, kelimeler tuş genişliğine göre. */
function legendSize(text, w) {
  const n = [...text].length;
  if (n <= 1) return 0.27;
  return Math.max(0.13, Math.min(0.205, (w * 0.64) / (n * 0.6)));
}

export class KeyboardView {
  /**
   * @param {HTMLElement} host
   * @param {{onKeyPointer?:(id:string,type:'down'|'enter',ev:PointerEvent)=>void, onKeyHover?:(id:string|null)=>void}} opts
   */
  constructor(host, opts = {}) {
    this.host = host;
    this.opts = opts;
    this.els = new Map();
    this.selected = new Set();
    this.dragging = false;
    this.#build();
  }

  #build() {
    const kb = document.createElement('div');
    kb.className = 'kb';
    kb.style.setProperty('--cols', LAYOUT_WIDTH);
    kb.style.setProperty('--rows', DRAW_HEIGHT);
    kb.innerHTML = `
      <div class="kb-top">
        <div class="kb-leds" aria-label="Durum ışıkları">
          <span class="kb-led" data-led="caps"><i></i>CAPS</span>
          <span class="kb-led" data-led="win"><i></i>WIN</span>
          <span class="kb-led on" data-led="pwr"><i></i>PWR</span>
        </div>
        <div class="kb-plate-text">X68 · 68 KEYS · TRI-MODE</div>
      </div>
      <div class="kb-deck"></div>`;
    const deck = kb.querySelector('.kb-deck');
    for (const k of KEYS) {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = `key k-${k.kind}${k.tone ? ` tone-${k.tone}` : ''}`;
      el.dataset.id = k.id;
      el.style.setProperty('--x', k.x);
      el.style.setProperty('--y', k.y + (k.dy || 0));
      el.style.setProperty('--w', k.w);
      el.setAttribute('aria-label', k.label || 'Boşluk');
      el.innerHTML = `<span class="cap">${NAV_ICONS[k.id] ? `<span class="ico" aria-hidden="true">${NAV_ICONS[k.id]}</span>` : ''}<span class="legend"><span class="main"></span><span class="sub"></span></span><span class="tag"></span></span>`;
      el.dataset.w = k.w;
      this.#setLegend(el, { main: k.label, sub: k.sub || '' });
      el.addEventListener('pointerdown', (ev) => {
        if (ev.button !== 0) return;
        this.dragging = true;
        this.opts.onKeyPointer?.(k.id, 'down', ev);
      });
      el.addEventListener('pointerenter', (ev) => {
        this.opts.onKeyHover?.(k.id);
        if (this.dragging && ev.buttons & 1) this.opts.onKeyPointer?.(k.id, 'enter', ev);
      });
      el.addEventListener('pointerleave', () => this.opts.onKeyHover?.(null));
      deck.appendChild(el);
      this.els.set(k.id, el);
    }
    // Klavyenin 1.06" ekranı: gerçek klavyede olduğu gibi Enter'ın sağında
    const scr = document.createElement('div');
    scr.className = 'kb-screen';
    scr.title = 'Klavye ekranı (önizleme)';
    scr.style.setProperty('--x', SCREEN_SLOT.x);
    scr.style.setProperty('--y', SCREEN_SLOT.y);
    scr.style.setProperty('--w', SCREEN_SLOT.w);
    scr.innerHTML = '<span class="kb-bezel"><canvas width="160" height="96"></canvas></span>';
    deck.appendChild(scr);
    window.addEventListener('pointerup', () => { this.dragging = false; });
    this.root = kb;
    this.screen = kb.querySelector('.kb-screen canvas');
    this.host.appendChild(kb);
  }

  #setLegend(el, { main = '', sub = '', tag = '' }) {
    el.querySelector('.main').textContent = main;
    el.querySelector('.sub').textContent = sub;
    const t = el.querySelector('.tag');
    t.textContent = tag;
    t.hidden = !tag;
    el.style.setProperty('--fs', legendSize(main, +el.dataset.w || 1));
    el.classList.toggle('word', [...main].length > 1);
    // varsayılan etiket gösteriliyorsa simge (varsa) yazının yerine geçebilir
    el.classList.toggle('deflegend', !tag && main === (KEYS.find((k) => k.id === el.dataset.id)?.label ?? main));
  }

  /** @param {Record<string,{main?:string,sub?:string,tag?:string,changed?:boolean}>|null} map null = varsayılan etiketler */
  setLegends(map) {
    for (const k of KEYS) {
      const el = this.els.get(k.id);
      const v = map?.[k.id];
      this.#setLegend(el, v ? { main: v.main ?? k.label, sub: v.sub ?? '', tag: v.tag ?? '' } : { main: k.label, sub: k.sub || '' });
      el.classList.toggle('changed', !!v?.changed);
    }
  }

  /** @param {string[]} colors KEYS sırasıyla hex renkler */
  setLedColors(colors) {
    const last = (this.lastColors ||= []);
    KEYS.forEach((k, i) => {
      const c = colors[i] || '#000000';
      if (last[i] === c) return; // değişmeyen tuşa dokunma (gereksiz yeniden çizimi önler)
      last[i] = c;
      this.els.get(k.id).style.setProperty('--led', c);
    });
  }

  setSelected(ids) {
    this.selected = new Set(ids);
    for (const [id, el] of this.els) el.classList.toggle('sel', this.selected.has(id));
  }

  /** 'select' | 'paint' | 'view' — imleç ve vurgulama davranışı */
  setMode(mode) { this.root.dataset.mode = mode; }

  setIndicators({ caps, win } = {}) {
    this.root.querySelector('[data-led=caps]').classList.toggle('on', !!caps);
    this.root.querySelector('[data-led=win]').classList.toggle('on', !!win);
  }

  flash(id) {
    const el = this.els.get(id);
    if (!el) return;
    el.classList.remove('press');
    void el.offsetWidth;
    el.classList.add('press');
  }
}
