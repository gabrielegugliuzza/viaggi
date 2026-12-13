// Avvio, indirizzi (#/ e #/v/<viaggio>/<scheda>/<n>), barra in alto, schede in basso, menu.
import { h, icon, toast } from "./util.js";
import { state, setHooks } from "./ctx.js";
import { listTrips, getTrip, putTrip, normalizeTrip } from "./store.js";
import { closeMaps, isDark } from "./map.js";
import { openSheet, closeSheet } from "./sheet.js";
import { homeView, daysView, mapView, tipsView, bookView, notesView, pickDefaultDay } from "./views.js";
import { moneyView } from "./money.js";
import * as E from "./edit.js";
import * as IO from "./io.js";

const TABS = [["giorni", "Giorni", "days"], ["mappa", "Mappa", "map"], ["consigli", "Consigli", "tips"], ["prenota", "Prenota", "book"], ["conti", "Conti", "money"], ["note", "Note", "notes"]];
const top = document.querySelector(".top"), main = document.querySelector("main"), tabs = document.querySelector(".tabs");

function parse() {
  const p = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean).map(decodeURIComponent);
  if (p[0] === "v" && p[1]) return { view: "trip", id: p[1], tab: TABS.some((t) => t[0] === p[2]) ? p[2] : "giorni", n: p[3] };
  return { view: "home" };
}
function go(hash, replace) {
  if (location.hash === hash) { render(); return; }
  if (replace) { history.replaceState(null, "", hash); render(); } else location.hash = hash;
}
async function saveTrip(opts = {}) {
  if (!state.trip) return;
  const y = scrollY;
  if (!opts.noStore) await putTrip(state.trip);
  await render({ keepScroll: true });
  scrollTo(0, y);
}
setHooks(saveTrip, go);

function setTheme(t) {
  try { t === "auto" ? localStorage.removeItem("theme") : localStorage.setItem("theme", t); } catch {}
  if (t === "auto") delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]').setAttribute("content", isDark() ? "#0B1A20" : "#F2F7F6");
  render({ keepScroll: true });
}

function homeMenu() {
  const cur = document.documentElement.dataset.theme || "auto";
  const b = (label, fn, cls = "") => h("button", { class: "btn " + cls, type: "button", onclick: () => { closeSheet(); fn(); } }, label);
  openSheet({ title: "Fuori Rotta", body: [h("div", { class: "menu" },
    b("+ Nuovo viaggio", newTrip), b("Importa un viaggio (.json)", importTrip), b("Fatelo preparare a Claude", () => IO.claudeSheet(null, opened)),
    h("p", { class: "group-h" }, "Aspetto"),
    h("div", { class: "seg", role: "group", "aria-label": "Tema" }, [["auto", "Automatico"], ["light", "Chiaro"], ["dark", "Scuro"]].map(([k, l]) =>
      h("button", { type: "button", "aria-pressed": String(cur === k), onclick: () => { closeSheet(); setTheme(k); } }, l))),
    h("p", { class: "small muted", style: "margin-top:12px" }, "I viaggi restano solo su questo telefono, in questa app. Mappa © OpenStreetMap, OpenFreeMap. Ricerca indirizzi: Nominatim e Photon (OpenStreetMap)."))] });
}

function tripMenu(trip) {
  const b = (label, fn, cls = "") => h("button", { class: "btn " + cls, type: "button", onclick: () => { closeSheet(); fn(); } }, label);
  openSheet({ title: trip.title, body: [h("div", { class: "menu" },
    b(state.editing ? "Fine modifiche" : "Modifica il viaggio", toggleEdit),
    b("Esporta file .json (backup o da mandare)", () => IO.exportJson(trip)),
    b("Esporta i conti in Excel", () => IO.exportExcel(trip).catch(() => toast("Non riesco a creare l'Excel"))),
    b("Scarica mappa offline", () => IO.offlineSheet(trip)),
    b("Modificalo con Claude", () => IO.claudeSheet(trip, opened)),
    b("Duplica", () => IO.duplicateTrip(trip, opened)),
    b("Elimina da questo telefono", () => IO.removeTrip(trip, () => go("#/")), "danger"))] });
}
function toggleEdit() {
  state.editing = !state.editing;
  try { sessionStorage.setItem("editing", state.editing ? "1" : ""); } catch {}
  render({ keepScroll: true });
}
const newTrip = () => IO.newTripSheet((t) => opened(t, true));
const importTrip = () => IO.importSheet(opened);
function opened(t, edit) {
  if (edit) { state.editing = true; try { sessionStorage.setItem("editing", "1"); } catch {} }
  go(`#/v/${t.id}/giorni`);
}

