// Moduli di modifica: ogni funzione apre un foglio, al salvataggio aggiorna il viaggio e lo salva.
import { h, uid, addDays, daysBetween, rangeLabel, toast } from "./util.js";
import { save, go, state } from "./ctx.js";
import { openSheet, closeSheet, text, area, amount, date, select, check, tones, two, datalist } from "./sheet.js";
import { placeBox } from "./place.js";
import { TYPES, SPENT_CATS } from "./money.js";

const ask = (m) => window.confirm(m);
const done = () => { closeSheet(); save(); };
const tripCenter = (trip) => {
  for (const d of trip.days) for (const p of d.plans) for (const s of p.stops) for (const o of s.options) if (o.lat != null) return { lat: o.lat, lon: o.lon };
  const t = trip.tips.find((x) => x.lat != null); return t ? { lat: t.lat, lon: t.lon } : null;
};

/* Viaggio */
export function editTrip(trip) {
  const title = text("Titolo", trip.title), kicker = text("Sottotitolo", trip.kicker, { help: "Es. «10 → 17 apr 2027 · 8 giorni · Portogallo». Vuoto: lo scrivo io dalle date." });
  const intro = area("Introduzione", trip.intro, { rows: 3 });
  const start = date("Primo giorno", trip.start), end = date("Ultimo giorno", trip.end);
  const legsBox = h("div", { class: "stack" });
  const legRows = [];
  const addLeg = (l = { place: "", nights: 1 }) => {
    const p = h("input", { type: "text", value: l.place, placeholder: "Posto" }), n = h("input", { type: "number", value: l.nights, min: 0, inputmode: "numeric", style: "width:80px" });
    const row = h("div", { class: "kv", style: "grid-template-columns:minmax(0,1fr) 80px auto" }, p, n, h("button", { class: "mini", type: "button", onclick: () => { row.remove(); legRows.splice(legRows.indexOf(r), 1); } }, "✕"));
    const r = { p, n }; legRows.push(r); legsBox.append(row);
  };
  trip.legs.forEach(addLeg);
  const syncDays = check("Allinea i giorni alle nuove date (aggiunge giorni vuoti o toglie quelli in più alla fine)", true);
  openSheet({
    title: "Il viaggio",
    body: [title.el, kicker.el, intro.el, two(start, end), syncDays.el,
      h("div", { class: "field" }, h("span", null, "Tappe e notti"), legsBox, h("button", { class: "btn small", type: "button", onclick: () => addLeg() }, "+ Tappa"))],
    actions: [{ label: "Salva", cls: "primary", onClick: () => {
      trip.title = title.get() || "Viaggio"; trip.intro = intro.get();
      const s = start.get(), e = end.get();
      if (s && e && e < s) { toast("L'ultimo giorno viene prima del primo"); return; }
      trip.start = s; trip.end = e;
      trip.legs = legRows.map((r) => ({ place: r.p.value.trim(), nights: +r.n.value || 0 })).filter((l) => l.place);
      if (syncDays.get() && s && e) {
        const n = daysBetween(s, e) + 1;
        for (let i = 0; i < n; i++) {
          if (!trip.days[i]) trip.days.push({ id: uid("d"), date: "", title: "", zone: "", drive: "", sleep: "", mood: "", tone: (i % 6) + 1, note: "", plans: [{ label: "", stops: [] }] });
          trip.days[i].date = addDays(s, i);
        }
        const extra = trip.days.slice(n).filter((d) => d.plans.some((p) => p.stops.length)).length;
        if (trip.days.length > n && (!extra || ask(`Le nuove date tolgono ${trip.days.length - n} giorni alla fine, ${extra} con delle tappe. Procedo?`))) trip.days.length = n;
      }
      const n = trip.days.length;
      trip.kicker = kicker.get() || [rangeLabel(trip.start, trip.end), `${n} ${n === 1 ? "giorno" : "giorni"}`].filter(Boolean).join(" · ");
      done();
    } }],
  });
}

