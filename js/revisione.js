// Analisi di una partita: valutazioni con Stockfish, classificazione delle mosse, precisione.
import { Chess, terminale, vittoriaPer, mattoPer, aUci, sanIt, sanDi, fase, descrivi } from './scacchi.js';
import { motore } from './motore.js';
import { spiega, commentoBreve, brillante } from './spiega.js';

export const CLASSI = {
  brillante: { nome: 'Brillante', segno: '!!' },
  migliore: { nome: 'Migliore', segno: '★' },
  ottima: { nome: 'Ottima', segno: '!' },
  buona: { nome: 'Buona', segno: '✓' },
  forzata: { nome: 'Forzata', segno: '□' },
  imprecisione: { nome: 'Imprecisione', segno: '?!' },
  errore: { nome: 'Errore', segno: '?' },
  grave: { nome: 'Errore grave', segno: '??' },
};
export const SBAGLIATE = ['imprecisione', 'errore', 'grave'];

export function caricaPgn(pgn) {
  const ch = new Chess();
  ch.loadPgn(pgn.trim());
  return ch;
}

/** Converte il punteggio del motore (punto di vista di chi muove) in valutazione compatta dal lato del Bianco */
function compatta(r, turno) {
  const s = turno === 'w' ? 1 : -1;
  return r.mate !== undefined ? { m: s * r.mate } : { c: s * (r.cp || 0) };
}

/** Valuta con Stockfish tutte le posizioni della partita. -> [{e, b, p}] (una per posizione, n mosse + 1) */
export async function analizzaPartita(pgn, profondita, avanzamento) {
  const ch = caricaPgn(pgn);
  const storia = ch.history({ verbose: true });
  const fens = storia.length ? [storia[0].before, ...storia.map(m => m.after)] : [ch.fen()];
  const eng = motore();
  const pos = [];
  for (let i = 0; i < fens.length; i++) {
    const c = new Chess(fens[i]);
    const fine = terminale(c);
    if (fine) { pos.push({ e: fine, b: null, p: [] }); }
    else {
      const r = await eng.analizza(fens[i], { profondita });
      pos.push({ e: compatta(r, c.turn()), b: r.best, p: (r.pv || []).slice(0, 8) });
    }
    if (avanzamento) avanzamento((i + 1) / fens.length);
  }
  return pos;
}

export function classifica(perdita, uci, best, unica, evPrima, evDopo, col) {
  if (unica) return 'forzata';
  if (uci === best) return 'migliore';
  let k = perdita < 2 ? 'ottima' : perdita < 5 ? 'buona' : perdita < 10 ? 'imprecisione' : perdita < 15 ? 'errore' : 'grave';
  // matto mancato: almeno "errore", a meno che si resti comunque vincenti di molto
  if (mattoPer(evPrima, col) && !mattoPer(evDopo, col)) {
    if (vittoriaPer(evDopo, col) < 90 && (k === 'ottima' || k === 'buona' || k === 'imprecisione')) k = 'errore';
    else if (k === 'ottima' || k === 'buona') k = 'imprecisione';
  }
  return k;
}

export function precisioneMossa(perdita) {
  return Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * perdita) - 3.1669));
}

function precisioneMedia(valori) {
  if (!valori.length) return null;
  const media = valori.reduce((a, b) => a + b, 0) / valori.length;
  const armonica = valori.length / valori.reduce((a, v) => a + 1 / Math.max(v, 1), 0);
  return (media + armonica) / 2;
}

/** Costruisce la revisione completa (mosse classificate e spiegate) dai dati salvati */
export function costruisciRevisione(pgn, pos, mioColore) {
  const ch = caricaPgn(pgn);
  const storia = ch.history({ verbose: true });
  const mosse = [];
  const prec = { w: [], b: [] };
  const conti = { w: {}, b: {} };
  storia.forEach((m, i) => {
    const col = m.color;
    const prima = pos[i], dopo = pos[i + 1];
    if (!prima || !dopo) return;
    const perdita = Math.max(0, vittoriaPer(prima.e, col) - vittoriaPer(dopo.e, col));
    const unica = new Chess(m.before).moves().length === 1;
    const uci = aUci(m);
    const classe = classifica(perdita, uci, prima.b, unica, prima.e, dopo.e, col);
    const bestSan = prima.b ? sanIt(sanDi(m.before, prima.b)) : '';
    const voce = {
      i, col, san: m.san, sanIt: sanIt(m.san), uci, from: m.from, to: m.to,
      fenPrima: m.before, fenDopo: m.after, numero: Math.floor(i / 2) + 1,
      evPrima: prima.e, evDopo: dopo.e, best: prima.b, bestSan, pvBest: prima.p, pvRisposta: dopo.p,
      perdita, classe, fase: fase(m.before),
      descr: descrivi(m.before, uci, 'pass'),
      meglioTesto: prima.b ? `<b>${descrivi(m.before, prima.b)}</b> <span class="nota">(${bestSan})</span>` : '',
    };
    if (SBAGLIATE.includes(classe)) {
      const s = spiega({ ...voce, mossa: m, mio: mioColore });
      voce.tipo = s.tipo; voce.righe = s.righe;
    } else {
      const b = (classe === 'migliore' || classe === 'ottima') ? brillante({ ...voce, mossa: m, mio: mioColore }) : null;
      if (b) { voce.classe = 'brillante'; voce.righe = b.righe; }
      else voce.righe = [commentoBreve(classe, voce.meglioTesto)];
    }
    if (classe !== 'forzata') prec[col].push(precisioneMossa(perdita));
    conti[col][voce.classe] = (conti[col][voce.classe] || 0) + 1;
    mosse.push(voce);
  });
  return {
    mosse, conti, mioColore,
    precisione: { w: precisioneMedia(prec.w), b: precisioneMedia(prec.b) },
    intestazioni: ch.getHeaders ? ch.getHeaders() : ch.header(),
    fenIniziale: storia.length ? storia[0].before : ch.fen(),
  };
}

/** Riassunto da salvare per le statistiche */
export function riassunto(rev) {
  const mio = rev.mioColore;
  const errori = rev.mosse.filter(m => m.col === mio && SBAGLIATE.includes(m.classe))
    .map(m => ({ i: m.i, classe: m.classe, tipo: m.tipo, fase: m.fase }));
  return { precisione: rev.precisione[mio], conti: rev.conti[mio], errori, mosse: rev.mosse.filter(m => m.col === mio).length };
}
