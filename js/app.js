// Allenatore di scacchi: collega le schede (Oggi, Partite, Revisione, Gioca, Esercizi, Statistiche, Impostazioni).
import { Chess, vittoria, vittoriaPer, testoValutazione, terminale, daUci, aUci, sanIt, sanDi, giocaUci, fase, descrivi } from './scacchi.js';
import { motore } from './motore.js';
import { Scacchiera, barra } from './scacchiera.js';
import { analizzaPartita, costruisciRevisione, riassunto, classifica, CLASSI, SBAGLIATE } from './revisione.js';
import { spiega, NOMI_TIPO, CONSIGLI_TIPO, commentoBreve, brillante } from './spiega.js';
import { partiteLichess, partiteChessCom } from './importa.js';
import { aiAttiva, chiediAI, promptMossa } from './ai.js';
import * as A from './archivio.js';

const $ = id => document.getElementById(id);
const D = () => A.dati();
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const badge = k => `<span class="badge k-${k}">${CLASSI[k].segno}</span>`;
const dataIt = t => new Date(t).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' });
/** Porta in vista una mossa scorrendo SOLO dentro l'elenco delle mosse: la pagina resta ferma sulla scacchiera */
function scorriDentro(contenitore, el) {
  if (!contenitore || !el) return;
  const alto = el.offsetTop; // .mosse ha position: relative, quindi offsetTop è misurato dentro l'elenco
  if (alto < contenitore.scrollTop) contenitore.scrollTop = alto;
  else if (alto + el.offsetHeight > contenitore.scrollTop + contenitore.clientHeight) contenitore.scrollTop = alto + el.offsetHeight - contenitore.clientHeight;
}
const pct = v =>v == null ? '–' : Math.round(v) + '%';

// ------------------------------------------------------------------ schede
const viste = {};
function vai(nome) {
  document.querySelectorAll('#schede button').forEach(b => b.classList.toggle('attiva', b.dataset.vista === nome));
  document.querySelectorAll('.vista').forEach(v => v.classList.toggle('attiva', v.id === 'vista-' + nome));
  if (viste[nome]) viste[nome]();
  window.scrollTo(0, 0);
}
document.querySelectorAll('#schede button').forEach(b => b.onclick = () => vai(b.dataset.vista));

// ------------------------------------------------------------------ OGGI
const NOMI_GIORNI = ['L', 'M', 'M', 'G', 'V', 'S', 'D'];
function consiglioPrincipale() {
  const conti = {};
  Object.values(D().partite).forEach(p => (p.riass ? p.riass.errori : []).forEach(e => {
    if (e.classe !== 'imprecisione') conti[e.tipo] = (conti[e.tipo] || 0) + 1;
  }));
  const top = Object.entries(conti).sort((a, b) => b[1] - a[1])[0];
  return top ? { tipo: top[0], volte: top[1] } : null;
}

viste.oggi = () => {
  const serie = A.serieGiorni();
  const sett = A.settimana();
  const complete = sett.filter(A.schedaCompleta).length;
  const c = consiglioPrincipale();
  $('oggi-testa').innerHTML = `
    <h2>Allenamento di oggi · ${new Date().toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
    <div class="kpi-riga">
      <div class="kpi"><b>🔥 ${serie}</b><span>giorni di fila</span></div>
      <div class="kpi"><b>${complete}/4</b><span>schede complete questa settimana</span></div>
      <div class="kpi"><b>${livelloNome(D().livello)}</b><span>livello allenatore</span></div>
    </div>
    ${c ? `<div class="consiglio"><b>Su cosa lavorare: ${NOMI_TIPO[c.tipo]}</b> (${c.volte} errori nelle tue partite).<br>${CONSIGLI_TIPO[c.tipo]}</div>` : '<p class="nota">Carica e analizza qualche tua partita: la scheda si adatterà ai tuoi errori.</p>'}`;
  const voci = A.scheda();
  const finita = voci.slice(0, 3).every(v => v.fatto >= v.obiettivo);
  $('oggi-scheda').innerHTML = (finita ? '<div class="pannello completata">💪 Scheda di oggi completata! Torna domani per non perdere la serie.</div>' : '') +
    voci.map(v => {
      const ok = v.fatto >= v.obiettivo;
      return `<div class="esercizio-scheda ${ok ? 'fatto' : ''}">
        <div class="es-fase">${v.fase}</div>
        <div class="es-corpo">
          <div class="es-nome">${ok ? '✅ ' : ''}${v.nome}</div>
          <div class="barra"><div style="width:${Math.min(100, v.fatto / v.obiettivo * 100)}%"></div></div>
          <div class="nota">${Math.min(v.fatto, v.obiettivo)} di ${v.obiettivo}</div>
        </div>
        <button class="${ok ? '' : 'primario'}" data-vai="${v.vista}" data-modo="${v.id}">${ok ? 'Ancora' : 'Inizia'}</button>
      </div>`;
    }).join('');
  $('oggi-scheda').querySelectorAll('button[data-vai]').forEach(b => b.onclick = () => {
    if (b.dataset.vai === 'esercizi') $('es-tipo').value = b.dataset.modo === 'ripasso' ? 'errori' : 'tattica';
    vai(b.dataset.vai);
  });
  $('oggi-settimana').innerHTML = '<h2>Questa settimana</h2><div class="settimana">' + sett.map((g, i) => {
    const cls = A.schedaCompleta(g) ? 'piena' : A.giornoAttivo(g) ? 'mezza' : '';
    return `<div class="giorno ${cls} ${g === A.oggi() ? 'oggi' : ''}"><span>${NOMI_GIORNI[i]}</span></div>`;
  }).join('') + '</div><p class="nota">Pieno = scheda completa · metà = un po\' di allenamento. Obiettivo: 4 schede a settimana.</p>';
};

function livelloNome(l) {
  const v = [0, 3, 6, 9, 12, 16, 20];
  let k = 0; v.forEach((x, i) => { if (l >= x) k = i; });
  return 'Liv. ' + (k + 1);
}

// ------------------------------------------------------------------ PARTITE
let elenco = [];
viste.partite = () => {
  const imp = D().impostazioni;
  $('sito').value = imp.sito; $('utente').value = imp.utente;
  disegnaElenco();
};

$('carica').onclick = async () => {
  const sito = $('sito').value, utente = $('utente').value.trim();
  if (!utente) { $('utente').focus(); return; }
  Object.assign(D().impostazioni, { sito, utente }); A.salva();
  $('elenco-partite').innerHTML = '<div class="pannello">Carico le partite…</div>';
  try {
    elenco = sito === 'lichess' ? await partiteLichess(utente) : await partiteChessCom(utente);
    if (!elenco.length) throw new Error('Nessuna partita trovata.');
  } catch (e) {
    $('elenco-partite').innerHTML = `<div class="pannello">⚠ ${esc(e.message)}</div>`;
    return;
  }
  disegnaElenco();
};

