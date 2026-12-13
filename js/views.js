// Le schede di un viaggio: Giorni, Mappa, Consigli, Prenota, Note. I Conti stanno in money.js.
import { h, icon, dayLong, dayShort, dayNum, isoDate, mapsLink, copyText, tone, rangeLabel } from "./util.js";
import { state, save, go, move } from "./ctx.js";
import { makeMap, setPins, fitTo, mapError } from "./map.js";
import * as E from "./edit.js";

const ask = (msg) => window.confirm(msg);

// Le tappe visibili di un giorno: piano scelto, alternativa scelta per ogni tappa.
export function dayStops(day, di) {
  const pi = Math.min(state.planSel[day.id] || 0, day.plans.length - 1);
  const plan = day.plans[pi] || { stops: [] };
  let n = 0;
  return { pi, plan, stops: plan.stops.map((s, si) => {
    const oi = Math.min(state.optSel[s.id] || 0, s.options.length - 1), o = s.options[oi] || {};
    const has = o.lat != null && o.lon != null;
    return { s, si, oi, o, n: has ? ++n : null, has };
  }) };
}

function editbar(...btns) { return h("div", { class: "editbar edit-only" }, btns.filter(Boolean)); }
function mini(label, onclick, opts = {}) { return h("button", { class: "mini", type: "button", onclick, disabled: opts.disabled, "aria-label": opts.aria }, label); }
function updown(arr, i) {
  return [mini("↑", () => { move(arr, i, -1) && save(); }, { disabled: i === 0, aria: "Sposta su" }),
    mini("↓", () => { move(arr, i, 1) && save(); }, { disabled: i === arr.length - 1, aria: "Sposta giù" })];
}
const mapsA = (o, label = "Mappe ↗") => (o.lat != null || o.q || o.name) ? h("a", { href: mapsLink(o), target: "_blank", rel: "noopener" }, label) : null;

/* ---------- Giorni ---------- */
export function pickDefaultDay(trip) {
  const t = isoDate(new Date());
  const i = trip.days.findIndex((d) => d.date === t);
  return i >= 0 ? i : 0;
}

