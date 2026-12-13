// Entrare e uscire dall'app: nuovo viaggio, importa/esporta .json, «fatelo preparare a Claude», Excel, mappa offline.
import { h, uid, toast, copyText, shareOrDownload, isoDate, addDays, money } from "./util.js";
import { openSheet, closeSheet, text, area, date, check } from "./sheet.js";
import { normalizeTrip, blankTrip, putTrip, listTrips, deleteTrip } from "./store.js";
import { tileList, tileTemplate } from "./map.js";

const slug = (s) => (s || "viaggio").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "viaggio";

export function newTripSheet(onDone) {
  const t0 = addDays(isoDate(new Date()), 30);
  const title = text("Nome del viaggio", "", { placeholder: "Es. Giappone in primavera" }), place = text("Dove", "", { placeholder: "Es. Tokyo" });
  const s = date("Primo giorno", t0), e = date("Ultimo giorno", addDays(t0, 6));
  openSheet({ title: "Nuovo viaggio", body: [title.el, place.el, h("div", { class: "two" }, s.el, e.el), h("p", { class: "small muted" }, "Preparo un giorno vuoto per ogni data. Poi li riempite con Modifica, oppure fate preparare tutto a Claude dal menu.")],
    actions: [{ label: "Crea", cls: "primary", onClick: async () => {
      if (!s.get() || !e.get() || e.get() < s.get()) { toast("Controllate le date"); return; }
      // Persone e carte si ripetono da un viaggio all'altro: le prendo dall'ultimo modificato.
      const prev = (await listTrips()).sort((a, b) => (b.updated || "").localeCompare(a.updated || ""))[0];
      const trip = blankTrip({ title: title.get() || "Nuovo viaggio", start: s.get(), end: e.get(), place: place.get(), people: prev?.money?.people, methods: prev?.money?.methods });
      await putTrip(trip); closeSheet(); onDone(trip, true);
    } }] });
}

// Importa: file o testo incollato. Se l'id esiste già, chiede se sostituire.
export async function importText(raw) {
  let data;
  const m = raw.match(/\{[\s\S]*\}/);
  try { data = JSON.parse(m ? m[0] : raw); } catch { throw new Error("Il testo non è un file di viaggio valido (JSON)."); }
  if (!data || typeof data !== "object" || !Array.isArray(data.days)) throw new Error("Nel file manca l'elenco dei giorni (days).");
  const trip = normalizeTrip(data);
  const existing = (await listTrips()).find((t) => t.id === trip.id);
  if (existing && !window.confirm(`«${existing.title}» c'è già su questo telefono.\n\nOK: lo sostituisco con quello importato.\nAnnulla: lo importo come copia.`)) {
    trip.id = uid("v"); trip.title += " (copia)";
  }
  await putTrip(trip);
  return trip;
}

export function importSheet(onDone) {
  const file = h("input", { type: "file", accept: ".json,application/json,text/plain" });
  const paste = area("Oppure incollate il testo", "", { rows: 6, placeholder: '{"app":"fuori-rotta", …}' });
  const run = async (raw) => {
    try { const t = await importText(raw); closeSheet(); toast("Importato"); onDone(t); }
    catch (err) { toast(err.message); }
  };
  file.onchange = async () => { const f = file.files[0]; if (f) run(await f.text()); };
  openSheet({ title: "Importa un viaggio", body: [
    h("label", { class: "field" }, h("span", null, "Da un file"), file, h("small", { class: "help" }, "Il file .json che vi hanno mandato, o un vostro backup. Sull'iPhone lo trovate in File.")),
    paste.el],
    actions: [{ label: "Importa il testo", cls: "primary", onClick: () => paste.get() && run(paste.get()) }] });
}

export async function exportJson(trip) {
  const { updated, ...rest } = trip;
  const blob = new Blob([JSON.stringify(rest, null, 2)], { type: "application/json" });
  await shareOrDownload(`${slug(trip.title)}.json`, blob, trip.title);
}