function disegnaElenco() {
  const salvate = Object.values(D().partite).filter(p => p.meta).sort((a, b) => b.meta.data - a.meta.data);
  const lista = elenco.length ? elenco : salvate.map(p => p.meta);
  if (!lista.length) { $('elenco-partite').innerHTML = ''; return; }
  $('elenco-partite').innerHTML = (elenco.length ? '' : '<h3>Partite già analizzate</h3>') + lista.map((g, k) => {
    const s = D().partite[g.id];
    const es = g.risultato === 'vinta' ? '<span class="esito-v">Vinta</span>' : g.risultato === 'persa' ? '<span class="esito-p">Persa</span>' : '<span class="esito-x">Patta</span>';
    return `<div class="partita">
      <div><div class="chi">${g.mioColore === 'w' ? '⚪' : '⚫'} contro ${esc(g.avversario)} · ${es}</div>
      <div class="dett">${dataIt(g.data)} · ${esc(g.sito)} · ${esc(g.cadenza || '')}${g.apertura ? ' · ' + esc(g.apertura) : ''}
      ${s && s.riass ? ` · <span class="gia">precisione ${pct(s.riass.precisione)}</span>` : ''}</div></div>
      <button class="${s && s.pos ? '' : 'primario'}" data-k="${k}">${s && s.pos ? 'Rivedi' : 'Analizza'}</button>
    </div>`;
  }).join('');
  $('elenco-partite').querySelectorAll('button[data-k]').forEach(b => b.onclick = () => apriPartita(lista[+b.dataset.k]));
}

$('analizza-pgn').onclick = () => {
  const pgn = $('pgn').value.trim();
  if (!pgn) return;
  try { new Chess().loadPgn(pgn); } catch { alert('Il PGN non è valido.'); return; }
  const ch = new Chess(); ch.loadPgn(pgn);
  const h = ch.getHeaders ? ch.getHeaders() : {};
  const mio = $('pgn-colore').value;
  apriPartita({
    id: 'pgn-' + hash(pgn), sito: 'PGN', bianco: h.White || 'Bianco', nero: h.Black || 'Nero', mioColore: mio,
    avversario: mio === 'w' ? (h.Black || 'Nero') : (h.White || 'Bianco'),
    risultato: h.Result === '1/2-1/2' ? 'patta' : (h.Result === '1-0') === (mio === 'w') ? 'vinta' : h.Result === '*' ? 'patta' : 'persa',
    data: Date.now(), cadenza: '', apertura: '', pgn,
  });
};

function hash(s) { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return (h >>> 0).toString(36); }

// ------------------------------------------------------------------ REVISIONE
const sRev = new Scacchiera($('rev-scacchiera'));
let rev = null, revIdx = -1, revId = null, revDa = 'partite', analisiInCorso = false;

async function apriPartita(meta) {
  if (analisiInCorso) { alert('Sto già analizzando una partita: aspetta che finisca.'); return; }
  vai('revisione');
  let p = D().partite[meta.id];
  $('rev-vuota').classList.add('nascosto');
  if (!p || !p.pos) {
    $('rev-contenuto').classList.add('nascosto');
    $('rev-avanzamento').classList.remove('nascosto');
    analisiInCorso = true;
    try {
      const pgn = meta.pgn || (p && p.pgn);
      meta = { ...meta, pgn };
      const pos = await analizzaPartita(pgn, D().impostazioni.profondita, f => {
        $('rev-perc').textContent = Math.round(f * 100) + '%';
        $('rev-barra').style.width = f * 100 + '%';
      });
      p = D().partite[meta.id] = { meta: { ...meta, pgn: undefined }, pgn: meta.pgn, mioColore: meta.mioColore, pos, analizzata: Date.now() };
    } catch (e) {
      $('rev-avanzamento').innerHTML = '⚠ Non sono riuscito ad analizzare la partita: ' + esc(e.message);
      return;
    } finally { analisiInCorso = false; }
    $('rev-avanzamento').classList.add('nascosto');
  }
  rev = costruisciRevisione(p.pgn, p.pos, p.mioColore);
  p.riass = riassunto(rev);
  A.salva();
  const g = A.giorno();
  g.revIds = g.revIds || [];
  if (!g.revIds.includes(meta.id)) { g.revIds.push(meta.id); g.revisioni++; A.salva(); }
  revId = meta.id;
  revDa = meta.sito === 'Allenatore' ? 'gioca' : 'partite';
  revIdx = -1;
  sRev.orient = p.mioColore;
  $('rev-contenuto').classList.remove('nascosto');
  disegnaRiepilogo(p.meta || meta);
  disegnaMosse();
  mostraMossa(-1);
}

viste.revisione = () => { if (!rev && !analisiInCorso) $('rev-vuota').classList.remove('nascosto'); };

/** Chiude la revisione e torna da dove si era partiti (Gioca o Partite) */
function terminaRevisione() {
  rev = null; revIdx = -1;
  $('rev-contenuto').classList.add('nascosto');
  vai(revDa);
}
function nuovaDallaRevisione() {
  rev = null; revIdx = -1;
  $('rev-contenuto').classList.add('nascosto');
  vai('gioca');
  $('gioca-nuova').click();
}
$('rev-termina').onclick = terminaRevisione;
$('rev-nuova').onclick = nuovaDallaRevisione;

function disegnaRiepilogo(meta) {
  const mio = rev.mioColore;
  const righe = ['brillante', 'migliore', 'ottima', 'buona', 'imprecisione', 'errore', 'grave'];
  const nomi = { w: meta.bianco || 'Bianco', b: meta.nero || 'Nero' };
  const io = c => c === mio ? ' (tu)' : '';
  const errori = rev.mosse.filter(m => m.col === mio && (m.classe === 'errore' || m.classe === 'grave'));
  const tipi = {};
  errori.forEach(m => tipi[m.tipo] = (tipi[m.tipo] || 0) + 1);
  const top = Object.entries(tipi).sort((a, b) => b[1] - a[1])[0];
  $('rev-riepilogo').innerHTML = `
    <div class="giocatori">
      <div>⚪ ${esc(nomi.w)}${io('w')}<div class="precisione">${pct(rev.precisione.w)}</div><div class="nota">precisione</div></div>
      <div class="nota">contro</div>
      <div>⚫ ${esc(nomi.b)}${io('b')}<div class="precisione">${pct(rev.precisione.b)}</div><div class="nota">precisione</div></div>
    </div>
    <div class="conteggi">${righe.map(k => `<div>${rev.conti.w[k] || 0}</div><div>${badge(k)} ${CLASSI[k].nome}</div><div>${rev.conti.b[k] || 0}</div>`).join('')}</div>
    ${top ? `<div class="consiglio"><b>In questa partita: ${NOMI_TIPO[top[0]]}</b> (${top[1]}). ${CONSIGLI_TIPO[top[0]]}</div>`
          : errori.length === 0 ? '<div class="consiglio">Nessun errore vero in questa partita: bravo!</div>' : ''}`;
}

