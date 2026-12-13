# Fuori Rotta · Viaggi

App web per l'iPhone: programma giorno per giorno, mappa, codici delle prenotazioni, cose da fare, conti e note di ogni viaggio. Funziona anche senza rete.

## Installarla

1. Aprite il link dell'app in **Safari** sull'iPhone.
2. Toccate **Condividi**, poi **Aggiungi alla schermata Home**.
3. Aprite l'app dall'icona **Viaggi** e importate lì i vostri viaggi: Safari e l'app installata non condividono i dati.

## Dove stanno i dati

Solo sul telefono, nell'archivio dell'app (IndexedDB). Questo repository contiene soltanto il codice: niente viaggi, nomi o codici di prenotazione.
Per fare un backup, o passare un viaggio a qualcuno: menu ⋯ del viaggio → **Esporta file .json**. Per riaprirlo: **Importa un viaggio**.

## Cosa fa

- **Giorni**: tappe con orari, alternative (due ristoranti per la stessa cena), piani B, mappa del giorno.
- **Mappa**: tutto il viaggio, un colore per giorno; tocca un punto per i dettagli e il link a Mappe.
- **Consigli**, **Prenota** (codici con tasto Copia e lista delle cose da fare), **Conti**, **Note**.
- **Modifica**: ogni cosa si aggiunge, si cambia, si sposta o si elimina. I posti si cercano per nome o si scelgono sulla mappa.
- **Conti**: stessa logica del foglio Excel (tipi T/H/L/F/E, pagato e da pagare, mezzi di pagamento, chi ha pagato); tasto **+ Spesa** per le spese sul posto; esportazione in Excel.
- **Fatelo preparare a Claude**: copia un testo con le istruzioni e lo schema, lo incollate in una chat con Claude, poi incollate la risposta nell'app.
- **Mappa offline**: menu ⋯ → «Scarica mappa offline» scarica i dintorni di tutte le tappe.

## Servizi esterni

Mappa: OpenFreeMap, dati © OpenStreetMap. Ricerca indirizzi: Nominatim, con Photon come riserva, solo quando si preme «Cerca».
Librerie incluse: MapLibre GL JS (BSD-3), ExcelJS (MIT). Caratteri: Unbounded, Instrument Sans, IBM Plex Mono (SIL OFL).

## Aggiornare l'app

Dopo aver cambiato i file, aumentate `VERSION` in `sw.js`: i telefoni scaricano la nuova versione alla riapertura successiva.
