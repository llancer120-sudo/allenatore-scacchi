// Stockfish nel browser, scaricato da internet a ogni apertura (poi resta nella cache del browser).
// 1) Stockfish 18 "lite" (WebAssembly, veloce); 2) se non parte, Stockfish 10 (asm.js, più lento ma ovunque).
const SF18 = 'https://unpkg.com/stockfish@18.0.8/bin/stockfish-18-lite-single.js';
const SF18_WASM = 'https://unpkg.com/stockfish@18.0.8/bin/stockfish-18-lite-single.wasm';
const SF10 = 'https://cdn.jsdelivr.net/npm/stockfish.js@10.0.2/stockfish.js';

function creaWorker(script, hash = '') {
  const blob = new Blob([`importScripts('${script}');`], { type: 'application/javascript' });
  return new Worker(URL.createObjectURL(blob) + hash);
}

export class Motore {
  constructor() {
    this.ascolta = null;
    this.coda = Promise.resolve();
    this.abilitaAttuale = 20;
    this.nome = '';
    this.pronto = this._avvia();
  }

  _collega(w) {
    this.w = w;
    w.onmessage = e => { const r = typeof e.data === 'string' ? e.data : ''; if (this.ascolta) this.ascolta(r); };
  }

  async _avvia() {
    const prova = (w, ms) => new Promise((ok, no) => {
      this._collega(w);
      w.onerror = e => no(e);
      const t = setTimeout(() => no(new Error('tempo scaduto')), ms);
      this._attendi(['uci'], 'uciok').then(() => { clearTimeout(t); ok(); });
    });
    try {
      await prova(creaWorker(SF18, '#' + encodeURIComponent(SF18_WASM)), 30000);
      this.nome = 'Stockfish 18';
    } catch (e) {
      console.warn('Stockfish 18 non parte, uso Stockfish 10', e);
      try { this.w.terminate(); } catch {}
      await prova(creaWorker(SF10), 30000);
      this.nome = 'Stockfish 10';
    }
    this.w.onerror = e => console.error('motore', e);
    await this._attendi(['isready'], 'readyok');
  }

  _attendi(comandi, fine) {
    return new Promise(ok => {
      this.ascolta = r => { if (r.startsWith(fine)) { this.ascolta = null; ok(); } };
      comandi.forEach(c => this.w.postMessage(c));
    });
  }

  /** Analizza una posizione. Il punteggio è dal punto di vista di chi deve muovere.
   *  opz: {profondita, abilita (0-20), tempo (ms)} -> {cp|mate, best, pv[], profondita} */
  analizza(fen, opz = {}) {
    const lavoro = this.coda.then(() => this.pronto).then(() => this._analizza(fen, opz));
    this.coda = lavoro.catch(() => {});
    return lavoro;
  }

  async _analizza(fen, { profondita = 13, abilita = 20, tempo = 0 }) {
    if (abilita !== this.abilitaAttuale) {
      this.w.postMessage(`setoption name Skill Level value ${abilita}`);
      this.abilitaAttuale = abilita;
      await this._attendi(['isready'], 'readyok');
    }
    return new Promise(ok => {
      let ultimo = { cp: 0, pv: [], profondita: 0 };
      this.ascolta = r => {
        if (r.startsWith('info') && r.includes(' pv ') && !/ multipv [2-9]/.test(r)) {
          const d = r.match(/ depth (\d+)/), cp = r.match(/ score cp (-?\d+)/), mt = r.match(/ score mate (-?\d+)/);
          const pv = r.split(' pv ')[1].trim().split(/\s+/);
          if (/ (upper|lower)bound/.test(r)) return;
          ultimo = { profondita: d ? +d[1] : 0, pv };
          if (mt) ultimo.mate = +mt[1]; else if (cp) ultimo.cp = +cp[1];
        } else if (r.startsWith('bestmove')) {
          this.ascolta = null;
          const best = r.split(/\s+/)[1];
          ultimo.best = best && best !== '(none)' ? best : (ultimo.pv[0] || null);
          if (ultimo.best && ultimo.pv[0] !== ultimo.best) ultimo.pv = [ultimo.best];
          ok(ultimo);
        }
      };
      this.w.postMessage('position fen ' + fen);
      this.w.postMessage(tempo ? `go depth ${profondita} movetime ${tempo}` : `go depth ${profondita}`);
    });
  }

  ferma() { this.w.postMessage('stop'); }
}

let istanza = null;
export function motore() { return istanza || (istanza = new Motore()); }