/* Giorni */
const emptyDay = (dateStr, t) => ({ id: uid("d"), date: dateStr || "", title: "", zone: "", drive: "", sleep: "", mood: "", tone: t, note: "", plans: [{ label: "", stops: [] }] });
export function addDay(trip, after) {
  const prev = trip.days[after];
  const d = emptyDay(prev && prev.date ? addDays(prev.date, 1) : trip.start || "", ((after + 1) % 6) + 1);
  trip.days.splice(after + 1, 0, d);
  if (d.date && (!trip.end || d.date > trip.end)) trip.end = d.date;
  save(); go(`#/v/${trip.id}/giorni/${after + 1}`, true);
  editDay(trip, after + 1);
}
export function editDay(trip, di) {
  const d = trip.days[di];
  const f = { date: date("Data", d.date), title: text("Titolo", d.title, { placeholder: "Es. Keys e Key West" }), mood: text("In una parola", d.mood, { placeholder: "Es. Mare" }),
    zone: text("Zona", d.zone, { placeholder: "Es. Miami → Key West" }), drive: text("Strada", d.drive, { placeholder: "Es. 4 h di auto" }), sleep: text("Si dorme", d.sleep),
    tone: tones("Colore", d.tone), note: area("Nota del giorno", d.note, { rows: 4 }) };
  openSheet({ title: `Giorno ${di + 1}`, body: [two(f.date, f.mood), f.title.el, f.zone.el, two(f.drive, f.sleep), f.tone.el, f.note.el],
    actions: [{ label: "Salva", cls: "primary", onClick: () => { for (const k of Object.keys(f)) d[k] = f[k].get(); done(); } }] });
}
export function addPlan(trip, di) {
  const d = trip.days[di];
  const label = text("Nome del piano", "", { placeholder: "Es. Se piove" });
  const copy = check("Parti da una copia delle tappe del piano attuale", true);
  openSheet({ title: "Piano alternativo", body: [h("p", { class: "small muted" }, "Un piano B per lo stesso giorno: in alto compaiono due pulsanti per passare dall'uno all'altro."), label.el, copy.el],
    actions: [{ label: "Crea", cls: "primary", onClick: () => {
      const cur = d.plans[state.planSel[d.id] || 0];
      if (d.plans.length === 1 && !d.plans[0].label) d.plans[0].label = "Piano A";
      d.plans.push({ label: label.get() || `Piano ${"ABCDEFG"[d.plans.length]}`, stops: copy.get() ? JSON.parse(JSON.stringify(cur.stops)).map((s) => ({ ...s, id: uid("s") })) : [] });
      state.planSel[d.id] = d.plans.length - 1; done();
    } }] });
}
export function editPlan(trip, di, pi) {
  const p = trip.days[di].plans[pi];
  const label = text("Nome del piano", p.label);
  openSheet({ title: "Nome del piano", body: [label.el], actions: [{ label: "Salva", cls: "primary", onClick: () => { p.label = label.get(); done(); } }] });
}

/* Tappa, con alternative (es. due ristoranti per la cena) */
export function editStop(trip, di, pi, si) {
  const plan = trip.days[di].plans[pi];
  const s = si >= 0 ? plan.stops[si] : { id: uid("s"), when: "", options: [{ label: "", name: "", desc: "", tags: [], lat: null, lon: null, q: "" }] };
  const near = tripCenter(trip);
  const when = text("Quando", s.when, { placeholder: "Es. 9:30, Pranzo, Sera" });
  const box = h("div", { class: "stack" });
  const opts = [];
  const addOpt = (o) => {
    const f = { label: text("Etichetta dell'alternativa", o.label, { placeholder: "Es. Pesce" }), name: text("Nome", o.name), desc: area("Descrizione", o.desc, { rows: 3 }),
      tags: text("Etichette", (o.tags || []).join(", "), { help: "Separate da virgole. Es. 24 $, prenotato, chiuso il lunedì" }) };
    f.place = placeBox(o, near, () => f.name.get());
    const head = h("div", { class: "optbox-h" }, h("span", null, "Alternativa"), h("button", { class: "mini", type: "button", onclick: () => { if (opts.length < 2) return; el.remove(); opts.splice(opts.indexOf(f), 1); refresh(); } }, "Togli"));
    const el = h("div", { class: "optbox" }, head, f.label.el, f.name.el, f.desc.el, f.tags.el, f.place.el);
    f.el = el; f.head = head; opts.push(f); box.append(el); refresh();
  };
  const refresh = () => opts.forEach((f, k) => { f.head.hidden = opts.length < 2; f.label.el.hidden = opts.length < 2; f.head.firstChild.textContent = `Alternativa ${k + 1}`; });
  s.options.forEach(addOpt);
  openSheet({
    title: si >= 0 ? "Modifica tappa" : "Nuova tappa",
    body: [when.el, box, h("button", { class: "btn small", type: "button", onclick: () => addOpt({ label: "", name: "", desc: "", tags: [] }) }, "+ Alternativa (es. un altro ristorante)")],
    actions: [{ label: "Salva", cls: "primary", onClick: () => {
      s.when = when.get();
      s.options = opts.map((f) => { const p = f.place.get(); return { label: f.label.get(), name: f.name.get(), desc: f.desc.get(), tags: f.tags.get().split(",").map((t) => t.trim()).filter(Boolean), q: p.q, lat: p.lat, lon: p.lon }; });
      if (!s.options.some((o) => o.name)) { toast("Date almeno un nome alla tappa"); return; }
      if (si < 0) plan.stops.push(s);
      done();
    } }],
  });
}