/* Claude: un prompt da copiare in una chat, poi si incolla qui la risposta. */
const SCHEMA = `{
  "app": "fuori-rotta", "version": 1,
  "id": "breve-senza-spazi", "title": "Titolo", "kicker": "date · giorni · luogo", "intro": "2-3 frasi",
  "start": "AAAA-MM-GG", "end": "AAAA-MM-GG",
  "legs": [{"place": "Città", "nights": 2}],
  "days": [{
    "date": "AAAA-MM-GG", "title": "Titolo del giorno", "zone": "A → B", "drive": "tempi di spostamento",
    "sleep": "dove si dorme", "mood": "una parola", "tone": 1, "note": "avvisi pratici",
    "plans": [{"label": "", "stops": [{
      "when": "9:30 | Pranzo | Sera",
      "options": [{"label": "", "name": "Nome del posto", "desc": "1-2 frasi", "tags": ["prezzo", "orari"],
                   "q": "Nome, indirizzo, città", "lat": 0.0, "lon": 0.0}]
    }]}]
  }],
  "tips": [{"cat": "Bar", "tone": 2, "title": "Nome", "where": "Quartiere · indirizzo", "text": "perché", "q": "indirizzo", "lat": 0.0, "lon": 0.0}],
  "confirmed": [{"cat": "Volo", "tone": 2, "title": "…", "fields": [{"k": "Codice", "v": "ABC123", "copy": true}]}],
  "todo": [{"group": "Prima di partire", "title": "…", "note": "…", "when": "…", "cost": "…", "done": false, "paid": false, "optional": false}],
  "money": {"budget": null, "rate": 1.1, "people": ["A", "B"],
            "items": [{"type": "T|H|L|F|E", "desc": "…", "amount": 100, "cur": "€|$", "paid": false, "method": "", "note": ""}],
            "spent": [], "deposits": [], "methods": [{"name": "Carta", "owner": "A"}]},
  "notes": [{"title": "…", "text": "…"}]
}`;
export function claudePrompt(trip) {
  const base = `Sto usando un'app per i viaggi che legge un file JSON. Restituiscimi SOLO il JSON, in un unico blocco di codice, senza testo prima o dopo.

Regole:
- Scrivi tutto in italiano, frasi brevi e pratiche.
- Un elemento in "days" per ogni data, da "start" a "end".
- "tone" è un colore da 1 a 6: alterna i colori tra i giorni.
- Per ogni tappa metti "q" (nome e indirizzo cercabile) e, se le conosci con sicurezza, "lat" e "lon". Se non le conosci, metti null: l'app le farà cercare.
- "options" con più elementi solo quando c'è una vera alternativa (es. due ristoranti per la cena); ognuna ha un "label" corto.
- "plans" con più elementi solo per un piano B (es. se piove), con "label".
- Tipi di spesa in "money.items": T viaggio e mezzi, H hotel, L svago e attività, F cibo, E extra. "cur" è "€" o "$".
- Non inventare codici di prenotazione: "confirmed" resta vuoto se non te li do io.

Schema:
${SCHEMA}
`;
  if (!trip) return base + `\nIl viaggio che voglio: [scrivete qui destinazione, date, chi viaggia, gusti, budget, cosa avete già prenotato]`;
  return base + `\nQuesto è il viaggio com'è adesso. Modificalo così: [scrivete qui cosa cambiare]\nRestituisci il JSON completo, tenendo lo stesso "id" e tutto quello che non chiedo di cambiare.\n\n` + JSON.stringify((({ updated, ...r }) => r)(trip));
}
export function claudeSheet(trip, onDone) {
  const withTrip = check("Includi il viaggio attuale, per farlo modificare", !!trip);
  const pre = h("pre", { class: "prompt" });
  const upd = () => { pre.textContent = claudePrompt(withTrip.get() ? trip : null); };
  withTrip.input.onchange = upd; upd();
  const paste = area("2 · Incollate qui la risposta di Claude", "", { rows: 5, placeholder: "Il blocco che inizia con {" });
  openSheet({ title: "Fatelo preparare a Claude", body: [
    h("p", { class: "small" }, "1 · Copiate il testo, apritelo in una chat con Claude, e completate la parte tra parentesi quadre con quello che volete."),
    trip ? withTrip.el : null,
    trip ? h("p", { class: "small muted" }, "Attenzione: includendo il viaggio mandate a Claude anche i codici di prenotazione e i nomi che ci sono dentro.") : null,
    pre,
    h("button", { class: "btn", type: "button", onclick: () => copyText(pre.textContent) }, "Copia il testo"),
    paste.el],
    actions: [{ label: "Importa", cls: "primary", onClick: async () => {
      if (!paste.get()) { toast("Incollate prima la risposta"); return; }
      try { const t = await importText(paste.get()); closeSheet(); toast("Fatto"); onDone(t); } catch (e) { toast(e.message); }
    } }] });
}