export function daysView(trip, n) {
  const out = [];
  out.push(h("div", { class: "trip-hero" },
    trip.kicker && h("span", { class: "eyebrow" }, trip.kicker),
    h("h2", { class: "big" }, trip.title),
    trip.intro && h("p", { class: "lede" }, trip.intro),
    trip.legs.length ? h("div", { class: "legs" }, trip.legs.map((l) => h("span", null, l.place, " ", h("small", null, l.nights ? `${l.nights} ${l.nights === 1 ? "notte" : "notti"}` : "")))) : null,
    h("div", { class: "row edit-only" }, h("button", { class: "btn small", type: "button", onclick: () => E.editTrip(trip) }, "Titolo, date e tappe del viaggio"))));
  if (!trip.days.length) {
    out.push(h("p", { class: "empty" }, "Nessun giorno. Toccate Modifica, poi «+ Aggiungi giorno»."));
    out.push(h("button", { class: "add edit-only", type: "button", onclick: () => E.addDay(trip, -1) }, "+ Aggiungi giorno"));
    return out;
  }
  const di = Math.max(0, Math.min(trip.days.length - 1, n));
  const day = trip.days[di];
  const strip = h("nav", { class: "strip", "aria-label": "Giorni" }, trip.days.map((d, i) =>
    h("button", { class: "daybtn", type: "button", style: `--c:${tone(d.tone)}`, "aria-current": String(i === di), "aria-label": `Giorno ${i + 1}, ${dayLong(d.date)}`, onclick: () => go(`#/v/${trip.id}/giorni/${i}`, true) },
      h("span", { class: "dw" }, dayShort(d.date) || "G" + (i + 1)), h("span", { class: "dn" }, dayNum(d.date)), h("span", { class: "dc" }))));
  out.push(strip);
  requestAnimationFrame(() => strip.children[di]?.scrollIntoView({ inline: "center", block: "nearest" }));

  const { pi, plan, stops } = dayStops(day, di);
  const c = tone(day.tone);
  const sec = h("section", { class: "day", style: `--c:${c}`, "aria-labelledby": "day-t" });
  sec.append(h("div", { class: "day-head" },
    h("span", { class: "eyebrow" }, `Giorno ${di + 1} · ${dayLong(day.date)}`, day.mood ? ` · ${day.mood}` : ""),
    h("h2", { id: "day-t" }, day.title || "Giorno libero")));
  const facts = [["Zona", day.zone], ["Strada", day.drive], ["Si dorme", day.sleep]].filter((f) => f[1]);
  if (facts.length) sec.append(h("dl", { class: "facts", style: facts.length < 3 ? `grid-template-columns:repeat(${facts.length},minmax(0,1fr))` : "" }, facts.map(([k, v]) => h("div", null, h("dt", null, k), h("dd", null, v)))));
  if (day.note) sec.append(h("p", { class: "note" }, day.note));
  sec.append(editbar(
    mini("Modifica giorno", () => E.editDay(trip, di)),
    mini("+ Giorno dopo", () => E.addDay(trip, di)),
    mini("Elimina giorno", () => { if (ask(`Eliminare il giorno ${di + 1} con tutte le sue tappe?`)) { trip.days.splice(di, 1); save(); go(`#/v/${trip.id}/giorni/${Math.max(0, di - 1)}`, true); } })));

  if (day.plans.length > 1) {
    sec.append(h("div", { class: "seg", role: "group", "aria-label": "Piani del giorno" }, day.plans.map((p, k) =>
      h("button", { type: "button", "aria-pressed": String(k === pi), onclick: () => { state.planSel[day.id] = k; save({ noStore: true }); } }, p.label || `Piano ${"ABCDEFG"[k]}`))));
  }
  sec.append(editbar(
    mini("+ Piano alternativo", () => E.addPlan(trip, di)),
    day.plans.length > 1 ? mini("Nome piano", () => E.editPlan(trip, di, pi)) : null,
    day.plans.length > 1 ? mini("Elimina piano", () => { if (ask("Eliminare questo piano e le sue tappe?")) { day.plans.splice(pi, 1); state.planSel[day.id] = 0; save(); } }) : null));

  const list = h("ol", { class: "stops" });
  stops.forEach(({ s, si, oi, o, n: num }) => {
    const li = h("li", { class: "stop", id: "stop-" + s.id, style: `--c:${c}` },
      h("span", { class: "num" + (num ? "" : " none"), "aria-hidden": "true" }, num ?? "·"),
      h("div", { class: "stop-b" },
        s.when && h("span", { class: "when" }, s.when),
        s.options.length > 1 ? h("div", { class: "seg", role: "group", "aria-label": "Alternative" }, s.options.map((x, k) =>
          h("button", { type: "button", "aria-pressed": String(k === oi), onclick: () => { state.optSel[s.id] = k; save({ noStore: true }); } }, x.label || x.name || "Opzione " + (k + 1)))) : null,
        h("h3", null, o.name || "Tappa"),
        o.desc && h("p", null, o.desc),
        o.tags?.length ? h("div", { class: "tags" }, o.tags.map((t) => h("span", { class: "tag" + (/prenot|pagat|biglietto/i.test(t) ? " hot" : "") }, t))) : null,
        h("div", { class: "links" }, mapsA(o)),
        editbar(...updown(plan.stops, si), mini("Modifica", () => E.editStop(trip, di, pi, si)),
          mini("Elimina", () => { if (ask(`Eliminare «${o.name || "questa tappa"}»?`)) { plan.stops.splice(si, 1); save(); } }))));
    list.append(li);
  });
  if (stops.length) sec.append(list); else sec.append(h("p", { class: "empty" }, "Nessuna tappa in questo giorno."));
  sec.append(h("button", { class: "add edit-only", type: "button", onclick: () => E.editStop(trip, di, pi, -1) }, "+ Aggiungi tappa"));

  const pts = stops.filter((x) => x.has);
  if (pts.length) {
    const mapEl = h("div", { class: "daymap", role: "region", "aria-label": "Mappa del giorno" });
    sec.append(mapEl);
    makeMap(mapEl, { points: pts.map((x) => x.o) }).then((map) => {
      map.on("load", () => {
        setPins(map, pts.map((x) => ({ lat: x.o.lat, lon: x.o.lon, n: x.n, name: x.o.name, c,
          onClick: () => { const el = document.getElementById("stop-" + x.s.id); if (!el) return; document.querySelectorAll(".stop.hi").forEach((e) => e.classList.remove("hi")); el.classList.add("hi"); el.scrollIntoView({ behavior: "smooth", block: "center" }); } })), { topGap: 6, bottomGap: 30 });
      });
    }).catch((e) => mapError(mapEl, e));
  }
  sec.append(h("div", { class: "daynav" },
    di > 0 ? h("button", { class: "btn", type: "button", onclick: () => { go(`#/v/${trip.id}/giorni/${di - 1}`, true); scrollTo(0, 0); } }, "‹ Giorno ", di) : h("span"),
    di < trip.days.length - 1 ? h("button", { class: "btn", type: "button", onclick: () => { go(`#/v/${trip.id}/giorni/${di + 1}`, true); scrollTo(0, 0); } }, "Giorno ", di + 2, " ›") : h("span")));
  out.push(sec);
  return out;
}

