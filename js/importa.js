// Partite dalle API pubbliche e gratuite di Lichess e Chess.com (non servono password).

export async function partiteLichess(utente, quante = 30) {
  const url = `https://lichess.org/api/games/user/${encodeURIComponent(utente)}?max=${quante}&pgnInJson=true&opening=true&clocks=false&evals=false`;
  const r = await fetch(url, { headers: { Accept: 'application/x-ndjson' } });
  if (r.status === 404) throw new Error('Utente non trovato su Lichess.');
  if (!r.ok) throw new Error('Lichess non risponde (' + r.status + '). Riprova tra poco.');
  const righe = (await r.text()).split('\n').filter(Boolean).map(l => JSON.parse(l));
  const u = utente.toLowerCase();
  return righe.filter(g => g.variant === 'standard' && g.pgn).map(g => {
    const nb = g.players.white.user ? g.players.white.user.name : `Computer liv. ${g.players.white.aiLevel || ''}`;
    const nn = g.players.black.user ? g.players.black.user.name : `Computer liv. ${g.players.black.aiLevel || ''}`;
    const mio = nb.toLowerCase() === u ? 'w' : 'b';
    return {
      id: 'li-' + g.id, sito: 'Lichess', bianco: nb, nero: nn, mioColore: mio,
      avversario: mio === 'w' ? nn : nb,
      risultato: !g.winner ? 'patta' : (g.winner === 'white') === (mio === 'w') ? 'vinta' : 'persa',
      data: g.createdAt, cadenza: g.speed, apertura: g.opening ? g.opening.name : '', pgn: g.pgn,
      link: 'https://lichess.org/' + g.id,
    };
  });
}

export async function partiteChessCom(utente, quante = 30) {
  const u = utente.toLowerCase();
  const ra = await fetch(`https://api.chess.com/pub/player/${encodeURIComponent(u)}/games/archives`);
  if (ra.status === 404) throw new Error('Utente non trovato su Chess.com.');
  if (!ra.ok) throw new Error('Chess.com non risponde (' + ra.status + '). Riprova tra poco.');
  const archivi = (await ra.json()).archives || [];
  const giochi = [];
  for (const a of archivi.slice().reverse()) {
    const r = await fetch(a);
    if (!r.ok) continue;
    giochi.push(...((await r.json()).games || []));
    if (giochi.length >= quante) break;
  }
  return giochi.filter(g => g.rules === 'chess' && g.pgn)
    .sort((a, b) => b.end_time - a.end_time).slice(0, quante)
    .map(g => {
      const mio = g.white.username.toLowerCase() === u ? 'w' : 'b';
      const me = mio === 'w' ? g.white : g.black;
      const patte = ['agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient'];
      const apertura = (g.pgn.match(/\[ECOUrl "[^"]*\/openings\/([^"]+)"\]/) || [])[1];
      return {
        id: 'cc-' + (g.uuid || g.url), sito: 'Chess.com', bianco: g.white.username, nero: g.black.username, mioColore: mio,
        avversario: mio === 'w' ? g.black.username : g.white.username,
        risultato: me.result === 'win' ? 'vinta' : patte.includes(me.result) ? 'patta' : 'persa',
        data: g.end_time * 1000, cadenza: g.time_class, apertura: apertura ? decodeURIComponent(apertura).replace(/-/g, ' ') : '',
        pgn: g.pgn, link: g.url,
      };
    });
}
