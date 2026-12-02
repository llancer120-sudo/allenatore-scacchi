# ♞ Allenatore di scacchi

App gratuita in italiano per migliorare a scacchi, come un'app da palestra.
Si apre dal browser, dal telefono o dal PC, e si può installare come app.
Non servono account, abbonamenti o chiavi.

**Apri l'app:** https://llancer120-sudo.github.io/allenatore-scacchi/

## Cosa fa

- **Oggi: la scheda di allenamento.** Ogni giorno ci sono un riscaldamento di tattica, una partita con l'allenatore e la revisione di una tua partita. Ogni voce si spunta da sola quando la completi. Ci sono anche la serie di giorni di fila e l'obiettivo di 4 schede a settimana.
- **Partite.** Scrivi il tuo nome utente di Chess.com o di Lichess e l'app prende le tue ultime partite dalle loro API pubbliche e gratuite. In alternativa puoi incollare il testo PGN della partita.
- **Revisione.** Stockfish 18 gira nel browser e analizza ogni mossa. Ogni mossa viene classificata così: migliore, ottima, buona, imprecisione, errore, errore grave. Per ogni partita c'è la precisione in %, calcolata con la stessa formula di Lichess. Per ogni errore l'app ti dice perché è sbagliato, per esempio "hai lasciato l'alfiere senza difesa", "c'era matto in 2" oppure "potevi prendere la torre", e mostra la mossa giusta con una freccia. Sotto ogni linea spiegata c'è il pulsante **♟ Guarda sulla scacchiera**, che fa vedere la linea mossa per mossa (avanti, indietro, "Rivedi tutta"); si può anche toccare un passo della spiegazione.
- **Gioca.** Giochi contro il computer, su 7 livelli. L'allenatore ti avvisa subito quando sbagli e ti lascia riprovare la mossa. Ci sono anche il pulsante "Suggerimento" e il livello che si adatta: sale dopo 2 vittorie di fila e scende dopo 3 sconfitte di fila.
- **Esercizi.** Puoi fare i puzzle gratuiti di Lichess, scelti in base ai tuoi errori, oppure ripassare le posizioni in cui hai sbagliato nelle tue partite.
- **Statistiche.** Trovi:
  - i giorni di allenamento e il calendario;
  - la precisione nel tempo;
  - dove sbagli, per tipo di errore e per fase della partita;
  - i record e i risultati con l'allenatore.

Tutto resta salvato nel tuo browser (localStorage). Su un altro telefono o browser si riparte da zero.

## Allenatore AI (facoltativo)

L'app funziona da sola. Se vuoi spiegazioni più discorsive, in **⚙ Impostazioni** puoi collegare un'AI tua. Va bene qualsiasi server compatibile con le API di OpenAI. Per esempio, con [Ollama](https://ollama.com) sul PC:

- Indirizzo: `http://localhost:11434/v1`
- Modello: per esempio `qwen2.5:7b`

Nella revisione compare allora il pulsante **Chiedi all'AI**. Con Ollama sullo stesso PC funziona subito.

Per usarla dal telefono servono due cose:
- un indirizzo **https**, per esempio con un tunnel;
- la variabile `OLLAMA_ORIGINS` che permetta `https://llancer120-sudo.github.io`.

Se l'AI non risponde, l'app continua con le sue spiegazioni.

## Come funziona dentro

È un sito statico, senza server e senza installazioni. Le librerie si scaricano da internet a ogni apertura:

- [Stockfish 18 lite](https://github.com/nmrugg/stockfish.js) (GPL-3.0), da unpkg. Se non parte, l'app usa Stockfish 10 asm.js.
- [chess.js](https://github.com/jhlywa/chess.js) (BSD-2), da jsDelivr.
- I pezzi "cburnett" (CC BY-SA 3.0), dal repository di [Lichess](https://github.com/lichess-org/lila).
- Partite e puzzle dalle API pubbliche di [Lichess](https://lichess.org/api) e [Chess.com](https://www.chess.com/news/view/published-data-api).

Le spiegazioni degli errori usano regole fisse: materiale perso o vinto lungo la linea del motore, matti, principi d'apertura. Non c'è nessuna AI obbligatoria.

Per provarla sul PC:

```
python -m http.server 8791
```

Poi apri http://localhost:8791

Progetto indipendente, non collegato a Lichess né a Chess.com. Codice con licenza MIT (vedi LICENSE).