/* ---------- Mappa ---------- */
export function mapView(trip, filter) {
  const wrap = h("div", { class: "mapwrap" });
  const mapEl = h("div", { class: "map", role: "region", "aria-label": "Mappa del viaggio" });
  const card = h("div", { class: "mapcard", hidden: true, "aria-live": "polite" });
  const today = trip.days.findIndex((d) => d.date === isoDate(new Date()));
  const f = filter || (today >= 0 ? "d" + today : "all");
  const chip = (key, label, c) => h("button", { type: "button", "aria-pressed": String(f === key), onclick: () => go(`#/v/${trip.id}/mappa/${key}`, true) }, c ? h("i", { style: `--c:${c}` }) : null, label);
  const bar = h("div", { class: "mapbar", role: "group", "aria-label": "Cosa mostrare" },
    chip("all", "Tutto"), trip.days.map((d, i) => chip("d" + i, `${dayNum(d.date)} ${dayShort(d.date)}`.trim() || "G" + (i + 1), tone(d.tone))), trip.tips.some((t) => t.lat != null) ? chip("tips", "Consigli", "var(--muted)") : null);
  wrap.append(mapEl, bar, card);
  const pins = [];
  trip.days.forEach((d, i) => {
    if (f !== "all" && f !== "d" + i) return;
    dayStops(d, i).stops.filter((x) => x.has).forEach((x) => pins.push({ lat: x.o.lat, lon: x.o.lon, n: f === "all" ? i + 1 : x.n, name: x.o.name, c: tone(d.tone), kind: "stop", d, i, x }));
  });
  if (f === "all" || f === "tips") trip.tips.filter((t) => t.lat != null).forEach((t) => pins.push({ lat: t.lat, lon: t.lon, n: "★", name: t.title, c: tone(t.tone), tip: true, kind: "tip", t }));
  const show = (p) => {
    card.hidden = false;
    const close = h("button", { class: "iconbtn x", type: "button", "aria-label": "Chiudi", onclick: () => { card.hidden = true; } }, icon("close"));
    if (p.kind === "stop") {
      card.replaceChildren(close, h("span", { class: "eyebrow" }, `Giorno ${p.i + 1} · ${dayLong(p.d.date)}${p.x.s.when ? " · " + p.x.s.when : ""}`),
        h("h3", { style: "font:700 18px/1.25 var(--f-display);padding-right:40px" }, p.x.o.name),
        p.x.o.desc && h("p", { class: "small muted" }, p.x.o.desc),
        h("div", { class: "links" }, mapsA(p.x.o), h("a", { href: `#/v/${trip.id}/giorni/${p.i}` }, "Apri il giorno")));
    } else {
      card.replaceChildren(close, h("span", { class: "cat", style: `--c:${tone(p.t.tone)}` }, p.t.cat || "Consiglio"),
        h("h3", { style: "font:700 18px/1.25 var(--f-display);padding-right:40px" }, p.t.title),
        p.t.where && h("p", { class: "small mono muted" }, p.t.where), p.t.text && h("p", { class: "small" }, p.t.text),
        h("div", { class: "links" }, mapsA(p.t)));
    }
  };
  if (f === "all") wrap.append(h("p", { class: "maphint" }, "Un colore per giorno, quadrati per i consigli. Toccate un punto."));
  if (!pins.length) { mapEl.append(h("div", { class: "map-off" }, h("p", null, "Nessun punto da mostrare. Aggiungete un posto alle tappe per vederle qui."))); return [wrap]; }
  makeMap(mapEl, { points: pins }).then((map) => {
    map.on("load", () => setPins(map, pins.map((p) => ({ ...p, onClick: (_, el) => { document.querySelectorAll(".pin.on").forEach((x) => x.classList.remove("on")); el.classList.add("on"); show(p); } })), { compact: f === "all" }));
    map.on("click", () => { card.hidden = true; });
    fitTo(map, pins, true);
  }).catch((e) => mapError(mapEl, e));
  return [wrap];
}