// Le funzioni di modifica legate al viaggio aperto, per la vista Conti
const moneyUi = (trip) => ({
  editItem: (i) => E.editItem(trip, i), markPaid: (i) => E.markPaid(trip, i), editSpent: (i) => E.editSpent(trip, i),
  editDeposit: (i) => E.editDeposit(trip, i), editMoneySettings: () => E.editMoneySettings(trip),
});

let renderSeq = 0;
async function render(opts = {}) {
  const seq = ++renderSeq;
  const r = parse();
  state.route = r;
  closeMaps();
  document.body.classList.toggle("editing", state.editing);
  if (r.view === "home") {
    state.trip = null;
    const trips = await listTrips();
    if (seq !== renderSeq) return;
    document.body.className = "";
    document.title = "Viaggi";
    top.replaceChildren(h("h1", null, "Viaggi"), h("button", { class: "iconbtn", type: "button", "aria-label": "Menu", onclick: homeMenu }, icon("more")));
    tabs.hidden = true;
    main.replaceChildren(...homeView(trips, { newTrip, importTrip, claude: () => IO.claudeSheet(null, opened) }));
    try { localStorage.setItem("last", "#/"); } catch {}
    if (!opts.keepScroll) scrollTo(0, 0);
    return;
  }
  if (!state.trip || state.trip.id !== r.id) {
    const t = await getTrip(r.id);
    if (seq !== renderSeq) return;
    if (!t) { toast("Viaggio non trovato"); go("#/", true); return; }
    state.trip = normalizeTrip(t); state.optSel = {}; state.planSel = {};
  }
  const trip = state.trip;
  document.title = trip.title;
  document.body.className = "in-trip" + (r.tab === "mappa" ? " map-tab" : "") + (state.editing ? " editing" : "");
  top.replaceChildren(
    h("button", { class: "back", type: "button", onclick: () => go("#/") }, "‹ Viaggi"),
    h("h1", null, trip.title),
    h("button", { class: "iconbtn" + (state.editing ? " on" : ""), type: "button", "aria-pressed": String(state.editing), onclick: toggleEdit }, state.editing ? "Fine" : "Modifica"),
    h("button", { class: "iconbtn", type: "button", "aria-label": "Menu del viaggio", onclick: () => tripMenu(trip) }, icon("more")));
  tabs.hidden = false;
  tabs.replaceChildren(...TABS.map(([k, l, ic]) => h("a", { href: `#/v/${trip.id}/${k}`, "aria-current": r.tab === k ? "page" : null }, icon(ic), h("span", null, l))));
  let nodes;
  if (r.tab === "giorni") nodes = daysView(trip, r.n != null ? +r.n : pickDefaultDay(trip));
  else if (r.tab === "mappa") nodes = mapView(trip, r.n);
  else if (r.tab === "consigli") nodes = tipsView(trip);
  else if (r.tab === "prenota") nodes = bookView(trip);
  else if (r.tab === "conti") nodes = moneyView(trip, moneyUi(trip));
  else nodes = notesView(trip);
  main.replaceChildren(...nodes);
  try { localStorage.setItem("last", location.hash); } catch {}
  if (!opts.keepScroll) scrollTo(0, 0);
}

addEventListener("hashchange", () => { closeSheet(); render(); });
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { if (!document.documentElement.dataset.theme) render({ keepScroll: true }); });

// All'avvio: tema, modalità modifica della sessione, ultima pagina aperta (l'iPhone riapre le app installate dall'inizio).
try { const t = localStorage.getItem("theme"); if (t) document.documentElement.dataset.theme = t; } catch {}
document.querySelector('meta[name="theme-color"]').setAttribute("content", isDark() ? "#0B1A20" : "#F2F7F6");
try { state.editing = sessionStorage.getItem("editing") === "1"; } catch {}
if (!location.hash) { let last = null; try { last = localStorage.getItem("last"); } catch {} if (last && last !== "#/") history.replaceState(null, "", last); }
render();

if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
