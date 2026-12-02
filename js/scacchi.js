// Funzioni di base: regole (chess.js), valutazioni, nomi in italiano.
import { Chess } from 'https://cdn.jsdelivr.net/npm/chess.js@1.0.0/+esm';
export { Chess };

export const VALORE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
export const NOME = { p: 'pedone', n: 'cavallo', b: 'alfiere', r: 'torre', q: 'donna', k: 're' };
export const ART = { p: 'il pedone', n: 'il cavallo', b: "l'alfiere", r: 'la torre', q: 'la donna', k: 'il re' };
const LETTERA_IT = { N: 'C', B: 'A', R: 'T', Q: 'D', K: 'R' };

/** SAN inglese -> notazione italiana (Cf3, Axe5, Dd1, Tc8, Re2, e8=D) */
export function sanIt(san) {
  if (!san) return '';
  return san.replace(/^[NBRQK]/, l => LETTERA_IT[l]).replace(/=([NBRQ])/, (_, l) => '=' + LETTERA_IT[l]);
}

/** Probabilità di vittoria del Bianco (0-100) dai centesimi di pedone (formula di Lichess). */
export function vittoriaDaCp(cp) {
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

/** Valutazione compatta (sempre dal punto di vista del Bianco):
 *  {c: centesimi} | {m: matto in n, positivo = matto del Bianco} | {t: 'w'|'b'|'d'} posizione finita */
export function vittoria(ev) {
  if (!ev) return 50;
  if (ev.t) return ev.t === 'w' ? 100 : ev.t === 'b' ? 0 : 50;
  if (ev.m !== undefined) return ev.m > 0 ? 100 : 0;
  return vittoriaDaCp(Math.max(-2000, Math.min(2000, ev.c)));
}

/** Vittoria (0-100) dal punto di vista di chi muove con il colore col */
export function vittoriaPer(ev, col) { const v = vittoria(ev); return col === 'w' ? v : 100 - v; }

/** Matto in n per il colore col? (n>0) altrimenti 0 */
export function mattoPer(ev, col) {
  if (!ev || ev.m === undefined) return 0;
  return col === 'w' ? (ev.m > 0 ? ev.m : 0) : (ev.m < 0 ? -ev.m : 0);
}

export function testoValutazione(ev) {
  if (!ev) return '';
  if (ev.t) return ev.t === 'd' ? '½' : ev.t === 'w' ? '1-0' : '0-1';
  if (ev.m !== undefined) return (ev.m > 0 ? '#' : '#-') + Math.abs(ev.m);
  const v = ev.c / 100;
  return (v > 0 ? '+' : '') + v.toFixed(1);
}

/** Posizione finita? Restituisce la valutazione terminale o null */
export function terminale(ch) {
  if (ch.isCheckmate()) return { t: ch.turn() === 'w' ? 'b' : 'w' };
  if (ch.isStalemate() || ch.isInsufficientMaterial()) return { t: 'd' };
  return null;
}

export function daUci(uci) {
  return { from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.length > 4 ? uci[4] : undefined };
}
export function aUci(m) { return m.from + m.to + (m.promotion || ''); }

/** Gioca una mossa UCI su una copia; restituisce la mossa (verbose) o null */
export function giocaUci(ch, uci) {
  try { return ch.move(daUci(uci)); } catch { return null; }
}

export function sanDi(fen, uci) {
  const ch = new Chess(fen);
  const m = giocaUci(ch, uci);
  return m ? m.san : uci;
}

/** Linea del motore in notazione italiana, con i numeri di mossa */
export function lineaIt(fen, pv, quante = 5) {
  const ch = new Chess(fen);
  const parti = [];
  for (const uci of (pv || []).slice(0, quante)) {
    const col = ch.turn(), num = ch.moveNumber();
    const m = giocaUci(ch, uci);
    if (!m) break;
    if (col === 'w') parti.push(`${num}. ${sanIt(m.san)}`);
    else parti.push(parti.length ? sanIt(m.san) : `${num}… ${sanIt(m.san)}`);
  }
  return parti.join(' ');
}

// ---- mosse spiegate a parole ("sposta il cavallo da g1 a f3") ----
const VERBI = {
  sposta: ['spostare', 'sposti', 'sposta', 'spostato'],
  prende: ['prendere', 'prendi', 'prende', 'preso'],
  arrocca: ['arroccare', 'arrocchi', 'arrocca', 'arroccato'],
  promuove: ['promuovere', 'promuovi', 'promuove', 'promosso'],
  da: ['dare', 'dai', 'dà', 'dato'],
};
const FORME = { inf: 0, tu: 1, lui: 2, pass: 3 };

/** forma: 'inf' (spostare…), 'tu' (sposti…), 'lui' (sposta…), 'pass' (spostato…) */
export function descrivi(fen, uci, forma = 'inf') {
  if (!uci) return '';
  const ch = new Chess(fen);
  const m = giocaUci(ch, uci);
  if (!m) return uci;
  const v = k => VERBI[k][FORME[forma]];
  let t;
  if (m.flags.includes('k')) t = `${v('arrocca')} corto, con il re in ${m.to} al riparo dietro i pedoni`;
  else if (m.flags.includes('q')) t = `${v('arrocca')} lungo, con il re in ${m.to}`;
  else if (m.promotion) t = `${v('promuove')} il pedone a ${NOME[m.promotion]} in ${m.to}` + (m.captured ? `, prendendo ${ART[m.captured]}` : '');
  else if (m.captured) t = `${v('prende')} ${ART[m.captured]} in ${m.to} con ${ART[m.piece]} da ${m.from}`;
  else t = `${v('sposta')} ${ART[m.piece]} da ${m.from} a ${m.to}`;
  if (ch.isCheckmate()) t += ` e ${v('da')} scacco matto`;
  else if (ch.inCheck()) t += ` e ${v('da')} scacco`;
  return t;
}

/** Linea del motore spiegata passo per passo (HTML). mio = colore del giocatore, per scrivere "Tu" */
export function lineaParole(fen, pv, quante = 4, mio = null) {
  const ch = new Chess(fen);
  const passi = [], usate = [];
  for (const uci of (pv || []).slice(0, quante)) {
    const col = ch.turn();
    const tu = mio && col === mio;
    const chi = mio ? (tu ? 'Tu' : "L'avversario") : (col === 'w' ? 'Il Bianco' : 'Il Nero');
    const d = descrivi(ch.fen(), uci, tu ? 'tu' : 'lui');
    const m = giocaUci(ch, uci);
    if (!m) break;
    passi.push(`${chi} ${d} <span class="nota">(${sanIt(m.san)})</span>`);
    usate.push(uci);
  }
  // data-fen e data-pv servono al pulsante "Guarda sulla scacchiera" della revisione
  return passi.length ? `<ol class="linea" data-fen="${fen}" data-pv="${usate.join(' ')}">` + passi.map(p => `<li>${p}</li>`).join('') + '</ol>' : '';
}

/** Materiale (in pedoni) del Bianco meno quello del Nero */
export function bilancio(ch) {
  let s = 0;
  for (const riga of ch.board()) for (const p of riga) if (p) s += (p.color === 'w' ? 1 : -1) * VALORE[p.type];
  return s;
}

/** Fase della partita: apertura, mediogioco o finale */
export function fase(fen) {
  const ch = new Chess(fen);
  const pezzi = { w: 0, b: 0 };
  let donne = 0;
  for (const riga of ch.board()) for (const p of riga) {
    if (!p || p.type === 'p' || p.type === 'k') continue;
    pezzi[p.color] += VALORE[p.type];
    if (p.type === 'q') donne++;
  }
  if ((pezzi.w <= 13 && pezzi.b <= 13) || (donne === 0 && pezzi.w + pezzi.b <= 20)) return 'finale';
  if (ch.moveNumber() <= 12) return 'apertura';
  return 'mediogioco';
}

export function casaDelRe(ch, col) {
  const b = ch.board();
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
    const p = b[r][f];
    if (p && p.type === 'k' && p.color === col) return 'abcdefgh'[f] + (8 - r);
  }
  return null;
}
