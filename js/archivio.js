// Tutto quello che l'app ricorda, salvato solo nel browser (localStorage): partite, giorni di allenamento, esercizi.
const CHIAVE = 'allenatore-scacchi.v1';

const VUOTO = () => ({
  partite: {},          // id -> {meta, pgn, mioColore, pos, riass, analizzata}
  impostazioni: { profondita: 16, sito: 'chesscom', utente: '', ai: { url: '', modello: '', chiave: '' } },
  giorni: {},           // 'AAAA-MM-GG' -> {tattica, tatticaOk, partite, revisioni, ripasso}
  esercizi: { tentati: 0, risolti: 0, serie: 0, serieMax: 0 },
  allenatore: [],       // partite con l'allenatore: {data, livello, risultato, errori, mosse}
  livello: 6,
});

let stato = carica();

function carica() {
  try {
    const s = JSON.parse(localStorage.getItem(CHIAVE));
    if (!s) return VUOTO();
    const v = VUOTO();
    return { ...v, ...s, impostazioni: { ...v.impostazioni, ...s.impostazioni, ai: { ...v.impostazioni.ai, ...(s.impostazioni || {}).ai } }, esercizi: { ...v.esercizi, ...s.esercizi } };
  } catch { return VUOTO(); }
}

export function salva() {
  try { localStorage.setItem(CHIAVE, JSON.stringify(stato)); }
  catch {
    // spazio finito: tolgo i dati del motore dalle partite più vecchie (restano i riassunti)
    const vecchie = Object.values(stato.partite).filter(p => p.pos).sort((a, b) => a.analizzata - b.analizzata);
    for (const p of vecchie.slice(0, 10)) delete p.pos;
    try { localStorage.setItem(CHIAVE, JSON.stringify(stato)); } catch (e) { console.error(e); }
  }
}

export function dati() { return stato; }
export function cancellaTutto() { stato = VUOTO(); salva(); }

export function oggi(d = new Date()) {
  const z = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}

export function giorno(data = oggi()) {
  return stato.giorni[data] || (stato.giorni[data] = { tattica: 0, tatticaOk: 0, partite: 0, revisioni: 0, ripasso: 0 });
}

export function segna(campo, quanto = 1) {
  giorno()[campo] += quanto;
  salva();
}

/** La scheda del giorno, come in palestra: riscaldamento, esercizio principale, defaticamento */
export function scheda() {
  const g = giorno();
  const haErrori = Object.values(stato.partite).some(p => p.riass && p.riass.errori.length);
  const voci = [
    { id: 'tattica', fase: 'Riscaldamento', nome: 'Esercizi di tattica', obiettivo: 5, fatto: g.tatticaOk, vista: 'esercizi' },
    { id: 'partite', fase: 'Esercizio principale', nome: "Una partita con l'allenatore", obiettivo: 1, fatto: g.partite, vista: 'gioca' },
    { id: 'revisioni', fase: 'Defaticamento', nome: 'Rivedi una tua partita', obiettivo: 1, fatto: g.revisioni, vista: 'partite' },
  ];
  if (haErrori) voci.push({ id: 'ripasso', fase: 'Defaticamento', nome: 'Ripassa 3 tuoi errori', obiettivo: 3, fatto: g.ripasso, vista: 'esercizi' });
  return voci;
}

export function schedaCompleta(data) {
  const g = stato.giorni[data];
  if (!g) return false;
  return g.tatticaOk >= 5 && g.partite >= 1 && g.revisioni >= 1;
}

export function giornoAttivo(data) {
  const g = stato.giorni[data];
  return !!g && (g.tattica + g.partite + g.revisioni + g.ripasso) > 0;
}

/** Giorni di fila con almeno un'attività (oggi compreso se già fatto, altrimenti da ieri) */
export function serieGiorni() {
  let n = 0;
  const d = new Date();
  if (!giornoAttivo(oggi(d))) d.setDate(d.getDate() - 1);
  while (giornoAttivo(oggi(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

export function settimana() {
  const d = new Date();
  const lun = new Date(d); lun.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  const giorni = [];
  for (let i = 0; i < 7; i++) { const x = new Date(lun); x.setDate(lun.getDate() + i); giorni.push(oggi(x)); }
  return giorni;
}

export function esercizioFatto(ok) {
  const e = stato.esercizi;
  e.tentati++;
  if (ok) { e.risolti++; e.serie++; e.serieMax = Math.max(e.serieMax, e.serie); } else e.serie = 0;
  segna('tattica');
  if (ok) segna('tatticaOk');
}

/** Livello adattivo dell'allenatore: sale dopo 2 vittorie di fila, scende dopo 3 sconfitte di fila */
export function registraPartitaAllenatore(voce) {
  stato.allenatore.push(voce);
  const ultime = stato.allenatore.filter(p => p.livello === voce.livello).slice(-3);
  const ultimeDue = ultime.slice(-2);
  if (ultimeDue.length === 2 && ultimeDue.every(p => p.risultato === 'vinta')) stato.livello = Math.min(20, voce.livello + 3);
  else if (ultime.length === 3 && ultime.every(p => p.risultato === 'persa')) stato.livello = Math.max(0, voce.livello - 3);
  segna('partite');
}