/* Consigli */
export function editTip(trip, i) {
  const t = i >= 0 ? trip.tips[i] : { id: uid("t"), cat: "", tone: 2, title: "", where: "", text: "", q: "", lat: null, lon: null };
  const f = { cat: text("Categoria", t.cat, { list: "dl-cat", placeholder: "Es. Bar, Pizza, Spiaggia" }), title: text("Nome", t.title), where: text("Dove", t.where, { placeholder: "Es. Wynwood · 2550 NW 2nd Ave" }),
    text: area("Perché andarci", t.text, { rows: 3 }), tone: tones("Colore", t.tone) };
  const place = placeBox(t, tripCenter(trip), () => f.title.get());
  openSheet({ title: i >= 0 ? "Modifica consiglio" : "Nuovo consiglio", body: [datalist("dl-cat", trip.tips.map((x) => x.cat)), f.title.el, f.cat.el, f.where.el, f.text.el, f.tone.el, place.el],
    actions: [{ label: "Salva", cls: "primary", onClick: () => {
      for (const k of Object.keys(f)) t[k] = f[k].get(); Object.assign(t, place.get());
      if (!t.title) { toast("Manca il nome"); return; }
      if (i < 0) trip.tips.push(t); done();
    } }] });
}

/* Prenotazioni confermate: righe chiave/valore, quelle «da copiare» hanno il tasto Copia */
export function editConf(trip, i) {
  const c = i >= 0 ? trip.confirmed[i] : { id: uid("c"), cat: "", tone: 2, title: "", fields: [{ k: "Codice prenotazione", v: "", copy: true }, { k: "Date", v: "", copy: false }, { k: "Indirizzo", v: "", copy: false }] };
  const f = { cat: text("Tipo", c.cat, { list: "dl-ccat", placeholder: "Volo, Hotel, Auto…" }), title: text("Titolo", c.title), tone: tones("Colore", c.tone) };
  const rows = h("div", { class: "stack" }), list = [];
  const addRow = (x = { k: "", v: "", copy: false }) => {
    const k = h("input", { type: "text", value: x.k, placeholder: "Voce" }), v = h("input", { type: "text", value: x.v, placeholder: "Valore" }), cp = h("input", { type: "checkbox", checked: x.copy });
    const r = { k, v, cp };
    const row = h("div", { class: "kv" }, k, v, h("div", { class: "row", style: "gap:4px;flex-wrap:nowrap" }, h("label", null, cp, "Copia"), h("button", { class: "mini", type: "button", "aria-label": "Togli riga", onclick: () => { row.remove(); list.splice(list.indexOf(r), 1); } }, "✕")));
    list.push(r); rows.append(row);
  };
  c.fields.forEach(addRow);
  openSheet({ title: i >= 0 ? "Modifica prenotazione" : "Nuova prenotazione",
    body: [datalist("dl-ccat", ["Volo", "Hotel", "Appartamento", "Auto", "Treno", "Biglietti", ...trip.confirmed.map((x) => x.cat)]), f.title.el, f.cat.el, f.tone.el,
      h("div", { class: "field" }, h("span", null, "Dettagli"), h("small", { class: "help" }, "Spuntate «Copia» per codici e numeri da incollare al banco."), rows, h("button", { class: "btn small", type: "button", onclick: () => addRow() }, "+ Riga"))],
    actions: [{ label: "Salva", cls: "primary", onClick: () => {
      for (const k of Object.keys(f)) c[k] = f[k].get();
      c.fields = list.map((r) => ({ k: r.k.value.trim(), v: r.v.value.trim(), copy: r.cp.checked })).filter((x) => x.v);
      if (!c.title) { toast("Manca il titolo"); return; }
      if (i < 0) trip.confirmed.push(c); done();
    } }] });
}

