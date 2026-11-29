// Spiegazioni degli errori con regole fisse (niente AI): materiale perso, tattiche mancate, matti.
import { Chess, VALORE, ART, NOME, sanIt, sanDi, lineaIt, giocaUci, bilancio, mattoPer, vittoriaPer, testoValutazione } from './scacchi.js';

/** Segue una linea del motore e restituisce i bilanci di materiale (punto di vista di col) e i pezzi catturati */
function segui(fen, pv, col, plies) {
  const ch = new Chess(fen);
  const segno = col === 'w' ? 1 : -1;
  const bil = [segno * bilancio(ch)];
  const presi = []; // {ply, chi, pezzo, casa}
  for (const uci of (pv || []).slice(0, plies)) {
    const m = giocaUci(ch, uci);
    if (!m) break;
    if (m.captured) presi.push({ ply: bil.length, chi: m.color, pezzo: m.captured, casa: m.to, san: m.san });
    if (m.promotion) presi.push({ ply: bil.length, chi: m.color, promo: m.promotion });
    bil.push(segno * bilancio(ch));
  }
  return { bil, presi };
}

function piuPrezioso(lista) {
  return lista.filter(p => p.pezzo).sort((a, b) => VALORE[b.pezzo] - VALORE[a.pezzo])[0];
}

/** Valore "assestato" dopo uno scambio: guarda le posizioni dopo la risposta di chi ha mosso per ultimo */
function assestato(bil, pari) {
  // pari=true: contano gli indici pari (dopo una coppia di mosse); altrimenti dispari
  const idx = [];
  for (let i = pari ? 2 : 1; i < bil.length && i <= (pari ? 4 : 5); i += 2) idx.push(i);
  if (!idx.length) return bil[bil.length - 1];
  return bil[idx[idx.length - 1]];
}

/**
 * d: {fenPrima, fenDopo, mossa (verbose), col, best, pvBest, pvRisposta, evPrima, evDopo, classe}
 * -> {tipo, titolo, righe[]}
 */