/* ---------- Consigli ---------- */
export function tipsView(trip) {
  const out = [h("div", { class: "trip-hero" }, h("span", { class: "eyebrow" }, "Consigli"), h("h2", { class: "big" }, "Posti da tenere a mente"),
    h("p", { class: "lede" }, "Ristoranti, bar e angoli da infilare nei buchi della giornata."))];
  if (!trip.tips.length) out.push(h("p", { class: "empty" }, "Ancora nessun consiglio."));
  out.push(h("div", { class: "tips" }, trip.tips.map((t, i) => h("article", { class: "card tip" },
    t.cat && h("span", { class: "cat", style: `--c:${tone(t.tone)}` }, t.cat),
    h("h3", null, t.title || "Senza nome"),
    t.where && h("span", { class: "where" }, t.where),
    t.text && h("p", null, t.text),
    h("div", { class: "links" }, mapsA(t), t.lat != null ? h("a", { href: `#/v/${trip.id}/mappa/tips` }, "Sulla mappa") : null),
    editbar(...updown(trip.tips, i), mini("Modifica", () => E.editTip(trip, i)), mini("Elimina", () => { if (ask(`Eliminare «${t.title}»?`)) { trip.tips.splice(i, 1); save(); } }))))));
  out.push(h("button", { class: "add edit-only", type: "button", style: "margin-top:10px", onclick: () => E.editTip(trip, -1) }, "+ Aggiungi consiglio"));
  return out;
}

/* ---------- Prenota ---------- */
export function bookView(trip) {
  const out = [h("div", { class: "trip-hero" }, h("span", { class: "eyebrow" }, "Prenotazioni"), h("h2", { class: "big" }, "Codici e cose da fare"))];
  out.push(h("div", { class: "sec-h" }, h("h2", null, "Confermate"), h("p", null, `${trip.confirmed.length}`)));
  if (!trip.confirmed.length) out.push(h("p", { class: "empty" }, "Qui vanno voli, hotel e auto già prenotati, con i codici da copiare al banco."));
  out.push(h("div", { class: "conf" }, trip.confirmed.map((c, i) => h("article", { class: "card" },
    c.cat && h("span", { class: "cat", style: `--c:${tone(c.tone)}` }, c.cat),
    h("h3", { style: "margin-top:8px" }, c.title),
    c.fields.length ? h("dl", { class: "codes" }, c.fields.map((f) => h("div", null, h("dt", null, f.k),
      h("dd", null, f.copy ? h("code", null, f.v) : f.v, f.copy ? h("button", { class: "copy", type: "button", onclick: () => copyText(f.v), "aria-label": "Copia " + f.k }, "Copia") : null)))) : null,
    editbar(...updown(trip.confirmed, i), mini("Modifica", () => E.editConf(trip, i)), mini("Elimina", () => { if (ask(`Eliminare «${c.title}»?`)) { trip.confirmed.splice(i, 1); save(); } }))))));
  out.push(h("button", { class: "add edit-only", type: "button", style: "margin-top:10px", onclick: () => E.editConf(trip, -1) }, "+ Aggiungi prenotazione"));

  const done = trip.todo.filter((k) => k.done).length;
  out.push(h("div", { class: "sec-h" }, h("h2", null, "Da fare"), h("p", null, `${done} di ${trip.todo.length} fatte`)));
  const groups = [...new Set(trip.todo.map((k) => k.group || "Da fare"))];
  for (const g of groups) {
    out.push(h("h3", { class: "group-h" }, g));
    out.push(h("ul", { class: "checklist" }, trip.todo.map((k, i) => [k, i]).filter(([k]) => (k.group || "Da fare") === g).map(([k, i]) => {
      const cb = h("input", { type: "checkbox", checked: k.done, id: "ck-" + k.id, onchange: () => { k.done = cb.checked; save(); } });
      return h("li", { class: "ck" + (k.done ? " done" : "") }, cb,
        h("label", { for: "ck-" + k.id }, h("b", null, k.title), k.note && h("small", null, k.note)),
        h("span"),
        (k.when || k.cost || k.paid || k.optional) ? h("div", { class: "meta" }, k.when && h("span", null, k.when), k.cost && h("span", null, k.cost), k.paid && h("span", { class: "paid" }, "✓ pagato"), k.optional && h("span", null, "facoltativo")) : null,
        h("div", { class: "editbar edit-only", style: "grid-column:2/-1" }, ...updown(trip.todo, i), mini("Modifica", () => E.editTodo(trip, i)), mini("Elimina", () => { if (ask(`Eliminare «${k.title}»?`)) { trip.todo.splice(i, 1); save(); } })));
    })));
  }
  if (!trip.todo.length) out.push(h("p", { class: "empty" }, "Niente da fare. Beati voi."));
  out.push(h("button", { class: "add edit-only", type: "button", style: "margin-top:10px", onclick: () => E.editTodo(trip, -1) }, "+ Aggiungi cosa da fare"));
  return out;
}

