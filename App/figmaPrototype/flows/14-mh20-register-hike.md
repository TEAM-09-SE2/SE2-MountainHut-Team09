# 14 - MH-20 Registra un'escursione

Task di design assegnato: **MH-187**, sotto la storia **MH-167** sulla board. La proposta tecnica nel repository identifica la funzionalità come **MH-20**: l'associazione è basata sui rispettivi titoli, da confermare con il team. Attore: escursionista autenticato.

## Schermate e percorso

1. L'escursionista accede e apre [Registra un'escursione](../exports/screens/FirstDesignPrototype/31-RegistraEscursione.svg). L'ingresso **Le mie escursioni** nella navigazione apre l'elenco delle escursioni registrate, da cui si avvia la registrazione.
2. Può compilare destinazione e descrizione del percorso e aggiungere punti di passaggio nell'ordine previsto, oppure scegliere tra i [percorsi proposti](../exports/screens/FirstDesignPrototype/33-PercorsiProposti.svg). Inserisce poi data e ora di partenza prevista e di rientro previsto, nell'ora del rifugio (Europe/Rome). I nomi delle schermate sono dati di esempio: l'elenco reale è fisso e fornito con l'applicazione (issue 57). Nell'applicazione i percorsi proposti sono in un pannello accanto al modulo (sotto, su mobile), non in una schermata separata.
3. La scelta di un percorso proposto precompila una copia modificabile di destinazione, descrizione e punti di passaggio, mantenendo data e ora già inserite; non registra automaticamente e non modifica il modello. Se il modulo contiene già modifiche, chiedere conferma prima di sostituirle. L'utente può anche tornare al modulo senza scegliere.
4. **Registra escursione** salva il percorso dell'utente autenticato. Solo dopo risposta positiva mostrare la [conferma](../exports/screens/FirstDesignPrototype/35-EscursioneRegistrata.svg) con il riepilogo dei dati effettivamente salvati.
5. **Annulla** torna all'ingresso senza salvare, con conferma se il modulo è stato modificato.

## Stati e vincoli

- Destinazione, descrizione, partenza e rientro sono obbligatori; punti di passaggio facoltativi. Destinazione fino a 200 caratteri, descrizione fino a 1.000, massimo 20 punti da 100 caratteri ciascuno, non vuoti. Mostrare gli errori accanto ai campi, preservando i dati inseriti.
- Il catalogo può essere vuoto o non raggiungibile: distinguere i due stati e consentire la compilazione manuale. Un errore di salvataggio mantiene il modulo e offre una nuova prova; evitare invii duplicati durante il caricamento. Se l'escursione si sovrappone a un'altra già registrata, indicarlo mantenendo i dati inseriti.
- In assenza di accesso, indirizzare al login senza far credere che l'escursione sia stata salvata. Gli errori e le etichette sono testuali e accessibili da tastiera; su mobile i pannelli passano in colonna.
- La registrazione aiuta lo staff a comprendere l'itinerario ma non garantisce sicurezza e non sostituisce le procedure di soccorso. Il rientro previsto deve seguire la partenza (issue 51). Non c'è una scadenza per registrare, ma la partenza deve essere nel futuro, e un'escursione non può sovrapporsi a un'altra dello stesso escursionista (issue 62). Il monitoraggio dei rientri e le notifiche non fanno parte di MH-20.

Campi, limiti e regole sono definiti nel [contratto API di MH-20](../../../documentation/api.md#mh-20--register-a-hike) e nella [guida della storia](../../../documentation/stories_detail/MH-20-register-a-hike.md). Le schermate 31, 33 e 35 sono precedenti alla issue 51 e non mostrano data e ora di partenza e rientro.