export function spiega(d) {
  const { fenPrima, fenDopo, mossa, col, best, pvBest = [], pvRisposta = [], evPrima, evDopo } = d;
  const avv = col === 'w' ? 'b' : 'w';
  const bestSan = best ? sanIt(sanDi(fenPrima, best)) : '';
  const tua = sanIt(mossa.san);
  const rispSan = pvRisposta[0] ? sanIt(sanDi(fenDopo, pvRisposta[0])) : '';
  const righe = [];
  let tipo = 'posizionale';

  const mattoMio = mattoPer(evPrima, col), mattoMioDopo = mattoPer(evDopo, col);
  const mattoSuo = mattoPer(evDopo, avv), mattoSuoPrima = mattoPer(evPrima, avv);

  // materiale perso dopo la mossa (linea dell'avversario) e materiale che si poteva vincere (linea migliore)
  // Confronto alla pari: materiale dopo la linea dell'avversario contro materiale dopo la linea migliore.
  // Così un pezzo già perso prima della mossa non viene contato come errore di questa mossa.
  const dopo = segui(fenDopo, pvRisposta, col, 4);
  const meglio = segui(fenPrima, pvBest, col, 5);
  const finDopo = assestato(dopo.bil, true), finMeglio = assestato(meglio.bil, false);
  const differenza = finMeglio - finDopo;
  const perso = differenza >= 2 && finDopo <= meglio.bil[0] - 2 ? differenza : 0;
  const vinto = differenza >= 2 && !perso ? differenza : 0;

  if (mattoMio && !mattoMioDopo) {
    tipo = 'matto-mancato';
    righe.push(`Avevi uno <b>scacco matto in ${mattoMio}</b>! Cominciava con <b>${bestSan}</b>.`);
    righe.push(`La sequenza: ${lineaIt(fenPrima, pvBest, mattoMio * 2 - 1)}.`);
  } else if (mattoSuo && !mattoSuoPrima) {
    tipo = 'matto-subito';
    righe.push(`Dopo ${tua} l'avversario ha <b>scacco matto in ${mattoSuo}</b>, a partire da <b>${rispSan}</b>.`);
    righe.push(`La sequenza: ${lineaIt(fenDopo, pvRisposta, mattoSuo * 2 - 1)}.`);
    righe.push(`Il tuo re era in pericolo: prima di muovere guarda sempre tutti gli scacchi che può dare l'avversario.`);
  } else if (perso >= 2) {
    tipo = 'pezzo-perso';
    const suo = piuPrezioso(dopo.presi.filter(p => p.chi === avv));
    const primo = pvRisposta[0] ? new Chess(fenDopo).moves({ verbose: true }).find(m => m.from + m.to === pvRisposta[0].slice(0, 4)) : null;
    if (primo && primo.to === mossa.to && primo.captured) {
      righe.push(`${ART[mossa.piece][0].toUpperCase() + ART[mossa.piece].slice(1)} che hai mosso in ${mossa.to} <b>non è protetto abbastanza</b>: l'avversario lo prende con <b>${rispSan}</b>.`);
    } else if (suo) {
      righe.push(`Dopo questa mossa <b>perdi ${ART[suo.pezzo]}</b>: l'avversario gioca <b>${rispSan}</b>.`);
    } else {
      righe.push(`Dopo questa mossa perdi materiale (circa ${Math.round(perso)} pedoni): l'avversario gioca <b>${rispSan}</b>.`);
    }
    righe.push(`Come continua: ${lineaIt(fenDopo, pvRisposta, 4)}.`);
    righe.push(`Prima di muovere chiediti: "dopo la mia mossa, cosa può catturare l'avversario?"`);
  } else if (vinto >= 2) {
    tipo = 'tattica-mancata';
    const preso = piuPrezioso(meglio.presi.filter(p => p.chi === col));
    const bestMossa = new Chess(fenPrima).moves({ verbose: true }).find(m => m.from + m.to === best.slice(0, 4));
    if (bestMossa && bestMossa.captured && VALORE[bestMossa.captured] >= 2) {
      righe.push(`Potevi <b>prendere ${ART[bestMossa.captured]}</b> in ${bestMossa.to} con <b>${bestSan}</b>.`);
    } else if (preso) {
      righe.push(`Con <b>${bestSan}</b> potevi <b>vincere ${ART[preso.pezzo]}</b> dell'avversario.`);
    } else {
      righe.push(`Con <b>${bestSan}</b> potevi vincere materiale.`);
    }
    if (bestMossa && bestMossa.san.includes('+')) righe.push(`Era uno scacco: controlla sempre prima scacchi, catture e minacce.`);
    righe.push(`La linea: ${lineaIt(fenPrima, pvBest, 5)}.`);
  } else {
    const n = new Chess(fenPrima).moveNumber();
    const apertura = n <= 10;
    if (apertura && mossa.piece === 'q' && n <= 6) {
      tipo = 'apertura';
      righe.push(`Muovere la donna così presto fa perdere tempo: l'avversario la attacca sviluppando i suoi pezzi.`);
    } else if (apertura && mossa.piece === 'k' && !mossa.san.startsWith('O-O')) {
      tipo = 'apertura';
      righe.push(`Hai mosso il re: così <b>non puoi più arroccare</b> e il re resta al centro.`);
    } else if (apertura && mossa.piece === 'p' && 'abgh'.includes(mossa.from[0]) && !mossa.captured) {
      tipo = 'apertura';
      righe.push(`In apertura le spinte di pedone sui lati servono poco: meglio sviluppare cavalli e alfieri e arroccare.`);
    } else if (apertura) {
      tipo = 'apertura';
      righe.push(`In apertura la regola è: centro, sviluppo dei pezzi, arrocco. ${bestSan} lo fa meglio.`);
    }
    righe.push(`Era meglio <b>${bestSan}</b>. ${rispSan ? `Dopo la tua mossa l'avversario risponde bene con ${rispSan}.` : ''}`);
    righe.push(`Idea del motore: ${lineaIt(fenPrima, pvBest, 5)}.`);
  }
  righe.push(`<span class="nota">Valutazione: da ${testoValutazione(evPrima)} a ${testoValutazione(evDopo)} (per chi ha la mossa: ${Math.round(vittoriaPer(evPrima, col))}% → ${Math.round(vittoriaPer(evDopo, col))}% di vittoria).</span>`);
  return { tipo, righe };
}

export const NOMI_TIPO = {
  'pezzo-perso': 'Pezzi lasciati in presa',
  'tattica-mancata': 'Tattiche non viste',
  'matto-mancato': 'Matti non visti',
  'matto-subito': 'Re lasciato scoperto',
  'apertura': "Principi d'apertura",
  'posizionale': 'Mosse imprecise',
};

export const CONSIGLI_TIPO = {
  'pezzo-perso': 'Prima di ogni mossa fai il controllo di sicurezza: dopo la tua mossa, quali catture e scacchi ha l\'avversario? I tuoi pezzi sono difesi?',
  'tattica-mancata': 'Prima di muovere cerca, in quest\'ordine, scacchi, catture e minacce. Fai ogni giorno il riscaldamento di tattica della scheda.',
  'matto-mancato': 'Quando il re avversario è scoperto, prova tutti gli scacchi uno per uno: spesso c\'è un matto.',
  'matto-subito': 'Il tuo re resta troppo esposto: arrocca presto e non spingere senza motivo i pedoni davanti al re.',
  'apertura': 'In apertura: controlla il centro, sviluppa cavalli e alfieri, arrocca entro la decima mossa, non muovere la donna troppo presto.',
  'posizionale': 'Prima di muovere chiediti qual è il tuo pezzo messo peggio e come migliorarlo.',
};

/** Testo breve per le mosse non sbagliate */
export function commentoBreve(classe, bestSan) {
  switch (classe) {
    case 'migliore': return 'La mossa migliore.';
    case 'ottima': return `Ottima mossa. Il motore preferiva di pochissimo ${bestSan}.`;
    case 'buona': return `Buona mossa. Un po' meglio era ${bestSan}.`;
    case 'forzata': return 'Era l\'unica mossa possibile.';
    default: return '';
  }
}

export { NOME };
