// Scacchiera: disegno, clic o trascinamento per muovere, frecce, segni di classificazione.
import { casaDelRe } from './scacchi.js';

const URL_PEZZO = (col, t) => `https://cdn.jsdelivr.net/gh/lichess-org/lila@master/public/piece/cburnett/${col}${t.toUpperCase()}.svg`;
export const urlPezzo = URL_PEZZO;
const COLONNE = 'abcdefgh';

export class Scacchiera {
  /** opz.onMossa({from,to,promotion}) viene chiamata quando l'utente fa una mossa legale */
  constructor(el, opz = {}) {
    this.el = el;
    this.onMossa = opz.onMossa || (() => {});
    this.orient = 'w';
    this.ch = null;
    this.mobile = null; // colore che l'utente può muovere, o null
    this.ultima = null;
    this.frecce = [];
    this.segni = [];
    this.sel = null;
    this.trasc = null;
    el.addEventListener('pointerdown', e => this._giu(e));
    window.addEventListener('pointermove', e => this._muovi(e));
    window.addEventListener('pointerup', e => this._su(e));
  }

  imposta({ ch, orient, ultima, mobile, frecce, segni } = {}) {
    if (ch !== undefined) this.ch = ch;
    if (orient) this.orient = orient;
    if (ultima !== undefined) this.ultima = ultima;
    if (mobile !== undefined) this.mobile = mobile;
    if (frecce !== undefined) this.frecce = frecce;
    if (segni !== undefined) this.segni = segni;
    this.sel = null;
    this.disegna();
  }

  gira() { this.orient = this.orient === 'w' ? 'b' : 'w'; this.disegna(); }

  _casa(r, c) {
    return this.orient === 'w' ? COLONNE[c] + (8 - r) : COLONNE[7 - c] + (r + 1);
  }
  _rc(casa) {
    const f = COLONNE.indexOf(casa[0]), rk = +casa[1];
    return this.orient === 'w' ? [8 - rk, f] : [rk - 1, 7 - f];
  }

  _bersagli() {
    if (!this.sel || !this.ch) return [];
    return this.ch.moves({ square: this.sel, verbose: true });
  }