function disegnaMosse() {
  let h = '';
  rev.mosse.forEach((m, i) => {
    if (m.col === 'w' || i === 0) h += `<div class="num">${m.numero}.</div>`;
    if (i === 0 && m.col === 'b') h += '<div></div>';
    const mostra = SBAGLIATE.includes(m.classe) || m.classe === 'brillante';
    h += `<div class="m" data-i="${i}">${sanIt(m.san)} ${mostra ? badge(m.classe) : ''}</div>`;
  });
  $('rev-mosse').innerHTML = h;
  $('rev-mosse').querySelectorAll('.m').forEach(el => el.onclick = () => mostraMossa(+el.dataset.i));
}

// ---- "Guarda sulla scacchiera": fa vedere sulla scacchiera, mossa per mossa, la linea spiegata nel testo
let linea = null; // {ol, fen, pv, titolo, passo, timer}
function fermaAuto() { if (linea && linea.timer) { clearInterval(linea.timer); linea.timer = null; } }
function chiudiLinea() {
  fermaAuto();
  if (linea) linea.ol.querySelectorAll('li').forEach(li => li.classList.remove('in-scena'));
  linea = null;
  $('rev-linea').classList.add('nascosto');
}
function apriLinea(ol, passo) {
  chiudiLinea();
  const prima = ol.previousElementSibling ? ol.previousElementSibling.textContent.trim().replace(/:$/, '') : '';
  linea = { ol, fen: ol.dataset.fen, pv: ol.dataset.pv.split(' ').filter(Boolean), titolo: prima || 'La linea spiegata', passo: 0, timer: null };
  passoLinea(passo);
  // sul telefono la scacchiera sta sopra la spiegazione: riportala in vista
  const r = $('rev-scacchiera').getBoundingClientRect();
  const testa = document.querySelector('header') ? document.querySelector('header').offsetHeight : 0;
  if (r.top < testa || r.bottom > window.innerHeight) window.scrollTo({ top: window.scrollY + r.top - testa - 8, behavior: 'smooth' });
}
function passoLinea(k) {
  if (!linea) return;
  const { pv } = linea;
  linea.passo = Math.max(0, Math.min(pv.length, k));
  const ch = new Chess(linea.fen);
  let u = null;
  for (let j = 0; j < linea.passo; j++) u = giocaUci(ch, pv[j]);
  const prossima = linea.passo < pv.length ? daUci(pv[linea.passo]) : null;
  sRev.imposta({ ch, ultima: u ? { from: u.from, to: u.to } : null, mobile: null, segni: [],
    frecce: prossima ? [{ from: prossima.from, to: prossima.to, colore: '#1d6fd1' }] : [] });
  const voci = linea.ol.querySelectorAll('li');
  voci.forEach((li, j) => li.classList.toggle('in-scena', j === linea.passo - 1));
  const ora = linea.passo === 0
    ? 'Posizione di partenza. La <b>freccia blu</b> è la prossima mossa: premi ▶.'
    : voci[linea.passo - 1].innerHTML + (linea.passo === pv.length ? ' <span class="nota">(fine della linea)</span>' : '');
  const auto = !!linea.timer;
  $('rev-linea').innerHTML = `
    <div><b>♟ Sulla scacchiera:</b> ${esc(linea.titolo)} <span class="nota">· mossa ${linea.passo} di ${pv.length}</span></div>
    <div class="linea-ora">${ora}</div>
    <div class="comandi">
      <button id="lin-indietro" title="Indietro">◀</button>
      <button id="lin-avanti" class="primario" title="Avanti">▶</button>
      <button id="lin-auto">${auto ? '⏸ Pausa' : '⏵ Rivedi tutta'}</button>
      <button id="lin-chiudi">✕ Torna alla partita</button>
    </div>`;
  $('rev-linea').classList.remove('nascosto');
  $('lin-indietro').onclick = () => { fermaAuto(); passoLinea(linea.passo - 1); };
  $('lin-avanti').onclick = () => { fermaAuto(); passoLinea(linea.passo + 1); };
  $('lin-chiudi').onclick = () => mostraMossa(revIdx);
  $('lin-auto').onclick = () => {
    if (linea.timer) { fermaAuto(); passoLinea(linea.passo); return; }
    if (linea.passo >= pv.length) passoLinea(0);
    linea.timer = setInterval(() => {
      if (!linea) return;
      if (linea.passo >= linea.pv.length) { fermaAuto(); passoLinea(linea.passo); return; }
      passoLinea(linea.passo + 1);
    }, 1300);
    passoLinea(linea.passo);
  };
}