/* Mappa offline: scarica i tasselli attorno a tutti i punti del viaggio, li tiene il service worker. */
export function offlineSheet(trip) {
  const pts = [];
  trip.days.forEach((d, i) => d.plans.forEach((p) => p.stops.forEach((s) => s.options.forEach((o) => { if (o.lat != null) pts.push(o); }))));
  trip.tips.forEach((t) => { if (t.lat != null) pts.push(t); });
  const tiles = tileList(pts);
  const status = h("p", { class: "small" }, `${pts.length} punti, ${tiles.length} pezzi di mappa (circa ${Math.round(tiles.length * 0.03)} MB). Serve la rete, meglio il Wi-Fi.`);
  const bar = h("progress", { max: tiles.length, value: 0, style: "width:100%" });
  let stop = false;
  const sheet = openSheet({ title: "Mappa offline", body: [h("p", { class: "small muted" }, "Per vedere la mappa anche senza rete, ad esempio in aereo o all'estero senza dati. Vale per i dintorni di ogni tappa e consiglio."), status, bar],
    actions: [{ label: "Scarica", cls: "primary", onClick: async (ev) => {
      const btn = ev.currentTarget; btn.disabled = true;
      if (!navigator.serviceWorker?.controller) { status.textContent = "Chiudete e riaprite l'app, poi riprovate: il sistema per l'offline non è ancora attivo."; btn.disabled = false; return; }
      let tpl;
      try { tpl = await tileTemplate(); } catch { status.textContent = "Serve la rete per scaricare."; btn.disabled = false; return; }
      // Stile, caratteri e simboli della mappa
      const extras = ["https://tiles.openfreemap.org/styles/positron", "https://tiles.openfreemap.org/styles/dark", "https://tiles.openfreemap.org/planet",
        ...["Noto Sans Regular", "Noto Sans Bold", "Noto Sans Italic"].flatMap((f) => ["0-255", "256-511", "8192-8447"].map((r) => `https://tiles.openfreemap.org/fonts/${encodeURIComponent(f)}/${r}.pbf`)),
        "https://tiles.openfreemap.org/sprites/ofm_f384/ofm.json", "https://tiles.openfreemap.org/sprites/ofm_f384/ofm.png", "https://tiles.openfreemap.org/sprites/ofm_f384/ofm@2x.json", "https://tiles.openfreemap.org/sprites/ofm_f384/ofm@2x.png"];
      await Promise.allSettled(extras.map((u) => fetch(u)));
      let ok = 0, fail = 0, k = 0;
      const urls = tiles.map((t) => tpl.replace("{z}/{x}/{y}", t));
      const worker = async () => { while (k < urls.length && !stop) { const u = urls[k++]; try { const r = await fetch(u); r.ok ? ok++ : fail++; } catch { fail++; } bar.value = ok + fail; status.textContent = `Scaricati ${ok + fail} di ${urls.length}…`; } };
      await Promise.all(Array.from({ length: 6 }, worker));
      if (!stop) status.textContent = fail ? `Fatto, ${fail} pezzi non scaricati: riprovate più tardi per completare.` : "Fatto: la mappa del viaggio funziona anche offline.";
      btn.disabled = false;
    } }],
    onClose: () => { stop = true; } });
  return sheet;
}

