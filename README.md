# PROTOCOLLO F

Francesco Emergency Response System · PWA per un favore annuale. Esercitazione autonoma disponibile. Il rilascio del servizio reale è sospeso fino ai controlli descritti in [REPORT.md](REPORT.md).

## Avvio

Su Node 24, dalla cartella che contiene package-lock.json

```sh
npm ci
npm run dev
```

Aprire http://localhost:5173/protocollo-f/ e scegliere **Modalità esercitazione**. Non inserire un PIN reale. La simulazione funziona in memoria, riparte al ricaricamento e avanza ogni 4,5 secondi. Dopo il briefing sollevare la sicura, tenere premuto per tre secondi oppure scegliere la conferma in due passaggi. Per installazione e prova offline usare la build.

```sh
npm run build
npm run preview
```

Aprire http://localhost:4173/protocollo-f/ e attendere la prima installazione del service worker. Per il Worker separato eseguire `npm run api` e verificare http://localhost:8787/api/health. In assenza di configurazione le operazioni protette rispondono 503. Non usare dati veri con strumenti locali di sviluppo o tracciamento.

## Verifiche riproducibili

Servono Java 21, Poppler (pdftoppm e pdftotext) e Chromium. Impostare CHROME se il binario non è /usr/bin/chromium. Gli script riportano percorsi Linux. Chiudere prima eventuali altri emulatori sulle porte 8080 e 9099.

```sh
npm run typecheck
npm run lint
npm run spec
npm test
npx --yes firebase-tools@16.0.1 emulators:exec --only firestore,auth --project demo-fers 'EMULATOR=1 AUTH_EMULATOR=1 npm test'
npx wrangler deploy --dry-run
npm audit
```

Senza variabili, Vitest salta le due prove che richiedono gli emulatori. Con Vite dev sulla porta 5173 eseguire `npm run admin-test`, poi `node recovery.mjs /tmp/pf-fake.json`. Il test sostituisce l'identità nel browser di prova e usa le funzioni del dominio in memoria. Con preview sulla porta 4173 eseguire `URL_TEST=http://localhost:4173/protocollo-f/ OFFLINE=1 npm run e2e`. Usare sempre una build senza configurazione reale per queste prove.

## Mappa del progetto

- apps/web contiene React, HashRouter, PWA, SVG originali, interfaccia admin e stampa PDF locale.
- apps/api contiene Hono, autenticazione, transazioni REST, notifiche e cron. packages/model.ts contiene validazioni e stati condivisi. [OpenAPI](openapi.json) si rigenera con npm run spec.
- [Configurazione](SETUP.md) · [Rilascio](DEPLOYMENT.md) · [Manutenzione e recupero](MAINTENANCE.md) · [Guida regalo](GUIDA.md).

## Decisioni tecniche

La validità parte alla mezzanotte italiana, inclusa, e termina alla mezzanotte dell'anniversario, esclusa. Dal 29 febbraio la scadenza cade il 28 febbraio successivo, ultimo giorno stampato 27 febbraio. I timestamp persistiti sono millisecondi Unix. Il server determina l'operatività a ogni invio. L'ora desiderata è interpretata in Europe/Rome.

I codici OP-, PF- e F- con UUID sono anche le chiavi tecniche. Firestore conserva i record serializzati nel campo data con proiezioni owner e due per le query a indice singolo. Il file di indici compositi è vuoto intenzionalmente. Il registro requests conserva impronta e risultato senza PIN. Il valore settings/revision evita di rileggere gli elenchi a ogni polling invariato. Si conserva lo storico anche dopo scadenza. La scelta iniziale Telegram è riservata. La modalità completa consente le azioni in chat.

La grafica del paesaggio e gli emblemi sono originali. Font locali tramite Fontsource, Rajdhani, IBM Plex Mono e Inter con licenza OFL. Icone Lucide, licenza ISC. Le dipendenze Workbox e serialize-javascript sono fissate tramite overrides per la compatibilità della build e l'audit. Nessun servizio a pagamento configurato.

## Copia autonoma per esercitazione

`node offline.mjs` prepara Esercitazione.html nella cartella superiore al progetto. Il file incorpora grafica e font. Esclude i moduli amministrativi e i client reali e imposta una Content Security Policy che non consente connessioni di rete. Per provarlo con Playwright eseguire `PORTABLE=1 npm run e2e`. La PWA online resta la versione per la distribuzione tramite QR.