/* ---------- Note ---------- */
export function notesView(trip) {
  const out = [h("div", { class: "trip-hero" }, h("span", { class: "eyebrow" }, "Note"), h("h2", { class: "big" }, "Da sapere"))];
  if (!trip.notes.length) out.push(h("p", { class: "empty" }, "Nessuna nota."));
  out.push(h("div", { class: "notes" }, trip.notes.map((x, i) => h("article", { class: "card" },
    h("h3", null, x.title || "Nota"), x.text && h("p", { class: "txt" }, x.text),
    editbar(...updown(trip.notes, i), mini("Modifica", () => E.editNote(trip, i)), mini("Elimina", () => { if (ask(`Eliminare «${x.title || "questa nota"}»?`)) { trip.notes.splice(i, 1); save(); } }))))));
  out.push(h("button", { class: "add edit-only", type: "button", style: "margin-top:10px", onclick: () => E.editNote(trip, -1) }, "+ Aggiungi nota"));
  return out;
}

/* ---------- Home ---------- */
export function homeView(trips, actions) {
  const out = [h("div", { class: "home-hero" }, h("span", { class: "eyebrow" }, "Fuori Rotta"), h("h2", { class: "big" }, "I vostri viaggi"),
    h("p", { class: "lede" }, "Programma giorno per giorno, mappa, codici delle prenotazioni e conti. Tutto resta su questo telefono e funziona anche senza rete."))];
  const sorted = trips.slice().sort((a, b) => (b.start || "").localeCompare(a.start || ""));
  if (sorted.length) out.push(h("div", { class: "trips" }, sorted.map((t) => h("a", { class: "trip-card", href: `#/v/${t.id}/giorni` },
    h("span", { class: "bar", "aria-hidden": "true" }),
    h("span", { class: "eyebrow" }, rangeLabel(t.start, t.end) || "Senza date"),
    h("h2", null, t.title),
    t.legs?.length ? h("div", { class: "legs" }, t.legs.slice(0, 6).map((l) => h("span", null, l.place))) : h("span", { class: "small muted" }, `${t.days.length} giorni`)))));
  else out.push(h("div", { class: "empty", style: "margin-top:18px" }, h("p", null, "Ancora nessun viaggio qui."), h("p", { class: "small" }, "Createne uno nuovo, oppure importate il file .json di un viaggio che avete già.")));
  out.push(h("div", { class: "menu", style: "margin-top:18px" },
    h("button", { class: "btn primary", type: "button", onclick: actions.newTrip }, "+ Nuovo viaggio"),
    h("button", { class: "btn", type: "button", onclick: actions.importTrip }, "Importa un viaggio (.json)"),
    h("button", { class: "btn", type: "button", onclick: actions.claude }, "Fatelo preparare a Claude")));
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  out.push(h("div", { class: "hint" }, standalone
    ? [h("b", null, "Salvate una copia ogni tanto. "), "I viaggi stanno solo su questo telefono: dal menu ⋯ di ogni viaggio, «Esporta file .json», e tenetelo in File o su WhatsApp."]
    : [h("b", null, "Per installarla sull'iPhone: "), "in Safari toccate Condividi, poi «Aggiungi alla schermata Home». Importate i viaggi dopo, dall'icona: Safari e l'app installata non vedono gli stessi dati."]));
  return out;
}
