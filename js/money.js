// Conti: stessa logica del foglio Excel (tipi T/H/L/F/E, pagato/da pagare, mezzi, chi ha pagato).
import { h, eur, money } from "./util.js";

export const TYPES = [["T", "Viaggio e mezzi"], ["H", "Hotel"], ["L", "Svago e altro"], ["F", "Cibo"], ["E", "Extra"]];
export const SPENT_CATS = [["cibo", "Cibo", "F"], ["trasporti", "Trasporti", "T"], ["altro", "Altro", "L"]];
export const typeName = (t) => (TYPES.find((x) => x[0] === t) || [, "Extra"])[1];

export const toEur = (m, amount, cur) => (amount == null ? null : cur === "$" ? amount / (m.rate || 1) : amount);
const startsWith = (a, b) => !!b && a.toLowerCase().startsWith(b.toLowerCase());

export function calc(m) {
  const riep = Object.fromEntries(TYPES.map(([t]) => [t, { tot: 0, paid: 0 }]));
  let tot = 0, paid = 0, unknown = 0;
  for (const it of m.items) {
    const e = toEur(m, it.amount, it.cur);
    if (e == null) { unknown++; continue; }
    tot += e; riep[it.type].tot += e;
    if (it.paid) { paid += e; riep[it.type].paid += e; }
  }
  const spentBy = Object.fromEntries(SPENT_CATS.map(([c]) => [c, 0]));
  for (const s of m.spent) {
    const e = toEur(m, s.amount, s.cur); if (e == null) continue;
    spentBy[s.cat] += e;
    const t = SPENT_CATS.find((x) => x[0] === s.cat)[2];
    tot += e; paid += e; riep[t].tot += e; riep[t].paid += e;
  }
  const methods = m.methods.map((x) => ({ ...x, tot: 0 }));
  let noMethod = 0;
  const addTo = (method, e) => {
    const k = methods.find((x) => startsWith(method, x.name));
    if (k) k.tot += e; else noMethod += e;
  };
  for (const it of m.items) { const e = toEur(m, it.amount, it.cur); if (it.paid && e != null) addTo(it.method || "", e); }
  for (const s of m.spent) { const e = toEur(m, s.amount, s.cur); if (e != null) addTo(s.method || "", e); }
  const people = m.people.map((p) => {
    const viaMethods = methods.filter((x) => x.owner === p).reduce((a, x) => a + x.tot, 0);
    const deposits = m.deposits.filter((d) => d.who === p).reduce((a, d) => a + d.amount, 0);
    return { name: p, viaMethods, deposits, total: viaMethods + deposits };
  });
  const quota = m.people.length ? paid / m.people.length : 0;
  const ownersKnown = methods.some((x) => x.owner) || m.deposits.length;
  const unassigned = noMethod + methods.filter((x) => !x.owner || !m.people.includes(x.owner)).reduce((a, x) => a + x.tot, 0);
  return { tot, paid, due: tot - paid, unknown, riep, spentBy, methods, noMethod, people, quota, ownersKnown, unassigned,
    each: m.people.length ? tot / m.people.length : 0,
    left: m.budget != null ? m.budget - tot : null };
}

