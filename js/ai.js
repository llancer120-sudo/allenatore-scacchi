// Allenatore AI facoltativo: qualsiasi server compatibile con le API di OpenAI (es. Ollama: http://localhost:11434/v1).
// Se non è impostato o non risponde, l'app funziona lo stesso con le spiegazioni a regole fisse.
import { dati } from './archivio.js';

const SISTEMA = `Sei un allenatore di scacchi paziente che parla italiano semplice a un giocatore principiante o intermedio.
Ricevi i dati di una mossa già analizzati dal motore Stockfish: sono corretti, non contraddirli e non inventare varianti.
Spiega in 3-5 frasi brevi perché la mossa giocata è sbagliata, qual era l'idea della mossa migliore,
e dai una regola pratica da ricordare. Usa la notazione italiana (C cavallo, A alfiere, T torre, D donna, R re). Niente elenchi lunghi.`;

export function aiAttiva() {
  const a = dati().impostazioni.ai;
  return !!(a && a.url && a.modello);
}

export async function chiediAI(testoUtente, sistema = SISTEMA) {
  const a = dati().impostazioni.ai;
  if (!aiAttiva()) throw new Error('AI non impostata');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 90000);
  try {
    const headers = { 'Content-Type': 'application/json' };
    if (a.chiave) headers.Authorization = 'Bearer ' + a.chiave;
    const r = await fetch(a.url.replace(/\/+$/, '') + '/chat/completions', {
      method: 'POST', headers, signal: ctrl.signal,
      body: JSON.stringify({ model: a.modello, temperature: 0.3, max_tokens: 400,
        messages: [{ role: 'system', content: sistema }, { role: 'user', content: testoUtente }] }),
    });
    if (!r.ok) throw new Error('risposta ' + r.status);
    const j = await r.json();
    return (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content || '').trim();
  } finally { clearTimeout(timer); }
}

/** Testo da mandare all'AI per spiegare una mossa (solo fatti già calcolati dal motore) */
export function promptMossa(m, spiegazioneBase) {
  const pulito = spiegazioneBase.replace(/<[^>]+>/g, '');
  return `Posizione (FEN): ${m.fenPrima}
Muoveva: ${m.col === 'w' ? 'il Bianco' : 'il Nero'}
Mossa giocata: ${m.sanIt} (giudizio: ${m.classe})
Mossa migliore secondo il motore: ${m.bestSan}
Spiegazione automatica già trovata: ${pulito}
Spiega al giocatore perché ha sbagliato e cosa deve imparare.`;
}