/* Excel: stesso impianto del foglio di rendicontazione (riepilogo per tipo, voci, mezzi, versati) + spese sul posto + programma. */
let xlP;
function loadExcel() {
  if (window.ExcelJS) return Promise.resolve(window.ExcelJS);
  if (!xlP) xlP = new Promise((res, rej) => { const s = h("script", { src: "vendor/exceljs.min.js" }); s.onload = () => res(window.ExcelJS); s.onerror = () => { xlP = null; rej(new Error("excel")); }; document.head.append(s); });
  return xlP;
}
export async function exportExcel(trip) {
  toast("Preparo il foglio…");
  const X = await loadExcel();
  const m = trip.money;
  const wb = new X.Workbook(); wb.creator = "Fuori Rotta";
  const INK = "FF10262E", MUTED = "FF4F676D", HEAD = "FFE4EFED", PINK = "FFFFE3EA", GREEN = "FF1B7F3B";
  const short = trip.title.slice(0, 24).replace(/[\\/?*[\]:']/g, "");
  const ws = wb.addWorksheet(short || "Conti", { views: [{ showGridLines: false }] });
  const DS = "Spese sul posto";
  const ds = wb.addWorksheet(DS, { views: [{ showGridLines: false }] });
  const DSq = `'${DS}'`;
  ws.columns = [{ width: 2 }, { width: 8 }, { width: 44 }, { width: 13 }, { width: 9 }, { width: 22 }, { width: 46 }, { width: 3 }, { width: 24 }, { width: 10 }, { width: 13 }, { width: 13 }, { width: 13 }, { width: 13 }, { width: 13 }, { width: 13 }];
  const eurFmt = '#,##0.00 "€"';
  const hdr = (c) => { c.font = { bold: true, color: { argb: INK } }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: HEAD } }; c.border = { bottom: { style: "thin", color: { argb: "FFB9CFCC" } } }; };
  ws.getCell("B2").value = trip.title; ws.getCell("B2").font = { bold: true, size: 18, color: { argb: INK } };
  ws.getCell("B3").value = trip.kicker || ""; ws.getCell("B3").font = { color: { argb: MUTED } };
  ws.getCell("I2").value = "Budget tot"; ws.getCell("K2").value = m.budget ?? null; ws.getCell("K2").numFmt = eurFmt;
  ws.getCell("I3").value = "Cambio ($ per 1 €)"; ws.getCell("K3").value = m.rate; ws.getCell("K3").numFmt = "0.00";
  ["I2", "I3"].forEach((a) => (ws.getCell(a).font = { bold: true }));
  // Voci
  const R0 = 6;
  ["Tipo", "Descrizione", "Costo €", "Pagato", "Mezzo di pagamento", "Note"].forEach((t, k) => { const c = ws.getCell(R0, 2 + k); c.value = t; hdr(c); });
  const rows = [];
  m.items.forEach((it) => rows.push([it.type, it.desc, it.amount == null ? null : it.cur === "$" ? { formula: `${it.amount}/$K$3` } : it.amount, it.paid ? "V" : "", it.method, [it.cur === "$" && it.amount != null ? money(it.amount, "$") : "", it.note].filter(Boolean).join(" · ")]));
  rows.push(["F", "Spese sul posto: cibo", { formula: `${DSq}!D40` }, "V", "Vedi foglio", "Si aggiorna dal foglio Spese sul posto"]);
  rows.push(["T", "Spese sul posto: trasporti", { formula: `${DSq}!I40` }, "V", "Vedi foglio", ""]);
  rows.push(["L", "Spese sul posto: altro", { formula: `${DSq}!N40` }, "V", "Vedi foglio", ""]);
  const first = R0 + 1, lastRow = Math.max(R0 + rows.length, R0 + 30);
  rows.forEach((r, k) => r.forEach((v, j) => { const c = ws.getCell(first + k, 2 + j); c.value = v; if (j === 2) c.numFmt = eurFmt; if (j === 0 || j === 2) c.alignment = { horizontal: j === 0 ? "center" : "right" }; }));
  for (let r = first; r <= lastRow; r++) {
    ws.getCell(r, 2).dataValidation = { type: "list", allowBlank: true, formulae: ['"T,H,L,F,E"'] };
    ws.getCell(r, 5).dataValidation = { type: "list", allowBlank: true, formulae: ['"V"'] };
    ws.getCell(r, 4).numFmt = eurFmt; ws.getCell(r, 5).alignment = { horizontal: "center" };
    for (let c = 2; c <= 7; c++) ws.getCell(r, c).border = { bottom: { style: "hair", color: { argb: "FFD5E3E1" } } };
  }
  const T = lastRow + 2;
  const rng = (col) => `${col}${first}:${col}${lastRow}`;
  ws.getCell(T, 3).value = "TOTALE"; ws.getCell(T, 4).value = { formula: `SUM(${rng("D")})` };
  ws.getCell(T + 1, 3).value = "Pagato"; ws.getCell(T + 1, 4).value = { formula: `SUMIF(${rng("E")},"V",${rng("D")})` };
  ws.getCell(T + 2, 3).value = "Da pagare"; ws.getCell(T + 2, 4).value = { formula: `D${T}-D${T + 1}` };
  ws.getCell(T + 3, 3).value = "Resta del budget"; ws.getCell(T + 3, 4).value = { formula: `IF(K2="","",K2-D${T})` };
  for (let r = T; r <= T + 3; r++) { ws.getCell(r, 3).font = { bold: true }; ws.getCell(r, 4).numFmt = eurFmt; ws.getCell(r, 4).font = { bold: true }; }
  ws.getCell(T + 2, 4).font = { bold: true, color: { argb: "FFB42548" } };
  ws.addConditionalFormatting({ ref: `B${first}:G${lastRow}`, rules: [{ type: "expression", formulae: [`AND($C${first}<>"",$E${first}<>"V")`], style: { fill: { type: "pattern", pattern: "solid", bgColor: { argb: PINK } } } }] });
  // Riepilogo per tipo
  ws.getCell("I5").value = "Per tipo"; ws.getCell("I5").font = { bold: true, size: 13 };
  const RH = ["Tipo", "Totale", "Pagato", "Da pagare"];
  RH.forEach((t, k) => { const c = ws.getCell(6, [9, 11, 12, 13][k]); c.value = t; hdr(c); });
  hdr(ws.getCell(6, 10));
  [["T", "Viaggio e mezzi"], ["H", "Hotel"], ["L", "Svago e altro"], ["F", "Cibo"], ["E", "Extra"]].forEach(([t, n], k) => {
    const r = 7 + k;
    ws.getCell(r, 9).value = `${t} · ${n}`;
    ws.getCell(r, 11).value = { formula: `SUMIF(${rng("B")},"${t}",${rng("D")})` };
    ws.getCell(r, 12).value = { formula: `SUMIFS(${rng("D")},${rng("B")},"${t}",${rng("E")},"V")` };
    ws.getCell(r, 13).value = { formula: `K${r}-L${r}` };
    [11, 12, 13].forEach((c) => (ws.getCell(r, c).numFmt = eurFmt));
  });
  ws.getCell(12, 9).value = "Totale"; ws.getCell(12, 9).font = { bold: true };
  [11, 12, 13].forEach((c) => { const L = "KLM"[c - 11]; ws.getCell(12, c).value = { formula: `SUM(${L}7:${L}11)` }; ws.getCell(12, c).numFmt = eurFmt; ws.getCell(12, c).font = { bold: true }; });
  // Mezzi di pagamento
  ws.getCell("I15").value = "Mezzi di pagamento"; ws.getCell("I15").font = { bold: true, size: 13 };
  ["Mezzo", "Di chi", "Totale"].forEach((t, k) => { const c = ws.getCell(16, [9, 11, 12][k]); c.value = t; hdr(c); }); hdr(ws.getCell(16, 10));
  const meths = [...m.methods]; while (meths.length < 6) meths.push({ name: "", owner: "" });
  meths.forEach((x, k) => {
    const r = 17 + k;
    ws.getCell(r, 9).value = x.name || null; ws.getCell(r, 11).value = x.owner || null;
    ws.getCell(r, 12).value = { formula: `IF(I${r}="","",SUMIFS(${rng("D")},${rng("F")},I${r}&"*",${rng("E")},"V")+SUMIF(${DSq}!E9:E38,I${r}&"*",${DSq}!D9:D38)+SUMIF(${DSq}!J9:J38,I${r}&"*",${DSq}!I9:I38)+SUMIF(${DSq}!O9:O38,I${r}&"*",${DSq}!N9:N38))` };
    ws.getCell(r, 12).numFmt = eurFmt;
  });
  const rp = 17 + meths.length + 1;
  ws.getCell(rp, 9).value = "Chi ha pagato"; ws.getCell(rp, 9).font = { bold: true, size: 13 };
  m.people.forEach((p, k) => {
    const r = rp + 1 + k;
    ws.getCell(r, 9).value = p;
    ws.getCell(r, 12).value = { formula: `SUMIF(K17:K${16 + meths.length},"${p.replace(/"/g, "")}",L17:L${16 + meths.length})` }; ws.getCell(r, 12).numFmt = eurFmt;
  });
  const rq = rp + 1 + m.people.length;
  ws.getCell(rq, 9).value = `Quota a testa (pagato ÷ ${m.people.length})`;
  ws.getCell(rq, 12).value = { formula: `D${T + 1}/${m.people.length || 1}` }; ws.getCell(rq, 12).numFmt = eurFmt; ws.getCell(rq, 12).font = { bold: true };
  if (m.deposits.length) {
    const rv = rq + 2;
    ws.getCell(rv, 9).value = "Versati"; ws.getCell(rv, 9).font = { bold: true, size: 13 };
    m.deposits.forEach((d, k) => { ws.getCell(rv + 1 + k, 9).value = d.who; ws.getCell(rv + 1 + k, 11).value = d.date; ws.getCell(rv + 1 + k, 12).value = d.amount; ws.getCell(rv + 1 + k, 12).numFmt = eurFmt; });
  }
  // Spese sul posto: tre blocchi come nel foglio Dett.Spese
  ds.columns = [{ width: 2 }, { width: 26 }, { width: 11 }, { width: 11 }, { width: 16 }, { width: 3 }, { width: 26 }, { width: 11 }, { width: 11 }, { width: 16 }, { width: 3 }, { width: 26 }, { width: 11 }, { width: 11 }, { width: 16 }];
  ds.getCell("B2").value = "Spese sul posto"; ds.getCell("B2").font = { bold: true, size: 16 };
  ds.getCell("B3").value = `Importi in $ convertiti con il cambio del foglio «${short}» (K3).`; ds.getCell("B3").font = { color: { argb: MUTED } };
  const SH = `'${short}'`;
  [["cibo", "Cibo", 2], ["trasporti", "Trasporti", 7], ["altro", "Altro", 12]].forEach(([cat, name, c0]) => {
    ds.getCell(6, c0).value = name; ds.getCell(6, c0).font = { bold: true, size: 13 };
    ["Voce", "Importo $", "€", "Mezzo"].forEach((t, k) => { const c = ds.getCell(8, c0 + k); c.value = t; hdr(c); });
    const list = m.spent.filter((s) => s.cat === cat);
    for (let k = 0; k < 30; k++) {
      const r = 9 + k, s = list[k];
      if (s) { ds.getCell(r, c0).value = [s.date && s.date.split("-").reverse().slice(0, 2).join("/"), s.desc].filter(Boolean).join(" "); ds.getCell(r, c0 + 3).value = s.method || null; }
      if (s && s.cur === "€") ds.getCell(r, c0 + 2).value = s.amount;
      else { if (s) ds.getCell(r, c0 + 1).value = s.amount; const L = String.fromCharCode(64 + c0 + 1); ds.getCell(r, c0 + 2).value = { formula: `IF(${L}${r}="","",${L}${r}/${SH}!$K$3)` }; }
      ds.getCell(r, c0 + 1).numFmt = '#,##0.00 "$"'; ds.getCell(r, c0 + 2).numFmt = eurFmt;
    }
    const L = String.fromCharCode(64 + c0 + 2);
    ds.getCell(40, c0).value = "Totale"; ds.getCell(40, c0).font = { bold: true };
    ds.getCell(40, c0 + 2).value = { formula: `SUM(${L}9:${L}38)` }; ds.getCell(40, c0 + 2).numFmt = eurFmt; ds.getCell(40, c0 + 2).font = { bold: true, color: { argb: GREEN } };
  });
  // Programma
  const pg = wb.addWorksheet("Programma", { views: [{ showGridLines: false, state: "frozen", ySplit: 3 }] });
  pg.columns = [{ width: 2 }, { width: 16 }, { width: 12 }, { width: 34 }, { width: 70 }, { width: 40 }];
  pg.getCell("B2").value = trip.title; pg.getCell("B2").font = { bold: true, size: 16 };
  ["Giorno", "Quando", "Tappa", "Descrizione", "Indirizzo"].forEach((t, k) => { const c = pg.getCell(3, 2 + k); c.value = t; hdr(c); });
  let r = 4;
  trip.days.forEach((d, di) => {
    const c = pg.getCell(r, 2); c.value = `${di + 1} · ${d.date ? d.date.split("-").reverse().join("/") : ""}`; c.font = { bold: true };
    pg.getCell(r, 3).value = d.title; pg.getCell(r, 3).font = { bold: true }; pg.mergeCells(r, 3, r, 6);
    r++;
    d.plans.forEach((p) => {
      if (d.plans.length > 1) { pg.getCell(r, 3).value = p.label || "Piano"; pg.getCell(r, 3).font = { italic: true, color: { argb: MUTED } }; r++; }
      p.stops.forEach((s) => s.options.forEach((o, k) => {
        pg.getCell(r, 3).value = k ? "  oppure" : s.when; pg.getCell(r, 4).value = o.name; pg.getCell(r, 5).value = o.desc; pg.getCell(r, 6).value = o.q;
        pg.getCell(r, 5).alignment = { wrapText: true, vertical: "top" }; pg.getCell(r, 4).alignment = { vertical: "top", wrapText: true }; r++;
      }));
    });
    r++;
  });
  const buf = await wb.xlsx.writeBuffer();
  await shareOrDownload(`${slug(trip.title)}.xlsx`, new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), trip.title);
}

export async function removeTrip(trip, after) {
  if (!window.confirm(`Eliminare «${trip.title}» da questo telefono?\n\nNon si può annullare: se volete tenerlo, prima esportatelo.`)) return;
  await deleteTrip(trip.id); toast("Eliminato"); after();
}
export async function duplicateTrip(trip, after) {
  const t = normalizeTrip({ ...JSON.parse(JSON.stringify(trip)), id: uid("v"), title: trip.title + " (copia)" });
  await putTrip(t); toast("Copia creata"); after(t);
}
