// Spiegazioni degli errori con regole fisse (niente AI): materiale perso, tattiche mancate, matti.
// Le mosse sono scritte a parole ("sposta il cavallo da g1 a f3"), con la notazione tra parentesi.
import { Chess, VALORE, ART, NOME, sanIt, sanDi, giocaUci, bilancio, mattoPer, vittoriaPer, testoValutazione, descrivi, lineaParole } from './scacchi.js';

/** Segue una linea del motore e restituisce i bilanci di materiale (punto di vista di col) e i pezzi catturati */
function segui(fen, pv, col, plies) {
  const ch = new Chess(fen);
  const segno = col === 'w' ? 1 : -1;
  const bil = [segno * bilancio(ch)];
  const presi = [];
  for (const uci of (pv || []).slice(0, plies)) {
    const m = giocaUci(ch, uci);
    if (!m) break;
    if (m.captured) presi.push({ ply: bil.length, chi: m.color, pezzo: m.captured, casa: m.to, san: m.san });
    bil.push(segno * bilancio(ch));
  }
  return { bil, presi };
}

function piuPrezioso(lista) {
  return lista.filter(p => p.pezzo).sort((a, b) => VALORE[b.pezzo] - VALORE[a.pezzo])[0];
}

/** Valore "assestato" dopo uno scambio: guarda le posizioni dopo la risposta di chi ha mosso per ultimo */
function assestato(bil, pari) {
  const idx = [];
  for (let i = pari ? 2 : 1; i < bil.length && i <= (pari ? 4 : 5); i += 2) idx.push(i);
  if (!idx.length) return bil[bil.length - 1];
  return bil[idx[idx.length - 1]];
}

const maiuscola = s => s ? s[0].toUpperCase() + s.slice(1) : s;

/**
 * d: {fenPrima, fenDopo, mossa (verbose), col, best, pvBest, pvRisposta, evPrima, evDopo, mio}
 * mio = colore del giocatore (per scrivere "tu" e "l'avversario"); se manca: "il Bianco" / "il Nero"
 * -> {tipo, righe[]}
 */
export function spiega(d) {
  const { fenPrima, fenDopo, mossa, col, best, pvBest = [], pvRisposta = [], evPrima, evDopo } = d;
  const mio = d.mio || col;
  const avv = col === 'w' ? 'b' : 'w';
  const tuSei = col === mio;
  const lui = tuSei ? "l'avversario" : 'tu';
  const bestSan = best ? sanIt(sanDi(fenPrima, best)) : '';
  const meglioParole = best ? `<b>${descrivi(fenPrima, best)}</b> <span class="nota">(${bestSan})</span>` : '';
  const risposta = pvRisposta[0] ? `${descrivi(fenDopo, pvRisposta[0], tuSei ? 'lui' : 'tu')} <span class="nota">(${sanIt(sanDi(fenDopo, pvRisposta[0]))})</span>` : '';
  const righe = [];
  let tipo = 'posizionale';

  const mattoMio = mattoPer(evPrima, col), mattoMioDopo = mattoPer(evDopo, col);
  const mattoSuo = mattoPer(evDopo, avv), mattoSuoPrima = mattoPer(evPrima, avv);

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
    righe.push(`C'era uno <b>scacco matto in ${mattoMio} ${mattoMio === 1 ? 'mossa' : 'mosse'}</b>! Bisognava ${meglioParole}.`);
    righe.push(`Ecco come: ${lineaParole(fenPrima, pvBest, mattoMio * 2 - 1, mio)}`);
  } else if (mattoSuo && !mattoSuoPrima) {
    tipo = 'matto-subito';
    righe.push(`Dopo questa mossa ${lui} può dare <b>scacco matto in ${mattoSuo}</b>.`);
    righe.push(`Ecco come: ${lineaParole(fenDopo, pvRisposta, mattoSuo * 2 - 1, mio)}`);
    righe.push(`Il re era in pericolo: prima di muovere guarda sempre tutti gli scacchi che può dare l'altro.`);
  } else if (perso >= 2) {
    tipo = 'pezzo-perso';
    const suo = piuPrezioso(dopo.presi.filter(p => p.chi === avv));
    const primo = pvRisposta[0] ? new Chess(fenDopo).moves({ verbose: true }).find(m => m.from + m.to === pvRisposta[0].slice(0, 4)) : null;
    if (primo && primo.to === mossa.to && primo.captured) {
      righe.push(`${maiuscola(ART[mossa.piece])} che è andato in ${mossa.to} <b>non è difeso abbastanza</b>: ${lui} lo prende subito.`);
    } else if (suo) {
      righe.push(`Dopo questa mossa si <b>perde ${ART[suo.pezzo]}</b>.`);
    } else {
      righe.push(`Dopo questa mossa si perde materiale (più o meno ${Math.round(perso)} pedoni).`);
    }
    righe.push(`Cosa succede: ${lineaParole(fenDopo, pvRisposta, 4, mio)}`);
    righe.push(`Era meglio ${meglioParole}.`);
    righe.push(`Prima di muovere chiediti: "dopo la mia mossa, cosa può catturare l'avversario?"`);
  } else if (vinto >= 2) {
    tipo = 'tattica-mancata';
    const preso = piuPrezioso(meglio.presi.filter(p => p.chi === col));
    const bestMossa = new Chess(fenPrima).moves({ verbose: true }).find(m => m.from + m.to === best.slice(0, 4));
    if (bestMossa && bestMossa.captured && VALORE[bestMossa.captured] >= 2) {
      righe.push(`Si poteva <b>vincere ${ART[bestMossa.captured]}</b>: bastava ${meglioParole}.`);
    } else if (preso) {
      righe.push(`Si poteva <b>vincere ${ART[preso.pezzo]}</b> dell'avversario con un colpo tattico: ${meglioParole}.`);
    } else {
      righe.push(`Si poteva vincere materiale: ${meglioParole}.`);
    }
    if (bestMossa && bestMossa.san.includes('+')) righe.push(`Era uno scacco: controlla sempre prima scacchi, catture e minacce.`);
    righe.push(`Ecco come: ${lineaParole(fenPrima, pvBest, 5, mio)}`);
  } else {
    const n = new Chess(fenPrima).moveNumber();
    const apertura = n <= 10;
    if (apertura && mossa.piece === 'q' && n <= 6) {
      tipo = 'apertura';
      righe.push(`Muovere la donna così presto fa perdere tempo: l'avversario la attacca e intanto porta fuori i suoi pezzi.`);
    } else if (apertura && mossa.piece === 'k' && !mossa.san.startsWith('O-O')) {
      tipo = 'apertura';
      righe.push(`È stato mosso il re: così <b>non si può più arroccare</b> e il re resta al centro, esposto.`);
    } else if (apertura && mossa.piece === 'p' && 'abgh'.includes(mossa.from[0]) && !mossa.captured) {
      tipo = 'apertura';
      righe.push(`In apertura spingere i pedoni ai lati serve poco: meglio portare fuori cavalli e alfieri e arroccare.`);
    } else if (apertura) {
      tipo = 'apertura';
      righe.push(`In apertura le regole sono tre: occupare il centro, portare fuori i pezzi, arroccare.`);
    }
    righe.push(`Era meglio ${meglioParole}.`);
    if (risposta) righe.push(`Dopo la mossa giocata, ${lui} ${risposta} e sta meglio.`);
    righe.push(`L'idea del motore: ${lineaParole(fenPrima, pvBest, 4, mio)}`);
  }
  righe.push(`<span class="nota">Valutazione: da ${testoValutazione(evPrima)} a ${testoValutazione(evDopo)} (probabilità di vincere: ${Math.round(vittoriaPer(evPrima, col))}% → ${Math.round(vittoriaPer(evDopo, col))}%).</span>`);
  return { tipo, righe };
}