export function editTodo(trip, i) {
  const k = i >= 0 ? trip.todo[i] : { id: uid("k"), group: trip.todo[trip.todo.length - 1]?.group || "Prima di partire", title: "", note: "", when: "", cost: "", done: false, paid: false, optional: false };
  const f = { title: text("Cosa", k.title), group: text("Gruppo", k.group, { list: "dl-grp" }), note: area("Nota", k.note, { rows: 2 }), when: text("Quando", k.when), cost: text("Costo", k.cost, { placeholder: "Es. 40 $ a persona" }),
    done: check("Fatto", k.done), paid: check("Pagato", k.paid), optional: check("Facoltativo", k.optional) };
  openSheet({ title: i >= 0 ? "Modifica" : "Nuova cosa da fare", body: [datalist("dl-grp", ["Prima di partire", "Hotel", "Biglietti e attività", "Ristoranti", ...trip.todo.map((x) => x.group)]), f.title.el, f.group.el, f.note.el, two(f.when, f.cost), f.done.el, f.paid.el, f.optional.el],
    actions: [{ label: "Salva", cls: "primary", onClick: () => { for (const x of Object.keys(f)) k[x] = f[x].get(); if (!k.title) { toast("Manca il titolo"); return; } if (i < 0) trip.todo.push(k); done(); } }] });
}

export function editNote(trip, i) {
  const n = i >= 0 ? trip.notes[i] : { id: uid("n"), title: "", text: "" };
  const t = text("Titolo", n.title), x = area("Testo", n.text, { rows: 10 });
  openSheet({ title: i >= 0 ? "Modifica nota" : "Nuova nota", body: [t.el, x.el],
    actions: [{ label: "Salva", cls: "primary", onClick: () => { n.title = t.get(); n.text = x.get(); if (i < 0) trip.notes.push(n); done(); } }] });
}

/* Conti */
const methodOptions = (m, cur) => [["", "—"], ...[...new Set([...m.methods.map((x) => x.name), cur].filter(Boolean))].map((x) => [x, x])];
export function editItem(trip, i) {
  const m = trip.money;
  const it = i >= 0 ? m.items[i] : { id: uid("e"), type: "T", desc: "", amount: null, cur: "€", paid: false, method: "", note: "" };
  const f = { desc: text("Descrizione", it.desc), type: select("Tipo", it.type, TYPES.map(([t, n]) => [t, `${t} · ${n}`])), amount: amount("Importo", it.amount, { help: "Vuoto se non lo sapete ancora." }),
    cur: select("Valuta", it.cur, [["€", "€ euro"], ["$", "$ dollari"]]), paid: check("Già pagato", it.paid), method: select("Pagato con", it.method, methodOptions(m, it.method)), note: area("Nota", it.note, { rows: 2 }) };
  openSheet({ title: i >= 0 ? "Modifica voce" : "Nuova voce", body: [f.desc.el, f.type.el, two(f.amount, f.cur), f.paid.el, f.method.el, f.note.el],
    danger: i >= 0 ? { label: "Elimina", onClick: () => { if (ask("Eliminare questa voce?")) { m.items.splice(i, 1); done(); } } } : null,
    actions: [{ label: "Salva", cls: "primary", onClick: () => { for (const k of Object.keys(f)) it[k] = f[k].get(); if (!it.desc) { toast("Manca la descrizione"); return; } if (i < 0) m.items.push(it); done(); } }] });
}
export function markPaid(trip, i) { trip.money.items[i].paid = true; save(); }