function mostraMossa(i) {
  if (!rev) return;
  chiudiLinea();
  revIdx = Math.max(-1, Math.min(rev.mosse.length - 1, i));
  const m = rev.mosse[revIdx];
  const ch = new Chess(m ? m.fenDopo : rev.fenIniziale);
  const frecce = [];
  // freccia verde della mossa migliore ogni volta che non è stata giocata proprio quella
  if (m && m.best && m.uci !== m.best && !['migliore', 'brillante', 'forzata'].includes(m.classe)) {
    const b = daUci(m.best);
    frecce.push({ from: b.from, to: b.to, colore: '#2f8f2f' });
  }
  sRev.imposta({ ch, ultima: m ? { from: m.from, to: m.to } : null, mobile: null, frecce,
    segni: m ? [{ casa: m.to, classe: m.classe, testo: CLASSI[m.classe].segno }] : [] });
  const ev = m ? m.evDopo : null;
  barra($('rev-eval-bianco'), $('rev-eval-testo'), ev ? vittoria(ev) : 50, ev ? testoValutazione(ev) : '0.0', sRev.orient);
  $('rev-mosse').querySelectorAll('.m').forEach(el => el.classList.toggle('corrente', +el.dataset.i === revIdx));
  const cur = $('rev-mosse').querySelector('.m.corrente');
  scorriDentro($('rev-mosse'), cur);
  if (!m) { $('rev-spiegazione').innerHTML = 'Posizione iniziale. Usa ▶ o le frecce della tastiera, oppure <b>Prossimo errore</b>.'; return; }
  const chi = m.col === rev.mioColore ? 'Tu' : "L'avversario";
  $('rev-spiegazione').innerHTML = `
    <div class="spiega-titolo">${badge(m.classe)} ${CLASSI[m.classe].nome}</div>
    <p>Mossa ${m.numero}: ${chi.toLowerCase() === 'tu' ? 'tu hai' : "l'avversario ha"} ${m.descr} <span class="nota">(${m.sanIt})</span>.</p>
    <div class="spiega-testo">${m.righe.map(r => `<p>${r}</p>`).join('')}</div>
    ${SBAGLIATE.includes(m.classe) && aiAttiva() ? '<button id="rev-ai">Chiedi all\'AI</button><div id="rev-ai-testo"></div>' : ''}`;
  // sotto ogni linea spiegata: il pulsante per vederla sulla scacchiera; ogni passo si può anche toccare
  $('rev-spiegazione').querySelectorAll('ol.linea[data-pv]').forEach(ol => {
    if (!ol.dataset.pv) return;
    const b = document.createElement('button');
    b.className = 'guarda'; b.innerHTML = '♟ Guarda sulla scacchiera';
    b.onclick = () => apriLinea(ol, 0);
    ol.after(b);
    ol.querySelectorAll('li').forEach((li, j) => li.onclick = () => apriLinea(ol, j + 1));
  });
  if (revIdx === rev.mosse.length - 1) {
    const mieiErrori = rev.mosse.filter(x => x.col === rev.mioColore && (x.classe === 'errore' || x.classe === 'grave')).length;
    $('rev-spiegazione').insertAdjacentHTML('beforeend', `<div class="fine-revisione">
      <b>🏁 Fine della revisione.</b> La tua precisione: <b>${pct(rev.precisione[rev.mioColore])}</b>, errori: <b>${mieiErrori}</b>.
      ${mieiErrori ? 'I tuoi errori ora sono anche negli <b>Esercizi → I miei errori</b>.' : ''}
      <div class="riga"><button class="primario" id="rev-fine-nuova">Nuova partita</button><button id="rev-fine-termina">✓ Termina revisione</button></div></div>`);
    $('rev-fine-nuova').onclick = nuovaDallaRevisione;
    $('rev-fine-termina').onclick = terminaRevisione;
  }
  const bAi = $('rev-ai');
  if (bAi) bAi.onclick = async () => {
    bAi.disabled = true; $('rev-ai-testo').innerHTML = '<div class="ai-box">L\'AI sta scrivendo…</div>';
    try { $('rev-ai-testo').innerHTML = `<div class="ai-box">${esc(await chiediAI(promptMossa(m, m.righe.join(' '))))}<div class="nota">Risposta dell'AI: può sbagliare nomi di case e pezzi. Le mosse giuste sono quelle della spiegazione qui sopra.</div></div>`; }
    catch (e) { $('rev-ai-testo').innerHTML = `<div class="ai-box">L'AI non risponde (${esc(e.message)}). Le spiegazioni qui sopra restano valide.</div>`; }
    bAi.disabled = false;
  };
}