// Vista
export function moneyView(trip, ui) {
  const m = trip.money, c = calc(m);
  const out = [];
  out.push(h("div", { class: "trip-hero" },
    h("span", { class: "eyebrow" }, "Conti"),
    h("h2", { class: "big" }, "Quanto costa"),
    h("p", { class: "lede" }, `Gli importi in dollari diventano euro al cambio di ${m.rate.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 4 })} $ per 1 €. Le spese fatte sul posto contano come pagate.`)));
  const kpi = (l, v) => h("div", { class: "kpi" }, h("span", null, l), h("b", null, v));
  out.push(h("div", { class: "kpis" },
    kpi("Totale stimato", eur(c.tot)), kpi("Già pagato", eur(c.paid)), kpi("Da pagare", eur(c.due)),
    m.budget != null ? kpi("Resta del budget", eur(c.left)) : kpi(`A testa (${m.people.length})`, eur(c.each))));
  if (c.unknown) out.push(h("p", { class: "small muted", style: "margin-top:8px" }, `${c.unknown} ${c.unknown === 1 ? "voce senza prezzo, non conteggiata" : "voci senza prezzo, non conteggiate"}.`));
  out.push(h("div", { class: "row edit-only", style: "margin-top:10px" },
    h("button", { class: "btn small", type: "button", onclick: ui.editMoneySettings }, "Budget, cambio, persone, carte")));

  // Riepilogo per tipo
  out.push(h("div", { class: "sec-h" }, h("h2", null, "Per tipo")));
  const rows = TYPES.filter(([t]) => c.riep[t].tot > 0);
  out.push(h("div", { class: "table-wrap" }, h("table", { class: "riep" },
    h("thead", null, h("tr", null, h("th", { scope: "col" }, "Tipo"), h("th", { scope: "col" }, "Totale"), h("th", { scope: "col" }, "Pagato"), h("th", { scope: "col" }, "Da pagare"))),
    h("tbody", null, rows.map(([t, n]) => h("tr", null, h("th", { scope: "row" }, `${t} · ${n}`), h("td", null, eur(c.riep[t].tot)), h("td", null, eur(c.riep[t].paid)), h("td", null, eur(c.riep[t].tot - c.riep[t].paid))))),
    h("tfoot", null, h("tr", null, h("th", { scope: "row" }, "Totale"), h("td", null, eur(c.tot)), h("td", null, eur(c.paid)), h("td", null, eur(c.due)))))));

  // Voci previste, per tipo
  out.push(h("div", { class: "sec-h" }, h("h2", null, "Voci"), h("p", null, `${m.items.length} voci`)));
  for (const [t, n] of TYPES) {
    const list = m.items.map((it, i) => [it, i]).filter(([it]) => it.type === t);
    if (!list.length) continue;
    out.push(h("h3", { class: "group-h" }, `${t} · ${n}`));
    out.push(h("ul", { class: "lines" }, list.map(([it, i]) => {
      const e = toEur(m, it.amount, it.cur);
      const st = it.amount == null ? h("span", null, "prezzo da definire") : it.paid ? h("span", { class: "paid" }, "✓ pagato" + (it.method ? " · " + it.method : "")) : h("span", { class: "due" }, "da pagare" + (it.method ? " · " + it.method : ""));
      return h("li", { class: "line" },
        h("div", null, h("b", null, it.desc || "Voce"), it.note && h("small", null, it.note)),
        h("div", { class: "amt" }, e == null ? "—" : eur(e), it.cur === "$" && it.amount != null ? h("small", null, money(it.amount, "$")) : null),
        h("div", { class: "st" }, st),
        h("div", { class: "editbar edit-only" },
          h("button", { class: "mini", type: "button", onclick: () => ui.editItem(i) }, "Modifica"),
          !it.paid && it.amount != null ? h("button", { class: "mini", type: "button", onclick: () => ui.markPaid(i) }, "Segna pagato") : null));
    })));
  }
  if (!m.items.length) out.push(h("p", { class: "empty" }, "Nessuna voce. Aggiungete voli, hotel, auto e biglietti, anche senza prezzo."));
  out.push(h("button", { class: "add edit-only", type: "button", style: "margin-top:10px", onclick: () => ui.editItem(-1) }, "+ Aggiungi voce"));

  // Spese sul posto
  out.push(h("div", { class: "sec-h" }, h("h2", null, "Spese sul posto"), h("p", null, eur(c.spentBy.cibo + c.spentBy.trasporti + c.spentBy.altro))));
  out.push(h("p", { class: "small muted", style: "margin:-4px 0 10px" }, SPENT_CATS.map(([k, n]) => `${n} ${eur(c.spentBy[k])}`).join(" · ")));
  if (m.spent.length) {
    const sorted = m.spent.map((s, i) => [s, i]).sort((a, b) => (b[0].date || "").localeCompare(a[0].date || ""));
    out.push(h("ul", { class: "lines" }, sorted.map(([s, i]) => h("li", { class: "line" },
      h("div", null, h("b", null, s.desc || SPENT_CATS.find((x) => x[0] === s.cat)[1]), h("small", null, [s.date && s.date.split("-").reverse().slice(0, 2).join("/"), SPENT_CATS.find((x) => x[0] === s.cat)[1], s.method].filter(Boolean).join(" · "))),
      h("div", { class: "amt" }, eur(toEur(m, s.amount, s.cur)), s.cur === "$" ? h("small", null, money(s.amount, "$")) : null),
      h("div", { class: "editbar" }, h("button", { class: "mini", type: "button", onclick: () => ui.editSpent(i) }, "Modifica"))))));
  } else out.push(h("p", { class: "empty" }, "Durante il viaggio segnate qui cene, benzina, parcheggi: col tasto «+ Spesa»."));

  // Mezzi di pagamento
  out.push(h("div", { class: "sec-h" }, h("h2", null, "Mezzi di pagamento")));
  out.push(h("ul", { class: "lines" },
    c.methods.map((x) => h("li", { class: "line" }, h("div", null, h("b", null, x.name), x.owner && h("small", null, "di " + x.owner)), h("div", { class: "amt" }, eur(x.tot)))),
    c.noMethod > 0.004 ? h("li", { class: "line" }, h("div", null, h("b", null, "Pagato, mezzo non indicato"), h("small", null, "Indicate la carta sulle voci pagate.")), h("div", { class: "amt" }, eur(c.noMethod))) : null));

  // Chi ha pagato
  out.push(h("div", { class: "sec-h" }, h("h2", null, "Chi ha pagato")));
  if (c.ownersKnown) {
    const settled = c.unassigned < 0.5;
    out.push(h("ul", { class: "lines" },
      c.people.map((p) => {
        const diff = p.total - c.quota;
        return h("li", { class: "line" },
          h("div", null, h("b", null, p.name), h("small", null, [p.viaMethods ? `carte ${eur(p.viaMethods)}` : "", p.deposits ? `versati ${eur(p.deposits)}` : ""].filter(Boolean).join(" · ") || "niente finora")),
          h("div", { class: "amt" }, eur(p.total), settled ? h("small", null, Math.abs(diff) < 0.5 ? "in pari" : diff > 0 ? `deve ricevere ${eur(diff)}` : `deve dare ${eur(-diff)}`) : null));
      }),
      settled ? null : h("li", { class: "line" }, h("div", null, h("b", null, "Non ancora attribuito"), h("small", null, "Pagato con carte senza proprietario o senza mezzo: indicatelo per fare i conti tra voi.")), h("div", { class: "amt" }, eur(c.unassigned))),
      h("li", { class: "line" }, h("div", null, h("b", null, "Quota a testa"), h("small", null, `pagato ÷ ${m.people.length}`)), h("div", { class: "amt" }, eur(c.quota)))));
  } else out.push(h("p", { class: "empty" }, "Per sapere chi ha pagato cosa, in Modifica → «Budget, cambio, persone, carte» indicate di chi è ogni carta."));
  if (m.deposits.length) {
    out.push(h("h3", { class: "group-h" }, "Versati"));
    out.push(h("ul", { class: "lines" }, m.deposits.map((d, i) => h("li", { class: "line" },
      h("div", null, h("b", null, d.who), h("small", null, [d.date && d.date.split("-").reverse().join("/"), d.note].filter(Boolean).join(" · "))),
      h("div", { class: "amt" }, eur(d.amount)),
      h("div", { class: "editbar edit-only" }, h("button", { class: "mini", type: "button", onclick: () => ui.editDeposit(i) }, "Modifica"))))));
  }
  out.push(h("button", { class: "add edit-only", type: "button", style: "margin-top:10px", onclick: () => ui.editDeposit(-1) }, "+ Soldi versati da qualcuno"));
  out.push(h("button", { class: "fab", type: "button", onclick: () => ui.editSpent(-1) }, "+ Spesa"));
  return out;
}