  disegna() {
    const el = this.el;
    el.innerHTML = '';
    if (!this.ch) return;
    const tav = this.ch.board();
    const bersagli = this._bersagli();
    const scacco = this.ch.inCheck() ? casaDelRe(this.ch, this.ch.turn()) : null;
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      const casa = this._casa(r, c);
      const f = COLONNE.indexOf(casa[0]), rk = +casa[1];
      const d = document.createElement('div');
      d.className = 'casa ' + ((f + rk) % 2 === 1 ? 'c' : 's');
      d.dataset.casa = casa;
      if (this.ultima && (this.ultima.from === casa || this.ultima.to === casa)) d.classList.add('ultima');
      if (this.sel === casa) d.classList.add('selez');
      if (scacco === casa) d.classList.add('scacco');
      if (c === 0) d.insertAdjacentHTML('beforeend', `<span class="coord r">${rk}</span>`);
      if (r === 7) d.insertAdjacentHTML('beforeend', `<span class="coord f">${casa[0]}</span>`);
      const p = tav[8 - rk][f];
      if (p && !(this.trasc && this.trasc.da === casa)) {
        const img = document.createElement('img');
        img.src = URL_PEZZO(p.color, p.type); img.alt = p.color + p.type; img.draggable = false;
        d.appendChild(img);
      }
      const b = bersagli.find(m => m.to === casa);
      if (b) d.insertAdjacentHTML('beforeend', p ? '<span class="anello"></span>' : '<span class="punto"></span>');
      const s = this.segni.find(x => x.casa === casa);
      if (s) d.insertAdjacentHTML('beforeend', `<span class="simbolo k-${s.classe}">${s.testo}</span>`);
      el.appendChild(d);
    }
    this._disegnaFrecce();
  }

  _disegnaFrecce() {
    if (!this.frecce.length) return;
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 8 8');
    svg.setAttribute('class', 'frecce');
    const defs = document.createElementNS(ns, 'defs');
    svg.appendChild(defs);
    this.frecce.forEach((fr, k) => {
      const id = 'pt' + k + Math.random().toString(36).slice(2, 7);
      const mk = document.createElementNS(ns, 'marker');
      mk.setAttribute('id', id); mk.setAttribute('markerWidth', '4'); mk.setAttribute('markerHeight', '4');
      mk.setAttribute('refX', '2.05'); mk.setAttribute('refY', '2'); mk.setAttribute('orient', 'auto');
      mk.innerHTML = `<path d="M0,0 L4,2 L0,4 z" fill="${fr.colore}"/>`;
      defs.appendChild(mk);
      const [r1, c1] = this._rc(fr.from), [r2, c2] = this._rc(fr.to);
      const x1 = c1 + .5, y1 = r1 + .5, x2 = c2 + .5, y2 = r2 + .5;
      const lung = Math.hypot(x2 - x1, y2 - y1), acc = .45;
      const ex = x2 - (x2 - x1) / lung * acc, ey = y2 - (y2 - y1) / lung * acc;
      const l = document.createElementNS(ns, 'line');
      l.setAttribute('x1', x1); l.setAttribute('y1', y1); l.setAttribute('x2', ex); l.setAttribute('y2', ey);
      l.setAttribute('stroke', fr.colore); l.setAttribute('stroke-width', '.17'); l.setAttribute('stroke-linecap', 'round');
      l.setAttribute('opacity', fr.opacita || '.8'); l.setAttribute('marker-end', `url(#${id})`);
      svg.appendChild(l);
    });
    this.el.appendChild(svg);
  }

  _casaDaPunto(x, y) {
    const r = this.el.getBoundingClientRect();
    if (x < r.left || y < r.top || x >= r.right || y >= r.bottom) return null;
    const c = Math.floor((x - r.left) / r.width * 8), rr = Math.floor((y - r.top) / r.height * 8);
    return this._casa(rr, c);
  }

  _mio(casa) {
    if (!this.ch || !this.mobile || this.ch.turn() !== this.mobile) return false;
    const p = this.ch.get(casa);
    return p && p.color === this.mobile;
  }

  _giu(e) {
    const casa = this._casaDaPunto(e.clientX, e.clientY);
    if (!casa) return;
    if (this.sel && this.sel !== casa && this._bersagli().some(m => m.to === casa)) {
      this._prova(this.sel, casa);
      return;
    }
    if (this._mio(casa)) {
      e.preventDefault();
      this.sel = casa;
      const p = this.ch.get(casa);
      const img = document.createElement('img');
      img.src = URL_PEZZO(p.color, p.type);
      const lato = this.el.getBoundingClientRect().width / 8;
      img.className = 'trascina'; img.style.width = img.style.height = lato + 'px';
      img.style.left = e.clientX - lato / 2 + 'px'; img.style.top = e.clientY - lato / 2 + 'px';
      this.trasc = { da: casa, img, lato, mosso: false };
      document.body.appendChild(img);
      this.disegna();
    } else if (this.sel) {
      this.sel = null; this.disegna();
    }
  }

  _muovi(e) {
    if (!this.trasc) return;
    this.trasc.mosso = true;
    this.trasc.img.style.left = e.clientX - this.trasc.lato / 2 + 'px';
    this.trasc.img.style.top = e.clientY - this.trasc.lato / 2 + 'px';
  }

  _su(e) {
    if (!this.trasc) return;
    const { da, img } = this.trasc;
    img.remove();
    this.trasc = null;
    const casa = this._casaDaPunto(e.clientX, e.clientY);
    if (casa && casa !== da && this._bersagli().some(m => m.to === casa)) this._prova(da, casa);
    else this.disegna();
  }

  async _prova(da, a) {
    const mosse = this.ch.moves({ square: da, verbose: true }).filter(m => m.to === a);
    if (!mosse.length) return;
    let promotion;
    if (mosse.some(m => m.promotion)) {
      promotion = await scegliPromozione(this.ch.turn());
      if (!promotion) { this.sel = null; this.disegna(); return; }
    }
    this.sel = null;
    this.onMossa({ from: da, to: a, promotion });
  }
}

function scegliPromozione(col) {
  return new Promise(ok => {
    const box = document.getElementById('promozione');
    box.innerHTML = '<div class="scelta">' + ['q', 'r', 'b', 'n'].map(t => `<img data-p="${t}" src="${URL_PEZZO(col, t)}">`).join('') + '</div>';
    box.classList.remove('nascosto');
    box.onclick = e => {
      box.classList.add('nascosto');
      ok(e.target.dataset && e.target.dataset.p ? e.target.dataset.p : null);
    };
  });
}

/** Barra della valutazione (percentuale di vittoria del Bianco) */
export function barra(elBianco, elTesto, vitt, testo, orient = 'w') {
  elBianco.style.height = vitt + '%';
  const contenitore = elBianco.parentElement;
  contenitore.style.transform = orient === 'b' ? 'rotate(180deg)' : '';
  elTesto.textContent = testo;
  elTesto.style.transform = orient === 'b' ? 'rotate(180deg)' : '';
  elTesto.classList.toggle('sopra', vitt < 50);
}
