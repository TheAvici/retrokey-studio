// Ekrandaki klavye modeli: tıklanabilir tuşlar, LED renkleri, etiketler, ekran modülü.
import { KEYS, LAYOUT_WIDTH, DRAW_HEIGHT, SCREEN_SLOT } from '../../shared/layout.js';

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
      el.innerHTML = `<span class="cap"><span class="legend"><span class="main"></span><span class="sub"></span></span><span class="tag"></span></span>`;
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
    el.classList.toggle('long', main.length > 4);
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