export function editSpent(trip, i) {
  const m = trip.money;
  const today = new Date().toISOString().slice(0, 10);
  const last = m.spent[m.spent.length - 1];
  const s = i >= 0 ? m.spent[i] : { id: uid("p"), date: today >= trip.start && today <= trip.end ? today : trip.start || today, cat: "cibo", desc: "", amount: null, cur: last?.cur || (m.items.filter((x) => x.cur === "$").length > m.items.length / 2 ? "$" : "€"), method: last?.method || "" };
  const f = { amount: amount("Quanto", s.amount), cur: select("Valuta", s.cur, [["$", "$ dollari"], ["€", "€ euro"]]), cat: select("Per cosa", s.cat, SPENT_CATS.map(([k, n]) => [k, n])),
    desc: text("Cosa", s.desc, { placeholder: "Es. Cena da Joe's, benzina" }), date: date("Giorno", s.date), method: select("Pagato con", s.method, methodOptions(m, s.method)) };
  openSheet({ title: i >= 0 ? "Modifica spesa" : "Nuova spesa", body: [two(f.amount, f.cur), f.cat.el, f.desc.el, two(f.date, f.method)],
    danger: i >= 0 ? { label: "Elimina", onClick: () => { if (ask("Eliminare questa spesa?")) { m.spent.splice(i, 1); done(); } } } : null,
    actions: [{ label: "Salva", cls: "primary", onClick: () => { for (const k of Object.keys(f)) s[k] = f[k].get(); if (s.amount == null) { toast("Manca l'importo"); return; } if (i < 0) m.spent.push(s); done(); } }] });
}

export function editDeposit(trip, i) {
  const m = trip.money;
  const d = i >= 0 ? m.deposits[i] : { id: uid("q"), who: m.people[0], amount: 0, date: new Date().toISOString().slice(0, 10), note: "" };
  const f = { who: select("Chi", d.who, m.people), amount: amount("Quanto (€)", d.amount), date: date("Quando", d.date), note: text("Nota", d.note, { placeholder: "Es. bonifico per l'hotel" }) };
  openSheet({ title: "Soldi versati", body: [h("p", { class: "small muted" }, "Soldi che uno dei due ha dato all'altro, o messo nella cassa comune: servono a fare i conti di chi ha pagato cosa."), two(f.who, f.amount), f.date.el, f.note.el],
    danger: i >= 0 ? { label: "Elimina", onClick: () => { m.deposits.splice(i, 1); done(); } } : null,
    actions: [{ label: "Salva", cls: "primary", onClick: () => { for (const k of Object.keys(f)) d[k] = f[k].get(); d.amount = d.amount || 0; if (i < 0) m.deposits.push(d); done(); } }] });
}

export function editMoneySettings(trip) {
  const m = trip.money;
  const budget = amount("Budget totale (€)", m.budget, { help: "Facoltativo." }), rate = amount("Cambio: quanti $ per 1 €", m.rate);
  const people = text("Persone", m.people.join(", "), { help: "Separate da virgole. Servono per la quota a testa." });
  const rows = h("div", { class: "stack" }), list = [];
  const addRow = (x = { name: "", owner: "" }) => {
    const n = h("input", { type: "text", value: x.name, placeholder: "Es. Visa, Contanti" });
    const o = h("select", null, h("option", { value: "" }, "di chi?"), m.people.map((p) => h("option", { value: p, selected: p === x.owner }, p)));
    const r = { n, o };
    const row = h("div", { class: "kv" }, n, o, h("button", { class: "mini", type: "button", "aria-label": "Togli", onclick: () => { row.remove(); list.splice(list.indexOf(r), 1); } }, "✕"));
    list.push(r); rows.append(row);
  };
  m.methods.forEach(addRow);
  openSheet({ title: "Impostazioni conti", body: [two(budget, rate), people.el,
    h("div", { class: "field" }, h("span", null, "Carte e mezzi di pagamento"), h("small", { class: "help" }, "Una voce pagata con «Visa (hotel)» conta su «Visa»: basta che inizi con lo stesso nome."), rows, h("button", { class: "btn small", type: "button", onclick: () => addRow() }, "+ Mezzo"))],
    actions: [{ label: "Salva", cls: "primary", onClick: () => {
      m.budget = budget.get(); m.rate = rate.get() || 1;
      const ppl = people.get().split(",").map((x) => x.trim()).filter(Boolean); if (ppl.length) m.people = ppl;
      m.methods = list.map((r) => ({ name: r.n.value.trim(), owner: r.o.value })).filter((x) => x.name);
      done();
    } }] });
}