$('rev-inizio').onclick = () => mostraMossa(-1);
$('rev-indietro').onclick = () => mostraMossa(revIdx - 1);
$('rev-avanti').onclick = () => mostraMossa(revIdx + 1);
$('rev-fine').onclick = () => rev && mostraMossa(rev.mosse.length - 1);
$('rev-gira').onclick = () => { sRev.gira(); mostraMossa(revIdx); };
$('rev-errore').onclick = () => {
  if (!rev) return;
  const k = rev.mosse.findIndex((m, i) => i > revIdx && m.col === rev.mioColore && SBAGLIATE.includes(m.classe));
  if (k >= 0) mostraMossa(k); else alert('Non ci sono altri tuoi errori dopo questa mossa.');
};
document.addEventListener('keydown', e => {
  if (!$('vista-revisione').classList.contains('attiva') || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
  if (linea) { // mentre si guarda una linea, le frecce scorrono la linea
    if (e.key === 'ArrowLeft') { fermaAuto(); passoLinea(linea.passo - 1); }
    if (e.key === 'ArrowRight') { fermaAuto(); passoLinea(linea.passo + 1); }
    if (e.key === 'Escape') mostraMossa(revIdx);
    return;
  }
  if (e.key === 'ArrowLeft') mostraMossa(revIdx - 1);
  if (e.key === 'ArrowRight') mostraMossa(revIdx + 1);
});

// ------------------------------------------------------------------ GIOCA con l'allenatore
const PROF_LIVELLO = { 0: 1, 3: 2, 6: 4, 9: 6, 12: 8, 16: 11, 20: 14 };
const sGioca = new Scacchiera($('gioca-scacchiera'), { onMossa: mossaGiocatore });
let gioco = null; // {ch, mio, livello, token, analisi, errori, finita, attesa}

viste.gioca = () => {
  const l = D().livello;
  const vals = [...$('gioca-livello').options].map(o => +o.value);
  const vicino = vals.reduce((a, b) => Math.abs(b - l) < Math.abs(a - l) ? b : a);
  if (!gioco) $('gioca-livello').value = vicino;
  [...$('gioca-livello').options].forEach(o => o.textContent = o.textContent.replace(' (consigliato)', '') + (+o.value === vicino ? ' (consigliato)' : ''));
  if (!gioco) sGioca.imposta({ ch: new Chess(), mobile: null });
};

$('gioca-nuova').onclick = () => {
  let mio = $('gioca-colore').value;
  if (mio === 'r') mio = Math.random() < .5 ? 'w' : 'b';
  window.scrollTo({ top: 0, behavior: 'smooth' }); // la scacchiera in vista
  gioco = { ch: new Chess(), mio, livello: +$('gioca-livello').value, token: Math.random(), errori: 0, finita: false, aiuti: 0 };
  sGioca.orient = mio;
  messaggio(`Nuova partita: giochi con il <b>${mio === 'w' ? 'Bianco' : 'Nero'}</b>, livello ${$('gioca-livello').selectedOptions[0].textContent}.`);
  aggiornaGioco();
  if (mio === 'w') turnoGiocatore(); else mossaMotore();
};

function messaggio(h) { $('gioca-messaggio').innerHTML = h; }

function aggiornaGioco(frecce = []) {
  const g = gioco, ch = g.ch;
  const st = ch.history({ verbose: true });
  if (g.vista != null && g.vista >= st.length) g.vista = null;
  const v = g.vista; // null = posizione attuale; altrimenti numero di mosse giocate da mostrare
  if (v == null) {
    const u = st[st.length - 1];
    sGioca.imposta({ ch, ultima: u ? { from: u.from, to: u.to } : null, mobile: !g.finita && !g.attesa && ch.turn() === g.mio ? g.mio : null, frecce });
    $('gioca-vista').classList.add('nascosto');
  } else {
    const u = st[v - 1];
    const vecchia = new Chess(v === 0 ? st[0].before : u.after);
    sGioca.imposta({ ch: vecchia, ultima: u ? { from: u.from, to: u.to } : null, mobile: null, frecce: [] });
    $('gioca-vista').innerHTML = `👀 Stai guardando ${v === 0 ? "l'inizio della partita" : `la mossa ${Math.floor((v - 1) / 2) + 1}: ${u.color === g.mio ? 'tu hai' : "il computer ha"} ${descrivi(u.before, aUci(u), 'pass')} <span class="nota">(${sanIt(u.san)})</span>`}. <button id="gioca-torna" class="primario">Torna alla partita ⏭</button>`;
    $('gioca-vista').classList.remove('nascosto');
    $('gioca-torna').onclick = () => vistaGioco(null);
  }
  let h = '';
  st.forEach((m, i) => {
    if (m.color === 'w') h += `<div class="num">${Math.floor(i / 2) + 1}.</div>`;
    const cur = v == null ? i === st.length - 1 : i === v - 1;
    h += `<div class="m${cur ? ' corrente' : ''}" data-i="${i}">${sanIt(m.san)}</div>`;
  });
  $('gioca-mosse').innerHTML = h;
  $('gioca-mosse').querySelectorAll('.m').forEach(el => el.onclick = () => vistaGioco(+el.dataset.i + 1));
  const corrente = $('gioca-mosse').querySelector('.m.corrente');
  scorriDentro($('gioca-mosse'), corrente);
  const vedi = $('gioca-mostra-eval').checked && gioco.ev;
  barra($('gioca-eval-bianco'), $('gioca-eval-testo'), vedi ? vittoria(gioco.ev) : 50, vedi ? testoValutazione(gioco.ev) : '', sGioca.orient);
}

function evDa(r, turno) { const s = turno === 'w' ? 1 : -1; return r.mate !== undefined ? { m: s * r.mate } : { c: s * (r.cp || 0) }; }

function turnoGiocatore() {
  const g = gioco, fen = g.ch.fen();
  g.analisi = motore().analizza(fen, { profondita: 15 }).then(r => ({ fen, r, ev: evDa(r, g.ch.turn()) }));
  aggiornaGioco();
}

async function mossaGiocatore(mv) {
  const g = gioco;
  if (!g || g.finita || g.attesa) return;
  const fenPrima = g.ch.fen();
  const m = giocaUci(g.ch, aUci(mv));
  if (!m) return;
  g.attesa = true;
  aggiornaGioco();
  if (finePartita()) return;
  messaggio('L\'allenatore guarda la tua mossa…');
  const tok = g.token;
  const pre = await g.analisi;
  const rDopo = await motore().analizza(g.ch.fen(), { profondita: 15 });
  if (tok !== gioco.token) return;
  const evDopo = evDa(rDopo, g.ch.turn());
  g.ev = evDopo;
  const perdita = Math.max(0, vittoriaPer(pre.ev, m.color) - vittoriaPer(evDopo, m.color));
  const classe = classifica(perdita, aUci(m), pre.r.best, new Chess(fenPrima).moves().length === 1, pre.ev, evDopo, m.color);
  const bestSan = pre.r.best ? sanIt(sanDi(fenPrima, pre.r.best)) : '';
  const meglio = pre.r.best ? `<b>${descrivi(fenPrima, pre.r.best)}</b> <span class="nota">(${bestSan})</span>` : '';
  const tua = `hai ${descrivi(fenPrima, aUci(m), 'pass')} <span class="nota">(${sanIt(m.san)})</span>`;
  if (SBAGLIATE.includes(classe)) {
    const s = spiega({ fenPrima, fenDopo: g.ch.fen(), mossa: m, col: m.color, best: pre.r.best, pvBest: pre.r.pv, pvRisposta: rDopo.pv, evPrima: pre.ev, evDopo, classe, mio: g.mio });
    if (classe !== 'imprecisione') g.errori++;
    if ($('gioca-avvisi').checked && classe !== 'imprecisione') {
      messaggio(`<div class="spiega-titolo">${badge(classe)} ${CLASSI[classe].nome}</div>
        <p>Tu ${tua}.</p>
        <div class="spiega-testo">${s.righe.map(r => `<p>${r}</p>`).join('')}</div>
        <div class="riga"><button id="g-riprova" class="primario">Riprova la mossa</button><button id="g-continua">Continua così</button></div>`);
      aggiornaGioco([{ from: m.from, to: m.to, colore: '#c9372c', opacita: '.6' }]);
      $('g-riprova').onclick = () => {
        g.ch.undo(); g.attesa = false; g.ev = pre.ev;
        g.analisi = Promise.resolve(pre);
        messaggio(`Riprova. <span class="nota">Suggerimento: guarda la freccia verde dopo aver premuto "Suggerimento" se sei bloccato.</span>`);
        aggiornaGioco();
      };
      $('g-continua').onclick = () => { messaggio('Va bene, si continua.'); mossaMotore(); };
      return;
    }
    messaggio(`${badge(classe)} <b>${CLASSI[classe].nome}</b>: ${tua}. Era meglio ${meglio}.`);
  } else {
    const b = (classe === 'migliore' || classe === 'ottima')
      ? brillante({ fenPrima, fenDopo: g.ch.fen(), mossa: m, col: m.color, pvRisposta: rDopo.pv, evPrima: pre.ev, evDopo, mio: g.mio }) : null;
    if (b) messaggio(`<div class="spiega-titolo">${badge('brillante')} Brillante!</div><p>Tu ${tua}.</p><div class="spiega-testo">${b.righe.map(r => `<p>${r}</p>`).join('')}</div>`);
    else messaggio(`${badge(classe)} Tu ${tua}. ${commentoBreve(classe, meglio)}`);
  }
  mossaMotore();
}

async function mossaMotore() {
  const g = gioco, tok = g.token;
  g.attesa = true;
  aggiornaGioco();
  const [r] = await Promise.all([
    motore().analizza(g.ch.fen(), { profondita: PROF_LIVELLO[g.livello] ?? 6, abilita: g.livello }),
    new Promise(ok => setTimeout(ok, 500)),
  ]);
  if (tok !== gioco.token || !r.best) return;
  giocaUci(g.ch, r.best);
  g.attesa = false;
  g.vista = null; // dopo la mossa del computer si torna alla posizione attuale
  if (finePartita()) return;
  turnoGiocatore();
}

function finePartita(abbandono = false) {
  const g = gioco, ch = g.ch;
  if (!abbandono && !ch.isGameOver()) return false;
  g.finita = true; g.attesa = false;
  g.token = Math.random(); // ferma una eventuale mossa del motore in arrivo
  let risultato = 'patta', testo = 'Patta.';
  if (abbandono) {
    risultato = 'persa';
    testo = '🏳 Hai abbandonato. Rivedi la partita per capire dove è cambiata.';
    g.abbandonata = true;
    try { (ch.setHeader || ch.header).call(ch, 'Result', g.mio === 'w' ? '0-1' : '1-0'); } catch {}
  } else if (ch.isCheckmate()) {
    const vince = ch.turn() === 'w' ? 'b' : 'w';
    risultato = vince === g.mio ? 'vinta' : 'persa';
    testo = risultato === 'vinta' ? '🏆 Scacco matto: hai vinto!' : 'Scacco matto: hai perso. Rivedi la partita per capire dove.';
  }
  A.registraPartitaAllenatore({ data: Date.now(), livello: g.livello, risultato, errori: g.errori, mosse: ch.history().length });
  const id = 'al-' + Date.now();
  const pgn = ch.pgn();
  messaggio(`<b>${testo}</b> Errori: ${g.errori}.<div class="riga"><button id="g-rivedi" class="primario">Rivedi questa partita</button></div>`);
  $('g-rivedi').onclick = () => apriPartita({
    id, sito: 'Allenatore', bianco: g.mio === 'w' ? 'Tu' : 'Allenatore', nero: g.mio === 'b' ? 'Tu' : 'Allenatore',
    mioColore: g.mio, avversario: 'Allenatore', risultato, data: Date.now(), cadenza: livelloNome(g.livello), apertura: '', pgn,
  });
  aggiornaGioco();
  return true;
}

$('gioca-aiuto').onclick = async () => {
  const g = gioco;
  if (!g || g.finita || g.attesa || g.ch.turn() !== g.mio) return;
  g.vista = null;
  g.aiuti++;
  messaggio('Cerco la mossa migliore…');
  const pre = await g.analisi;
  if (!pre.r.best) return;
  const b = daUci(pre.r.best);
  messaggio(`Suggerimento: muovi ${pezzoIn(g.ch, b.from)} in ${b.from} (freccia blu). Prova a capire perché è la mossa migliore.`);
  aggiornaGioco([{ from: b.from, to: b.to, colore: '#1d6fd1' }]);
};
function pezzoIn(ch, casa) { const p = ch.get(casa); return p ? { p: 'il pedone', n: 'il cavallo', b: "l'alfiere", r: 'la torre', q: 'la donna', k: 'il re' }[p.type] : ''; }

$('gioca-annulla').onclick = () => {
  const g = gioco;
  if (!g || g.attesa || g.abbandonata) return;
  if (g.finita) { g.finita = false; }
  const n = g.ch.turn() === g.mio ? 2 : 1;
  for (let i = 0; i < n && g.ch.history().length; i++) g.ch.undo();
  g.token = Math.random();
  messaggio('Mossa annullata.');
  if (g.ch.turn() === g.mio) turnoGiocatore(); else mossaMotore();
};
$('gioca-abbandona').onclick = () => {
  const g = gioco;
  if (!g || g.finita) return;
  if (!g.ch.history().length) { messaggio('La partita non è ancora cominciata.'); return; }
  if (!confirm('Vuoi abbandonare la partita? Conta come persa.')) return;
  finePartita(true);
};
/** Guarda una posizione passata della partita (k = mosse giocate da mostrare, null = posizione attuale) */
function vistaGioco(k) {
  const g = gioco;
  if (!g) return;
  const n = g.ch.history().length;
  g.vista = k == null || k >= n ? null : Math.max(0, k);
  aggiornaGioco();
}
const posGioco = () => gioco ? (gioco.vista ?? gioco.ch.history().length) : 0;
$('gioca-inizio').onclick = () => vistaGioco(0);
$('gioca-indietro').onclick = () => vistaGioco(posGioco() - 1);
$('gioca-avanti').onclick = () => vistaGioco(posGioco() + 1);
$('gioca-fine').onclick = () => vistaGioco(null);
document.addEventListener('keydown', e => {
  if (!$('vista-gioca').classList.contains('attiva') || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
  if (e.key === 'ArrowLeft') vistaGioco(posGioco() - 1);
  if (e.key === 'ArrowRight') vistaGioco(posGioco() + 1);
});

$('gioca-gira').onclick =() => { sGioca.gira(); if (gioco) aggiornaGioco(); };
$('gioca-mostra-eval').onchange = () => gioco && aggiornaGioco();

// ------------------------------------------------------------------ ESERCIZI
const sEs = new Scacchiera($('es-scacchiera'), { onMossa: mossaEsercizio });
let es = null; // {tipo, ch, soluzione[], passo, sbagliato, ...}

const TEMA_DA_TIPO = { 'pezzo-perso': 'hangingPiece', 'tattica-mancata': 'fork', 'matto-mancato': 'mateIn2', 'matto-subito': 'defensiveMove', 'apertura': 'opening', 'posizionale': 'middlegame' };
const NOMI_TEMI = { hangingPiece: 'pezzo in presa', fork: 'forchetta', pin: 'inchiodatura', mateIn1: 'matto in 1', mateIn2: 'matto in 2', mateIn3: 'matto in 3', opening: 'apertura', endgame: 'finale', middlegame: 'mediogioco', defensiveMove: 'difesa', short: 'breve', long: 'lungo', advantage: 'vantaggio', crushing: 'decisivo', mate: 'matto', skewer: 'infilata', discoveredAttack: 'attacco di scoperta', sacrifice: 'sacrificio', deflection: 'deviazione', attraction: 'attrazione', backRankMate: 'matto sull\'ultima traversa', promotion: 'promozione', rookEndgame: 'finale di torre', pawnEndgame: 'finale di pedoni', oneMove: 'una mossa', master: 'partita di maestri', kingsideAttack: 'attacco al re', quietMove: 'mossa tranquilla', zugzwang: 'zugzwang', trappedPiece: 'pezzo intrappolato', capturingDefender: 'cattura del difensore', intermezzo: 'mossa intermedia', exposedKing: 're esposto' };

viste.esercizi = () => {
  $('es-tema-box').classList.toggle('nascosto', $('es-tipo').value !== 'tattica');
  contoEsercizi();
  if (!es || es.tipo !== $('es-tipo').value) nuovoEsercizio();
};
$('es-tipo').onchange = () => { viste.esercizi(); nuovoEsercizio(); };
$('es-tema').onchange = () => nuovoEsercizio();
$('es-prossimo').onclick = () => nuovoEsercizio();

function contoEsercizi() {
  const e = D().esercizi, g = A.giorno();
  $('es-conto').innerHTML = `Oggi: ${g.tatticaOk} tattiche risolte, ${g.ripasso} errori ripassati · In tutto: ${e.risolti}/${e.tentati} risolti al primo colpo · Serie: ${e.serie} (record ${e.serieMax})`;
}

function testoEs(h) { $('es-testo').innerHTML = h; }

async function nuovoEsercizio() {
  if ($('es-tipo').value === 'errori') return nuovoErrore();
  let tema = $('es-tema').value;
  if (tema === 'auto') { const c = consiglioPrincipale(); tema = c ? TEMA_DA_TIPO[c.tipo] : 'mix'; }
  testoEs('Carico un esercizio da Lichess…');
  try {
    const r = await fetch('https://lichess.org/api/puzzle/next' + (tema !== 'mix' ? '?angle=' + tema : ''), { headers: { Accept: 'application/json' } });
    if (!r.ok) throw new Error('Lichess risponde ' + r.status);
    const j = await r.json();
    const ch = new Chess();
    ch.loadPgn(j.game.pgn);
    const col = ch.turn();
    es = { tipo: 'tattica', ch, col, soluzione: j.puzzle.solution, passo: 0, sbagliato: false, finito: false, info: j.puzzle };
    sEs.orient = col;
    const temi = (j.puzzle.themes || []).map(t => NOMI_TEMI[t]).filter(Boolean).slice(0, 3).join(', ');
    testoEs(`<h2>Muove il ${col === 'w' ? 'Bianco' : 'Nero'}: trova la mossa migliore</h2>
      <p class="nota">Difficoltà ${j.puzzle.rating}${temi ? ' · temi: ' + temi : ''}</p>`);
    const st = ch.history({ verbose: true }); const u = st[st.length - 1];
    sEs.imposta({ ch, ultima: u ? { from: u.from, to: u.to } : null, mobile: col, frecce: [], segni: [] });
  } catch (e) {
    testoEs(`⚠ Non riesco a caricare l'esercizio (${esc(e.message)}). Controlla la connessione e premi "Prossimo esercizio".`);
  }
}

function errorePerRipasso() {
  const lista = [];
  for (const p of Object.values(D().partite)) {
    if (!p.pos || !p.riass || !p.riass.errori.some(e => e.classe !== 'imprecisione')) continue;
    const r = costruisciRevisione(p.pgn, p.pos, p.mioColore);
    r.mosse.filter(m => m.col === p.mioColore && (m.classe === 'errore' || m.classe === 'grave') && m.best)
      .forEach(m => lista.push({ m, avv: p.meta ? p.meta.avversario : '' }));
  }
  return lista;
}

function nuovoErrore() {
  const lista = errorePerRipasso();
  if (!lista.length) {
    es = { tipo: 'errori' };
    sEs.imposta({ ch: new Chess(), mobile: null, frecce: [], segni: [] });
    testoEs('Non hai ancora errori da ripassare. Analizza qualche partita in <b>Partite</b>: i tuoi errori diventano esercizi.');
    return;
  }
  const { m, avv } = lista[Math.floor(Math.random() * lista.length)];
  const ch = new Chess(m.fenPrima);
  es = { tipo: 'errori', ch, col: m.col, m, sbagliato: false, finito: false };
  sEs.orient = m.col;
  testoEs(`<h2>Una tua partita${avv ? ' contro ' + esc(avv) : ''}: trova la mossa giusta</h2>
    <p>Muove il ${m.col === 'w' ? 'Bianco' : 'Nero'}. In partita avevi ${m.descr} <span class="nota">(${m.sanIt})</span>: era un ${CLASSI[m.classe].nome.toLowerCase()}. Trova la mossa giusta.</p>`);
  sEs.imposta({ ch, ultima: null, mobile: m.col, frecce: [], segni: [] });
}

async function mossaEsercizio(mv) {
  if (!es || es.finito) return;
  const ch = es.ch;
  const uci = aUci(mv);
  sEs.frecce = [];
  if (es.tipo === 'tattica') {
    const atteso = es.soluzione[es.passo];
    const m = giocaUci(ch, uci);
    if (!m) return;
    if (uci === atteso || ch.isCheckmate()) {
      es.passo++;
      if (es.passo >= es.soluzione.length || ch.isCheckmate()) return fineEsercizio(true);
      sEs.imposta({ ch, ultima: { from: m.from, to: m.to }, mobile: null });
      testoEs($('es-testo').innerHTML.replace(/<p class="esito">.*<\/p>/, '') + '<p class="esito">✓ Giusto! Continua…</p>');
      setTimeout(() => {
        const r = giocaUci(ch, es.soluzione[es.passo]);
        es.passo++;
        sEs.imposta({ ch, ultima: r ? { from: r.from, to: r.to } : null, mobile: es.col });
      }, 450);
    } else {
      es.sbagliato = true;
      sEs.imposta({ ch, ultima: { from: m.from, to: m.to }, mobile: null });
      testoEs($('es-testo').innerHTML.replace(/<p class="esito">.*<\/p>/, '') + '<p class="esito">✗ Non è questa. Riprova.</p>');
      setTimeout(() => { ch.undo(); sEs.imposta({ ch, ultima: null, mobile: es.col }); }, 600);
    }
    return;
  }
  // i miei errori
  const fen = ch.fen();
  const m = giocaUci(ch, uci);
  if (!m) return;
  sEs.imposta({ ch, ultima: { from: m.from, to: m.to }, mobile: null });
  let ok = uci === es.m.best || ch.isCheckmate();
  if (!ok) {
    testoEs($('es-testo').innerHTML.replace(/<p class="esito">.*<\/p>/, '') + '<p class="esito">Controllo la tua mossa…</p>');
    const t = terminale(ch);
    const ev = t || evDa(await motore().analizza(ch.fen(), { profondita: 14 }), ch.turn());
    ok = vittoriaPer(es.m.evPrima, es.col) - vittoriaPer(ev, es.col) < 5;
  }
  if (ok) return fineEsercizio(true, uci === es.m.best ? '' : 'Non è la mossa del motore, ma va bene anche questa.');
  es.sbagliato = true;
  testoEs($('es-testo').innerHTML.replace(/<p class="esito">.*<\/p>/, '') + '<p class="esito">✗ Non ancora: riprova.</p>');
  setTimeout(() => { ch.load(fen); sEs.imposta({ ch, ultima: null, mobile: es.col }); }, 700);
}

function fineEsercizio(risolto, nota = '') {
  es.finito = true;
  const primoColpo = risolto && !es.sbagliato;
  if (es.tipo === 'tattica') A.esercizioFatto(primoColpo);
  else { A.segna('ripasso'); }
  let h = $('es-testo').innerHTML.replace(/<p class="esito">.*<\/p>/, '');
  h += risolto ? `<p class="esito">🎉 ${primoColpo ? 'Risolto al primo colpo!' : 'Risolto.'} ${nota}</p>` : '';
  if (es.tipo === 'errori') h += `<div class="spiega-testo">${es.m.righe.map(r => `<p>${r}</p>`).join('')}</div>`;
  testoEs(h);
  sEs.imposta({ mobile: null });
  contoEsercizi();
}

$('es-aiuto').onclick = () => {
  if (!es || !es.ch || es.finito) return;
  const best = es.tipo === 'tattica' ? es.soluzione[es.passo] : es.m.best;
  const b = daUci(best);
  es.sbagliato = true;
  sEs.imposta({ frecce: [{ from: b.from, to: b.to, colore: '#2f8f2f' }] });
  if (es.tipo === 'errori') {
    testoEs($('es-testo').innerHTML + `<div class="spiega-testo">${es.m.righe.map(r => `<p>${r}</p>`).join('')}</div>`);
  }
};

// ------------------------------------------------------------------ STATISTICHE
viste.statistiche = () => {
  const d = D();
  const partite = Object.values(d.partite).filter(p => p.riass).sort((a, b) => (a.meta?.data || 0) - (b.meta?.data || 0));
  const giorni = Object.keys(d.giorni).filter(A.giornoAttivo);
  const complete = Object.keys(d.giorni).filter(A.schedaCompleta).length;
  let serieMax = 0, s = 0, prec = null;
  giorni.sort().forEach(g => { const x = new Date(g); s = prec && (x - prec) / 864e5 === 1 ? s + 1 : 1; serieMax = Math.max(serieMax, s); prec = x; });
  const precs = partite.map(p => p.riass.precisione).filter(v => v != null);
  const media = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
  const ultime = precs.slice(-5), prime = precs.slice(0, Math.min(5, precs.length - ultime.length));
  const e = d.esercizi;
  const al = d.allenatore;
  const vinte = al.filter(p => p.risultato === 'vinta');
  const livMax = vinte.length ? Math.max(...vinte.map(p => p.livello)) : null;

  // errori per tipo e per fase (solo errori ed errori gravi)
  const tipi = {}, fasi = { apertura: 0, mediogioco: 0, finale: 0 };
  partite.forEach(p => p.riass.errori.filter(x => x.classe !== 'imprecisione').forEach(x => { tipi[x.tipo] = (tipi[x.tipo] || 0) + 1; fasi[x.fase]++; }));
  const totErr = Object.values(tipi).reduce((a, b) => a + b, 0);
  const tipiOrd = Object.entries(tipi).sort((a, b) => b[1] - a[1]);

  // calendario delle ultime 5 settimane
  const cal = [];
  const lun = new Date(); lun.setDate(lun.getDate() - ((lun.getDay() + 6) % 7) - 28);
  for (let i = 0; i < 35; i++) { const x = new Date(lun); x.setDate(lun.getDate() + i); cal.push(A.oggi(x)); }

  $('stat-contenuto').innerHTML = `
    <div class="pannello"><h2>Il tuo allenamento</h2>
      <div class="kpi-riga">
        <div class="kpi"><b>${giorni.length}</b><span>giorni di allenamento</span></div>
        <div class="kpi"><b>🔥 ${A.serieGiorni()}</b><span>serie attuale (record ${serieMax})</span></div>
        <div class="kpi"><b>${complete}</b><span>schede complete</span></div>
        <div class="kpi"><b>${partite.length}</b><span>partite analizzate</span></div>
      </div>
      <div class="calendario">${NOMI_GIORNI.map(n => `<div class="nota">${n}</div>`).join('')}${cal.map(g => `<div class="giorno ${A.schedaCompleta(g) ? 'piena' : A.giornoAttivo(g) ? 'mezza' : ''} ${g === A.oggi() ? 'oggi' : ''}" title="${g}"></div>`).join('')}</div>
    </div>

    <div class="pannello"><h2>Precisione nelle tue partite</h2>
      ${precs.length ? `<div class="kpi-riga">
        <div class="kpi"><b>${pct(media(precs))}</b><span>media</span></div>
        <div class="kpi"><b>${pct(media(ultime))}</b><span>ultime 5 partite</span></div>
        ${prime.length ? `<div class="kpi"><b>${(media(ultime) - media(prime) >= 0 ? '+' : '') + Math.round(media(ultime) - media(prime))}</b><span>punti rispetto alle prime</span></div>` : ''}
        <div class="kpi"><b>${pct(Math.max(...precs))}</b><span>record</span></div>
      </div>
      <div class="grafico">${precs.slice(-20).map(v => `<div style="height:${Math.max(4, v)}%"><span>${Math.round(v)}</span></div>`).join('')}</div>`
      : '<p class="nota">Analizza qualche partita per vedere i grafici.</p>'}
    </div>

    <div class="pannello"><h2>Dove sbagli</h2>
      ${totErr ? `<table class="tabella"><tr><th>Tipo di errore</th><th>Volte</th><th>Per partita</th></tr>
        ${tipiOrd.map(([t, n]) => `<tr><td>${NOMI_TIPO[t]}</td><td>${n}</td><td>${(n / partite.length).toFixed(1)}</td></tr>`).join('')}</table>
        <p><b>Per fase:</b> apertura ${fasi.apertura} · mediogioco ${fasi.mediogioco} · finale ${fasi.finale}</p>
        <div class="consiglio"><b>Il tuo punto debole: ${NOMI_TIPO[tipiOrd[0][0]]}.</b> ${CONSIGLI_TIPO[tipiOrd[0][0]]}</div>
        ${fasi.finale > fasi.mediogioco && fasi.finale > fasi.apertura ? '<div class="consiglio">Sbagli soprattutto nei finali: scegli il tema "Finali" negli esercizi.</div>' : ''}`
      : '<p class="nota">Ancora nessun errore registrato.</p>'}
    </div>

    <div class="pannello"><h2>Esercizi e partite con l'allenatore</h2>
      <div class="kpi-riga">
        <div class="kpi"><b>${e.tentati ? Math.round(e.risolti / e.tentati * 100) + '%' : '–'}</b><span>esercizi al primo colpo (${e.risolti}/${e.tentati})</span></div>
        <div class="kpi"><b>${e.serieMax}</b><span>record di esercizi di fila</span></div>
        <div class="kpi"><b>${vinte.length}/${al.length}</b><span>partite vinte con l'allenatore</span></div>
        <div class="kpi"><b>${livMax != null ? livelloNome(livMax) : '–'}</b><span>livello più alto battuto</span></div>
      </div>
    </div>`;
};

// ------------------------------------------------------------------ IMPOSTAZIONI
viste.impostazioni = () => {
  const imp = D().impostazioni;
  $('imp-profondita').value = imp.profondita;
  $('imp-ai-url').value = imp.ai.url; $('imp-ai-modello').value = imp.ai.modello; $('imp-ai-chiave').value = imp.ai.chiave;
  const n = Object.keys(D().partite).length;
  $('imp-dati').textContent = `${n} partite salvate in questo browser.`;
};
$('imp-profondita').onchange = () => { D().impostazioni.profondita = +$('imp-profondita').value; A.salva(); };
['url', 'modello', 'chiave'].forEach(k => $('imp-ai-' + k).onchange = () => { D().impostazioni.ai[k] = $('imp-ai-' + k).value.trim(); A.salva(); });
$('imp-ai-prova').onclick = async () => {
  ['url', 'modello', 'chiave'].forEach(k => D().impostazioni.ai[k] = $('imp-ai-' + k).value.trim());
  A.salva();
  $('imp-ai-esito').textContent = 'Provo…';
  try { const t = await chiediAI('Rispondi solo con: pronto', 'Rispondi in italiano.'); $('imp-ai-esito').textContent = '✓ Collegata: ' + t.slice(0, 60); }
  catch (e) { $('imp-ai-esito').textContent = '✗ Non risponde (' + e.message + '). L\'app funziona lo stesso senza AI.'; }
};
$('imp-cancella').onclick = () => {
  if (confirm('Cancellare partite analizzate, statistiche e giorni di allenamento? Non si può annullare.')) { A.cancellaTutto(); viste.impostazioni(); }
};

// ------------------------------------------------------------------ avvio
motore(); // il motore si scalda subito
vai('oggi');
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
