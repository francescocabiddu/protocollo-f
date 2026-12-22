# Manuale di Francesco

## Uso ordinario

Effettua l'accesso Google con il tuo account protetto. Se una scrittura o un'esportazione viene rifiutata dopo cinque minuti, usa **Riautentica con Google**. In Emissione registra nome, data e dedica. Annota il PIN al momento della generazione, stampa il tagliando se occorre e nascondilo. Se la risposta va persa aggiorna prima l'elenco. Per un voucher già creato rigenera il PIN senza emetterne un secondo.

Nella scheda Voucher cerca il titolare e apri il dettaglio. Puoi cambiare il nome e la validità, revocare sessioni, disabilitare l'operatore, revocare il voucher o rigenerare il PIN. Il ripristino annulla soltanto una richiesta non completata su voucher valido non revocato, richiede motivo e conferma e mantiene gli eventi. Cambiare la data di inizio modifica anche la scadenza. Ristampa dopo una modifica. Dopo la scadenza usa Rinnova per conservare identità e storico.

In Missioni rispondi con un messaggio e avanza di un solo stato per volta. In Telegram invia una prova e consulta i tentativi. La modalità riservata invia solo codice e collegamento al pannello. Quella completa invia anche briefing, luogo e orario a Telegram e abilita pulsanti. Informane le persone interessate prima di abilitarla. Il cambio di modalità non rimuove messaggi già consegnati. In caso di errore definitivo verifica token, chat e permessi, quindi scegli Riprova. Non ripristinare il voucher per problemi Telegram.

## Controlli

Ogni mese verifica prova Telegram, errori, cron, quote e dipendenze. Prima di ogni rinnovo o intervento importante usa Registro → Esporta registro JSON. Conserva il file cifrato in un archivio privato e proteggi le copie stampate. Il registro include dati personali. Non inviarlo in chat e non caricarlo in Git. Lo storico non viene eliminato alla scadenza. Rivaluta annualmente l'utilità di conservarlo. Concorda eventuali richieste di accesso, rettifica ed eliminazione con le persone interessate.

Se un segreto viene esposto, sospendi le mobilitazioni, revoca e sostituisci il segreto presso il fornitore e sul Worker, verifica gli accessi, invalida le sessioni e rigenera tutti i PIN in caso di esposizione del pepper. Se è coinvolta la chiave di servizio, blocca anche gli accessi IAM compromessi. Dopo una sospensione controlla missioni già consumate, richieste pendenti e stato dell'outbox.

## Recupero

1. Lavora su una copia privata. `node recovery.mjs /percorso/registro.json` valida localmente versione, campi essenziali, riferimenti e consumi. Nessun caricamento, nessuna scrittura. Non usare dati personali negli emulatori condivisi.
2. Confronta la data dell'export con le ultime operazioni. Verifica manualmente ogni consumo successivo prima di procedere. Se non è possibile stabilirlo, lascia il voucher sospeso.
3. Predisponi un ambiente isolato senza bot, cron o chiavi di produzione. Prova il recupero su dati fittizi. Ricrea i documenti per ID, serializzando in data il JSON del record, con owner separato per i record personali. Preserva validità, generazione, riferimenti alle missioni, eventi e consumi. Genera ID univoci per gli eventi esportati senza ID. Imposta gli operatori disabilitati con versione incrementata e nessun verificatore. Imposta manutenzione attiva e ogni notifica importata senza due o lease, bloccata fino a revisione.
4. Verifica conteggi, relazioni, storico e rifiuto del secondo consumo. Non importare vecchie sessioni. Riemetti le credenziali con rotazione, verifica ogni operatore e riabilitalo individualmente. Riattiva il bot solo dopo aver escluso gli invii vecchi. Non esiste uno script che sovrascriva la produzione. Il recupero completo richiede un intervento tecnico controllato.