/**
 * Mossa brillante (!!): una mossa ottima che sacrifica materiale di proposito.
 * Dopo la mossa, seguendo la linea migliore dell'avversario, chi muove resta sotto di almeno 2 pedoni
 * rispetto a prima, ma la posizione resta buona. -> {pezzo, righe[]} oppure null
 */
export function brillante({ fenPrima, fenDopo, mossa, col, pvRisposta = [], evPrima, evDopo, mio }) {
  const prima = vittoriaPer(evPrima, col), dopoV = vittoriaPer(evDopo, col);
  // già vinta del tutto (salvo i sacrifici che portano al matto), oppure il sacrificio non regge
  if ((prima > 90 && !mattoPer(evDopo, col)) || dopoV < 45) return null;
  if (mossa.promotion || mossa.san.startsWith('O-O')) return null; // promozioni e arrocchi non sono sacrifici
  const dopo = segui(fenDopo, pvRisposta, col, 4);
  const materialePrima = segui(fenPrima, [], col, 0).bil[0];
  const giu = materialePrima - assestato(dopo.bil, true); // quanto materiale manca dopo la linea dell'avversario
  if (giu < 2) return null;
  const preso = piuPrezioso(dopo.presi.filter(p => p.chi !== col));
  if (!preso || VALORE[preso.pezzo] < 3) return null; // il sacrificio deve essere un pezzo, non un pedone
  const chi = (mio || col) === col ? 'Hai' : "L'avversario ha";
  return {
    pezzo: preso.pezzo,
    righe: [
      `<b>Mossa brillante!</b> ${chi} sacrificato ${ART[preso.pezzo]}: l'altro può ${'rq'.includes(preso.pezzo) ? 'prenderla' : 'prenderlo'}, ` +
        (mattoPer(evDopo, col) ? `ma poi arriva lo <b>scacco matto</b>.` : `ma poi la posizione resta ${dopoV >= 60 ? 'migliore' : 'buona'}.`),
      `Cosa succede se ${'rq'.includes(preso.pezzo) ? 'la' : 'lo'} prende: ${lineaParole(fenDopo, pvRisposta, 4, mio)}`,
    ],
  };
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

/** Testo breve per le mosse non sbagliate. meglio = la mossa migliore già scritta a parole */
export function commentoBreve(classe, meglio) {
  switch (classe) {
    case 'migliore': return 'La mossa migliore.';
    case 'ottima': return `Ottima mossa. Il motore preferiva di pochissimo ${meglio}.`;
    case 'buona': return `Buona mossa. Un po' meglio era ${meglio}.`;
    case 'forzata': return 'Era l\'unica mossa possibile.';
    default: return '';
  }
}

export { NOME };
