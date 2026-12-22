# Rapporto di verifica e fattibilità

**Stato del rilascio · sospeso.** Sono stati eseguiti i controlli locali su dati sintetici. Nessun deployment, account reale, invio a Telegram, acquisto o collegamento alla fatturazione. Nessun URL di produzione confermato.

## Verifiche eseguite

| Comando | Risultato finale |
| --- | --- |
| npm ci in copia pulita, npm run spec, npm run typecheck, npm run lint | Exit 0. OpenAPI rigenerata identica |
| EMULATOR=1 AUTH_EMULATOR=1 npm test | Exit 0. 5 file, 25 prove superate, zero saltate |
| npm run build | Exit 0. Manifest e service worker generati, 23 voci di precache |
| npx wrangler deploy --dry-run | Exit 0. Worker 203,13 KiB gzip, nessuna pubblicazione |
| npx wrangler dev --local | /api/health HTTP 200, /api/me senza configurazione HTTP 503 |
| npm audit | Exit 0. Zero vulnerabilità segnalate al controllo. Restano avvisi npm su dipendenze di build deprecate e avvisi del bundler sulle direttive use client |
| URL_TEST=http://localhost:4173/protocollo-f/ OFFLINE=1 npm run e2e | Exit 0. Chromium, desktop e 320 px, demo, rilascio anticipato, pressione, completamento, storico, reset, conferma accessibile, uscita e ricarica offline |
| npm run admin-test | Exit 0. Interfaccia a 390 px con autenticazione sostituita nel solo test, dominio in memoria, emissione, PIN, download certificato, accodamento prova, sospensione ed export |
| node recovery.mjs /tmp/pf-fake.json | Exit 0. Verifica del registro fittizio esportato, nessuna scrittura |

I test coprono firma custom e scambio su Firebase Auth Emulator, JWT firmati con chiavi di prova, UID e provider, sessioni, versione, revoca, Turnstile simulato, limiti globali e per origine, CORS e configurazione assente. Due transazioni REST concorrenti sul Firestore Emulator hanno creato una sola missione e una sola notifica. Il test usa autorizzazione locale owner e simula OAuth. Non attesta privilegi IAM reali. Sono verificati anche conflitto sullo stesso ID, risposta persa, ripristino, isolamento, scadenza bisestile, ora legale e transizioni. Le prove Telegram simulano 429, 500, eccezione di rete, lease, limite tentativi, riservatezza, utente estraneo e callback duplicata.

L'emulatore Auth integrato in firebase-tools è stato avviato direttamente su 127.0.0.1:9099. Le prime prove prima dell'avvio non si collegavano. L'ulteriore tentativo CLI ha trovato la porta già occupata. Le esecuzioni finali con i due emulatori attivi sono passate. La pipeline GitHub stessa rimane da eseguire.

Verificate entrambe le pagine del facsimile tramite rendering e controllo visivo. Decodificato dal PDF il QR con il solo URL dimostrativo https://example.org/protocollo-f/. Testati il tagliando, due certificati su quattro pagine e la modalità a basso consumo. Stampare in formato A4 orizzontale, scala 100%, fronte-retro sul lato corto. Verificare su carta comune l'allineamento del retro e il ritaglio A5 di 210 × 148 mm.

## Risorse e costi

Eseguito `node benchmark.mjs` con Node 24 su Cloud. Due HMAC e generazione di un custom token con importazione della chiave, su 101 campioni. CPU del processo in millisecondi, primo campione 8,047, mediana dei successivi 1,602, percentile 95 pari a 3,204. Sono esclusi rete, verifica ID token, inizializzazione del processo, Firestore, Turnstile e Telegram. Questo dato non certifica il rispetto dei 10 ms dei Workers Free indicati nel PRD.

Per 10 operatori con 10 minuti di missione attiva al giorno sono previsti circa 400 polling, 800 letture a dati invariati (operatore e revisione). Un'ora di pannello visibile aggiunge 120 controlli di revisione. Aggiungere 288 interrogazioni giornaliere outbox più una di pulizia, le riletture dopo modifiche, accessi, storico e transazioni. Batch massimo tre notifiche per turno. Con un fallimento ripetuto e molti accessi abusivi la quota può esaurirsi. La pulizia giornaliera rimuove al massimo tre contatori scaduti per ciclo e può accumulare arretrati. Il blocco logico scade indipendentemente dalla pulizia.

Il progetto non richiede un pagamento entro le quote dei piani previsti. Riferimenti PRD da verificare prima del go-live, 100.000 richieste Workers al giorno, 50.000 letture Firestore, 20.000 scritture, 20.000 eliminazioni al giorno, 1 GiB di spazio. Misurare il profilo effettivo con dashboard reale, inclusi picchi, attivazioni, OAuth a freddo, callback, invio immediato e cron. Non autorizzare il rilascio in caso di sforamento.

## Checklist aperta

- [ ] Configurare account e segreti, autorizzazioni minime IAM, chiavi pubbliche, dominio Turnstile e blocco Firestore da client. Verificare firme, revoche e rinnovo contro servizi reali.
- [ ] Eseguire CI remota e distribuzione HTTPS di prova. Verificare scope, CORS, link da QR e Telegram, service worker e aggiornamento durante richiesta interrotta.
- [ ] Verificare Telegram su telefono bloccato, modalità privata e completa, transizioni da chat e pannello, recupero da timeout e cron. La consegna può duplicarsi se la risposta esterna viene persa.
- [ ] Provare iPhone Safari e PWA standalone, Android Chrome e PWA, popup Google, tastiera, VoiceOver e TalkBack, contrasto, riduzione movimento, audio, vibrazione, rete lenta e riapertura. Nessuna certificazione WCAG.
- [ ] Collaudare dal vivo con dati sintetici due dispositivi, scadenza, ripristino, rotazione PIN, indisponibilità e riconciliazione. Verificare i limiti CPU e subrequest su Workers Free.
- [ ] Stampare e scansionare il certificato vero con entrambi i telefoni. Provare nomi e dediche reali prima della stampa definitiva. I font standard del PDF non coprono ogni sistema di scrittura.
- [ ] Provare recupero completo in ambiente isolato. È disponibile il validatore locale, il ripristino operativo richiede intervento controllato.

## Limiti di implementazione

Il modello fisico usa documenti JSON con campi indicizzati separati e gli stessi UUID come codici e chiavi. Le risposte OpenAPI hanno un involucro generico. Il pannello ricarica gli elenchi interi dopo una variazione. La configurazione dinamica copre manutenzione, sblocco e riservatezza, altri limiti sono nel codice. Il profilo usa un'identità testuale. Il sistema è dimensionato per un piccolo gruppo familiare. La sicurezza e la disponibilità continuativa non sono state validate in produzione.

## Copia HTML autonoma

`node offline.mjs` e `PORTABLE=1 npm run e2e` completati con exit 0. La policy del browser Cloud blocca la navigazione diretta file://. Il test ha quindi caricato gli stessi byte HTML come risposta locale intercettata da Playwright. La grafica è incorporata e non sono state osservate richieste API. L'apertura diretta da un file scaricato è da verificare sul dispositivo destinatario.
